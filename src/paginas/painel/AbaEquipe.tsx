// Equipe e horários: quem atende e em que dias e horas. A página pública só oferece horários dentro do expediente.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { erroAmigavel, problemaNoDia, type DiaExpediente } from '../../lib/painel.ts';
import { ligacoesParaSalvar, type Ligacao } from '../../lib/equipe.ts';
import { FolgasEFeriados } from './FolgasEFeriados.tsx';
import type { NegocioPainel } from './tipos.ts';

interface Profissional { id: string; nome: string; ativo: boolean; ordem: number }
interface Servico { id: string; nome: string }
interface LinhaExpediente {
  profissional_id: string;
  dia_semana: number;
  inicio: string;
  fim: string;
  intervalo_inicio: string | null;
  intervalo_fim: string | null;
}

// Segunda primeiro, como as pessoas pensam a semana de trabalho. 0 = domingo no banco.
const DIAS = [
  { n: 1, nome: 'Segunda' }, { n: 2, nome: 'Terça' }, { n: 3, nome: 'Quarta' }, { n: 4, nome: 'Quinta' },
  { n: 5, nome: 'Sexta' }, { n: 6, nome: 'Sábado' }, { n: 0, nome: 'Domingo' },
];
const VAZIO: DiaExpediente = { trabalha: false, inicio: '09:00', fim: '18:00', intervalo: false, intervaloInicio: '12:00', intervaloFim: '13:00' };
const hhmm = (t: string | null) => (t ?? '').slice(0, 5);

function paraSemana(linhas: LinhaExpediente[]): Record<number, DiaExpediente> {
  const semana: Record<number, DiaExpediente> = {};
  for (const d of DIAS) semana[d.n] = { ...VAZIO };
  for (const l of linhas) {
    semana[l.dia_semana] = {
      trabalha: true,
      inicio: hhmm(l.inicio),
      fim: hhmm(l.fim),
      intervalo: l.intervalo_inicio !== null,
      intervaloInicio: hhmm(l.intervalo_inicio) || '12:00',
      intervaloFim: hhmm(l.intervalo_fim) || '13:00',
    };
  }
  return semana;
}

function CartaoProfissional({ negocio, p, linhas, servicos, ligacoes }: {
  negocio: NegocioPainel; p: Profissional; linhas: LinhaExpediente[]; servicos: Servico[]; ligacoes: string[];
}) {
  // Sem nenhuma ligação salva, a pessoa faz todos os serviços
  const [faz, setFaz] = useState<string[]>(() => (ligacoes.length ? ligacoes : servicos.map((x) => x.id)));
  const alternarServico = (id: string) => { setSalvo(false); setFaz((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])); };
  const [nome, setNome] = useState(p.nome);
  const [semana, setSemana] = useState(() => paraSemana(linhas));
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [ativo, setAtivo] = useState(p.ativo);

  const mudarDia = (n: number, parte: Partial<DiaExpediente>) => {
    setSalvo(false);
    setSemana((s) => ({ ...s, [n]: { ...s[n], ...parte } }));
  };

  // Copia o horário de segunda para os outros dias marcados: o caso mais comum em quem trabalha a semana toda igual.
  const repetirSegunda = () => {
    setSalvo(false);
    setSemana((s) => {
      const novo = { ...s };
      for (const d of DIAS) if (d.n !== 1 && novo[d.n].trabalha) novo[d.n] = { ...s[1] };
      return novo;
    });
  };

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setSalvo(false);
    if (!nome.trim()) return setErro('Dê um nome ao profissional.');
    for (const d of DIAS) {
      const problema = problemaNoDia(semana[d.n]);
      if (problema) return setErro(`${d.nome}: ${problema}.`);
    }
    if (servicos.length && !faz.some((id) => servicos.some((x) => x.id === id))) return setErro('Marque pelo menos um serviço que essa pessoa faz.');
    setSalvando(true);
    const novas = DIAS.filter((d) => semana[d.n].trabalha).map((d) => {
      const x = semana[d.n];
      return {
        negocio_id: negocio.id, profissional_id: p.id, dia_semana: d.n, inicio: x.inicio, fim: x.fim,
        intervalo_inicio: x.intervalo ? x.intervaloInicio : null, intervalo_fim: x.intervalo ? x.intervaloFim : null,
      };
    });
    // Troca a semana inteira de uma vez: apaga a antiga e grava a nova.
    const r1 = nome.trim() !== p.nome ? await supabase.from('profissionais').update({ nome: nome.trim() }).eq('id', p.id) : { error: null };
    const r2 = r1.error ? r1 : await supabase.from('expedientes').delete().eq('profissional_id', p.id);
    const r3 = r2.error || novas.length === 0 ? r2 : await supabase.from('expedientes').insert(novas);
    const ligar = ligacoesParaSalvar(faz, servicos.map((x) => x.id));
    const r4 = r3.error ? r3 : await supabase.from('profissional_servicos').delete().eq('profissional_id', p.id);
    const r5 = r4.error || ligar.length === 0 ? r4
      : await supabase.from('profissional_servicos').insert(ligar.map((item_id) => ({ profissional_id: p.id, item_id, negocio_id: negocio.id })));
    setSalvando(false);
    // Se falhar no meio, o formulário continua com a semana desejada: salvar de novo regrava tudo.
    if (r5.error) return setErro(erroAmigavel(r5.error.message));
    setSalvo(true);
  }

  async function alternar() {
    setErro('');
    const { error } = await supabase.from('profissionais').update({ ativo: !ativo }).eq('id', p.id);
    if (error) return setErro('Não foi possível atualizar. Tente de novo.');
    setAtivo(!ativo);
  }

  const diasTrabalho = DIAS.filter((d) => semana[d.n].trabalha).length;

  return (
    <form className={`pp-cartao${ativo ? '' : ' desligado'}`} onSubmit={salvar}>
      <label className="campo">Nome<input value={nome} onChange={(e) => { setNome(e.target.value); setSalvo(false); }} required maxLength={40} /></label>
      <label className="pp-interruptor">
        <input type="checkbox" checked={ativo} onChange={alternar} />
        <span>{ativo ? 'Atendendo: aparece na página' : 'Fora da agenda: não recebe novos horários'}</span>
      </label>

      <div className="pp-semana" role="group" aria-label={`Dias e horários de ${p.nome}`}>
        {DIAS.map((d) => {
          const x = semana[d.n];
          return (
            <div key={d.n} className={`pp-dia${x.trabalha ? ' ligado' : ''}`}>
              <label className="pp-dia-nome">
                <input type="checkbox" checked={x.trabalha} onChange={(e) => mudarDia(d.n, { trabalha: e.target.checked })} />
                <span>{d.nome}</span>
              </label>
              {x.trabalha ? (
                <div className="pp-dia-horas">
                  <span className="pp-faixa-hora">
                    <input type="time" step={900} value={x.inicio} aria-label={`${d.nome}, começa`} onChange={(e) => mudarDia(d.n, { inicio: e.target.value })} />
                    <span>às</span>
                    <input type="time" step={900} value={x.fim} aria-label={`${d.nome}, termina`} onChange={(e) => mudarDia(d.n, { fim: e.target.value })} />
                  </span>
                  {x.intervalo ? (
                    <span className="pp-faixa-hora pp-pausa">
                      <span>pausa</span>
                      <input type="time" step={900} value={x.intervaloInicio} aria-label={`${d.nome}, pausa começa`} onChange={(e) => mudarDia(d.n, { intervaloInicio: e.target.value })} />
                      <span>às</span>
                      <input type="time" step={900} value={x.intervaloFim} aria-label={`${d.nome}, pausa termina`} onChange={(e) => mudarDia(d.n, { intervaloFim: e.target.value })} />
                      <button type="button" className="pp-link-botao" onClick={() => mudarDia(d.n, { intervalo: false })}>tirar</button>
                    </span>
                  ) : (
                    <button type="button" className="pp-link-botao" onClick={() => mudarDia(d.n, { intervalo: true })}>Adicionar pausa</button>
                  )}
                </div>
              ) : (
                <span className="pp-folga">Folga</span>
              )}
            </div>
          );
        })}
      </div>
      {servicos.length > 1 && (
        <fieldset className="pp-faz">
          <legend>Serviços que {nome.trim() || 'essa pessoa'} faz</legend>
          <div className="pp-faz-lista">
            {servicos.map((x) => (
              <label key={x.id} className="pp-faz-item">
                <input type="checkbox" checked={faz.includes(x.id)} onChange={() => alternarServico(x.id)} />
                <span>{x.nome}</span>
              </label>
            ))}
          </div>
          <small>{ligacoesParaSalvar(faz, servicos.map((x) => x.id)).length === 0 ? 'Faz todos, inclusive os serviços que você criar depois.' : 'Na página, quem não faz o serviço escolhido não aparece.'}</small>
        </fieldset>
      )}
      {semana[1].trabalha && diasTrabalho > 1 && (
        <button type="button" className="pp-link-botao pp-esquerda" onClick={repetirSegunda}>Usar o horário de segunda nos outros dias marcados</button>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {salvo && <p className="pp-ok" role="status">Horários salvos.</p>}
      <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : `Salvar ${nome.trim() || 'profissional'}`}</button>
    </form>
  );
}

export function AbaEquipe({ negocio }: { negocio: NegocioPainel }) {
  const [equipe, setEquipe] = useState<Profissional[] | null>(null);
  const [expedientes, setExpedientes] = useState<LinhaExpediente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [ligacoes, setLigacoes] = useState<Ligacao[]>([]);
  const [versao, setVersao] = useState(0);
  const [novoNome, setNovoNome] = useState('');
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const [p, e, sv, lg] = await Promise.all([
      supabase.from('profissionais').select('id, nome, ativo, ordem').eq('negocio_id', negocio.id).order('ordem').order('nome'),
      supabase.from('expedientes').select('profissional_id, dia_semana, inicio, fim, intervalo_inicio, intervalo_fim').eq('negocio_id', negocio.id),
      supabase.from('itens').select('id, nome').eq('negocio_id', negocio.id).eq('tipo', 'servico').eq('ativo', true).order('ordem').order('nome'),
      supabase.from('profissional_servicos').select('profissional_id, item_id').eq('negocio_id', negocio.id),
    ]);
    if (p.error || e.error || sv.error || lg.error) return setErro('Não foi possível carregar a equipe.');
    setServicos((sv.data ?? []) as Servico[]);
    setLigacoes((lg.data ?? []) as Ligacao[]);
    setEquipe((p.data ?? []) as Profissional[]);
    setExpedientes((e.data ?? []) as LinhaExpediente[]);
    setVersao((v) => v + 1);
  }, [negocio.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function adicionar(ev: FormEvent) {
    ev.preventDefault();
    setErro('');
    const nome = novoNome.trim();
    if (!nome) return;
    const ordem = Math.max(0, ...(equipe ?? []).map((p) => p.ordem)) + 1;
    const { error } = await supabase.from('profissionais').insert({ negocio_id: negocio.id, nome, ordem });
    if (error) return setErro(erroAmigavel(error.message));
    setNovoNome('');
    void carregar();
  }

  const ativos = (equipe ?? []).filter((p) => p.ativo);
  const unica = ativos.length === 1 ? ativos[0] : null;

  return (
    <>
      <h1 className="titulo pp-titulo">Equipe e horários</h1>
      <p className="aviso-suave">Marque os dias de trabalho e os serviços de cada pessoa. O cliente só consegue reservar dentro desses horários. Para um dia de folga ou feriado, use Folgas e feriados, mais abaixo.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {equipe === null && <p className="aviso-suave">Carregando…</p>}
      {unica && (
        <p className="pp-nota-ok">Só {unica.nome} atende. O cliente não precisa escolher, e o nome entra sozinho nos horários e nas mensagens.</p>
      )}
      {equipe?.map((p) => (
        // A chave muda a cada recarga para o formulário recomeçar com o que está salvo no banco.
        <CartaoProfissional key={`${p.id}-${versao}`} negocio={negocio} p={p}
          linhas={expedientes.filter((x) => x.profissional_id === p.id)} servicos={servicos}
          ligacoes={ligacoes.filter((l) => l.profissional_id === p.id).map((l) => l.item_id)} />
      ))}
      {equipe && equipe.length > 0 && <FolgasEFeriados negocio={negocio} equipe={equipe.filter((p) => p.ativo)} />}
      <form className="pp-cartao" onSubmit={adicionar}>
        <h2 className="pp-subtitulo">Adicionar profissional</h2>
        <label className="campo">Nome<input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} placeholder="Ex.: Ana" required maxLength={40} /></label>
        <button type="submit" className="botao secundario">Adicionar</button>
        <p className="aviso-suave">Depois de adicionar, marque os dias e horários dela e salve.</p>
      </form>
    </>
  );
}
