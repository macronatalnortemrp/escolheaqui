// Agenda do dia: confirmar, cancelar, avisar o cliente no WhatsApp, marcar falta, ajustar o valor cobrado
// e registrar atendimento avulso (cliente que chegou sem agendar).
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { diasAoRedor, hojeNoFuso, lerPeriodo } from '../../lib/datas.ts';
import { brl, dataCurta, hora, telefoneBonito } from '../../lib/formatar.ts';
import { linkWhatsApp } from '../../lib/whatsapp.ts';
import { preencherMensagem, textoDaMensagem } from '../../lib/mensagens.ts';
import { centavosParaCampo, paraCentavos } from '../../lib/painel.ts';
import { telNormal, type Premio } from '../../lib/fidelidade.ts';
import { FidelidadeDoCliente } from './FidelidadeDoCliente.tsx';
import { erroFidelidade, useFidelidade } from './useFidelidade.ts';
import type { NegocioPainel, PropsTela, Tela } from './tipos.ts';

interface Agendamento {
  id: string;
  numero: number;
  periodo: string;
  servicos: { nome: string }[];
  valor_centavos: number;
  valor_cobrado_centavos: number | null;
  desconto_centavos: number;
  premio_id: string | null;
  local: 'estabelecimento' | 'domicilio';
  endereco: string | null;
  cor_esmalte: string | null;
  observacao: string | null;
  cliente_nome: string;
  cliente_tel: string;
  status: 'pendente' | 'confirmado' | 'concluido' | 'cancelado' | 'faltou';
  profissionais: { nome: string } | null;
}

const STATUS = {
  pendente: 'Esperando confirmação',
  confirmado: 'Confirmado',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
  faltou: 'Faltou',
} as const;

interface Avulso { id: string; quando: string; descricao: string; valor_centavos: number; cliente_nome: string | null; cliente_tel: string | null; profissionais: { nome: string } | null }
interface ItemServico { id: string; nome: string; preco_centavos: number }
interface Pessoa { id: string; nome: string }

/** Formulário do atendimento avulso: cliente que chegou sem agendar. */
function NovoAvulso({ negocio, dia, fidelidade, aoSalvar, aoFechar }: { negocio: NegocioPainel; dia: string; fidelidade: boolean; aoSalvar: () => void; aoFechar: () => void }) {
  const [servicos, setServicos] = useState<ItemServico[]>([]);
  const [equipe, setEquipe] = useState<Pessoa[]>([]);
  const [servico, setServico] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(dia);
  const [horario, setHorario] = useState(() => new Intl.DateTimeFormat('pt-BR', { timeZone: negocio.fuso, hour: '2-digit', minute: '2-digit' }).format(new Date()));
  const [cliente, setCliente] = useState('');
  const [tel, setTel] = useState('');
  const [profissional, setProfissional] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    void Promise.all([
      supabase.from('itens').select('id, nome, preco_centavos').eq('negocio_id', negocio.id).eq('ativo', true).order('ordem'),
      supabase.from('profissionais').select('id, nome').eq('negocio_id', negocio.id).eq('ativo', true).order('ordem'),
    ]).then(([s, p]) => {
      setServicos((s.data ?? []) as ItemServico[]);
      const pessoas = (p.data ?? []) as Pessoa[];
      setEquipe(pessoas);
      if (pessoas.length === 1) setProfissional(pessoas[0].id);
    });
  }, [negocio.id]);

  const escolherServico = (id: string) => {
    setServico(id);
    const s = servicos.find((x) => x.id === id);
    if (s) { setDescricao(s.nome); setValor(centavosParaCampo(s.preco_centavos)); }
    else setDescricao('');
  };

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const centavos = paraCentavos(valor);
    if (!descricao.trim()) return setErro('Diga qual foi o serviço.');
    if (centavos === null) return setErro('Valor inválido. Exemplo: 35 ou 35,90.');
    if (tel.trim() && !telNormal(tel)) return setErro('WhatsApp inválido. Use DDD + número, ou deixe vazio.');
    // Data e hora digitadas são do fuso do negócio: converte para o instante certo
    const local = new Date(`${data}T${horario}:00Z`);
    const deslocamento = new Date(local.toLocaleString('en-US', { timeZone: negocio.fuso })).getTime() - new Date(local.toLocaleString('en-US', { timeZone: 'UTC' })).getTime();
    const quando = new Date(local.getTime() - deslocamento).toISOString();
    setSalvando(true);
    const { error } = await supabase.from('atendimentos_avulsos').insert({
      negocio_id: negocio.id, quando, descricao: descricao.trim(), valor_centavos: centavos,
      cliente_nome: cliente.trim() || null, cliente_tel: telNormal(tel), item_id: servico || null, profissional_id: profissional || null,
    });
    setSalvando(false);
    if (error) return setErro('Não foi possível salvar. Tente de novo.');
    aoSalvar();
  }

  return (
    <form className="pp-cartao pp-avulso" onSubmit={salvar}>
      <h2 className="pp-subtitulo">Atendimento avulso</h2>
      <p className="aviso-suave">Para o cliente que chegou sem agendar. Entra no faturamento.</p>
      <label className="campo">Serviço
        <select value={servico} onChange={(e) => escolherServico(e.target.value)}>
          <option value="">Outro (escrever)</option>
          {servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </label>
      {!servico && <label className="campo">Qual serviço<input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={120} required /></label>}
      <div className="duas">
        <label className="campo">Valor cobrado
          <span className="pp-prefixo"><span>R$</span><input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="0,00" required /></span>
        </label>
        {equipe.length > 1 && (
          <label className="campo">Quem atendeu
            <select value={profissional} onChange={(e) => setProfissional(e.target.value)}>
              <option value="">Não informar</option>
              {equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="duas">
        <label className="campo">Dia<input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></label>
        <label className="campo">Hora<input type="time" value={horario} onChange={(e) => setHorario(e.target.value)} required /></label>
      </div>
      <div className="duas">
        <label className="campo">Nome do cliente<input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Opcional" maxLength={80} /></label>
        <label className="campo">WhatsApp<input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="Opcional" maxLength={20} /></label>
      </div>
      {fidelidade && <p className="aviso-suave">Com o WhatsApp, o atendimento conta no cartão fidelidade do cliente.</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pp-acoes">
        <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Registrar atendimento'}</button>
        <button type="button" className="pp-link-botao" onClick={aoFechar}>Cancelar</button>
      </div>
    </form>
  );
}

// "Deixe sua página pronta": o que ainda falta configurar. Some quando está tudo feito.
function Pendencias({ negocio, irPara }: { negocio: NegocioPainel; irPara: (t: Tela) => void }) {
  const [contagem, setContagem] = useState<{ servicos: number; horarios: number; aparencia: boolean } | null>(null);
  useEffect(() => {
    void Promise.all([
      supabase.from('itens').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id).eq('tipo', 'servico').eq('ativo', true),
      supabase.from('expedientes').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id),
      supabase.from('identidades').select('logo_url, cor_destaque, fonte_titulo').eq('negocio_id', negocio.id).maybeSingle(),
    ]).then(([s, h, i]) => {
      const id = i.data as { logo_url: string | null; cor_destaque: string | null; fonte_titulo: string | null } | null;
      setContagem({ servicos: s.count ?? 0, horarios: h.count ?? 0, aparencia: Boolean(id && (id.logo_url || id.cor_destaque || id.fonte_titulo)) });
    });
  }, [negocio.id]);
  if (!contagem) return null;
  const itens: { feito: boolean; nome: string; tela: Tela }[] = [
    { feito: contagem.servicos > 0, nome: 'Serviços e preços', tela: 'servicos' },
    { feito: contagem.horarios > 0, nome: 'Dias e horários de trabalho', tela: 'equipe' },
    { feito: Boolean(negocio.endereco), nome: 'WhatsApp e endereço', tela: 'negocio' },
    { feito: contagem.aparencia, nome: 'Logo, cores e fontes', tela: 'aparencia' },
    { feito: Boolean(negocio.mensagens.confirmacao || negocio.mensagens.agradecimento), nome: 'Mensagens para os clientes', tela: 'mensagens' },
  ];
  const feitos = itens.filter((i) => i.feito).length;
  if (feitos === itens.length) return null;
  return (
    <section className="pp-cartao pp-pendencias">
      <div className="pp-pendencias-topo"><strong>Deixe sua página pronta</strong><span className="aviso-suave">{feitos} de {itens.length}</span></div>
      <div className="pp-progresso" role="progressbar" aria-valuemin={0} aria-valuemax={itens.length} aria-valuenow={feitos} aria-label="Configuração da página">
        <span style={{ width: `${(feitos / itens.length) * 100}%` }} />
      </div>
      <ul>
        {itens.map((i) => (
          <li key={i.nome}>{i.feito
            ? <span className="feito">{i.nome}</span>
            : <button type="button" className="pp-link-forte" onClick={() => irPara(i.tela)}>{i.nome}</button>}</li>
        ))}
      </ul>
    </section>
  );
}

/** Terminou e o dono ainda não disse se o cliente veio. */
const esperaConfirmar = (a: Agendamento) => (a.status === 'pendente' || a.status === 'confirmado') && lerPeriodo(a.periodo)[1] < new Date();

export function AbaAgenda({ negocio, irPara }: PropsTela) {
  const [agenda, setAgenda] = useState<Agendamento[] | null>(null);
  const [avulsos, setAvulsos] = useState<Avulso[]>([]);
  const [dia, setDia] = useState(() => hojeNoFuso(negocio.fuso));
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [ajustando, setAjustando] = useState<{ id: string; valor: string } | null>(null);
  const [novoAvulso, setNovoAvulso] = useState(false);
  const [erro, setErro] = useState('');
  const dias = useMemo(() => diasAoRedor(negocio.fuso, 7, 14), [negocio.fuso]);
  const faixa = useRef<HTMLDivElement | null>(null);
  const fiel = useFidelidade(negocio, [...(agenda ?? []).map((a) => a.cliente_tel), ...avulsos.map((v) => v.cliente_tel ?? '')]);

  // A faixa de dias começa uma semana atrás (para marcar faltas e ajustar valores) e abre no dia de hoje
  useEffect(() => {
    faixa.current?.querySelector('[data-hoje]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, []);

  const carregar = useCallback(async () => {
    const inicio = new Date(Date.now() - 9 * 24 * 3600 * 1000).toISOString();
    const fim = new Date(Date.now() + 16 * 24 * 3600 * 1000).toISOString();
    const [ag, av] = await Promise.all([
      supabase
        .from('agendamentos')
        .select('id, numero, periodo, servicos, valor_centavos, valor_cobrado_centavos, desconto_centavos, premio_id, local, endereco, cor_esmalte, observacao, cliente_nome, cliente_tel, status, profissionais(nome)')
        .eq('negocio_id', negocio.id)
        .neq('status', 'cancelado')
        .overlaps('periodo', `[${inicio},${fim})`)
        .order('periodo'),
      supabase.from('atendimentos_avulsos').select('id, quando, descricao, valor_centavos, cliente_nome, cliente_tel, profissionais(nome)')
        .eq('negocio_id', negocio.id).gte('quando', inicio).order('quando'),
    ]);
    if (ag.error) return setErro('Não foi possível carregar a agenda.');
    setAgenda((ag.data ?? []) as unknown as Agendamento[]);
    setAvulsos((av.data ?? []) as unknown as Avulso[]);
  }, [negocio.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function atualizar(a: Agendamento, dados: Partial<Agendamento>) {
    setErro('');
    const { error } = await supabase.from('agendamentos').update(dados).eq('id', a.id);
    if (error) return setErro(/PREMIO_JA_USADO/.test(error.message) ? erroFidelidade(error.message) : 'Não foi possível atualizar. Tente de novo.');
    setCancelando(null);
    setAjustando(null);
    void carregar();
    void fiel.recarregar();
  }

  async function usarPremio(a: Agendamento, p: Premio) {
    setErro('');
    const { error } = await supabase.rpc('usar_premio', { p_premio: p.id, p_agendamento: a.id });
    if (error) return setErro(erroFidelidade(error.message));
    void carregar();
    void fiel.recarregar();
  }
  const mudarStatus = (a: Agendamento, status: Agendamento['status']) => atualizar(a, { status });

  async function salvarValor(a: Agendamento) {
    if (!ajustando) return;
    const centavos = paraCentavos(ajustando.valor);
    if (centavos === null) return setErro('Valor inválido. Exemplo: 35 ou 35,90.');
    await atualizar(a, { valor_cobrado_centavos: centavos === a.valor_centavos ? null : centavos });
  }

  async function apagarAvulso(id: string) {
    const { error } = await supabase.from('atendimentos_avulsos').delete().eq('id', id);
    if (error) return setErro('Não foi possível apagar. Tente de novo.');
    void carregar();
    void fiel.recarregar();
  }

  const noDia = (iso: string) => (agenda ?? []).filter((a) => hojeNoFuso(negocio.fuso, lerPeriodo(a.periodo)[0]) === iso);
  const avulsosNoDia = (iso: string) => avulsos.filter((v) => hojeNoFuso(negocio.fuso, new Date(v.quando)) === iso);
  const doDia = noDia(dia);
  const avulsosDoDia = avulsosNoDia(dia);
  // Com a fidelidade ligada, só conta o que o dono confirma: avisa o que passou e ficou sem marcar (dias visíveis na faixa)
  const semConfirmar = fiel.ligado ? (agenda ?? []).filter((a) => esperaConfirmar(a)
    && hojeNoFuso(negocio.fuso, lerPeriodo(a.periodo)[0]) >= dias[0].iso) : [];
  const pendentes = (agenda ?? []).filter((a) => a.status === 'pendente' && lerPeriodo(a.periodo)[1] > new Date()).length;

  return (
    <>
      <h1 className="titulo pp-titulo">Agenda</h1>
      <Pendencias negocio={negocio} irPara={irPara} />
      {pendentes > 0 && (
        <p className="pp-alerta">{pendentes === 1 ? '1 horário esperando' : `${pendentes} horários esperando`} sua confirmação.</p>
      )}
      {semConfirmar.length > 0 && (
        <p className="pp-alerta">{semConfirmar.length === 1 ? '1 atendimento terminou' : `${semConfirmar.length} atendimentos terminaram`} sem confirmar. Confirme para contar na fidelidade.
          <button type="button" className="pp-link-forte" onClick={() => setDia(hojeNoFuso(negocio.fuso, lerPeriodo(semConfirmar[0].periodo)[0]))}>Ver</button>
        </p>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="faixa" role="group" aria-label="Dia" ref={faixa}>
        {dias.map((d) => (
          <button key={d.iso} type="button" className="dia" aria-pressed={dia === d.iso} onClick={() => setDia(d.iso)}
            data-hoje={d.rotulo === 'Hoje' ? '' : undefined}>
            <span>{d.rotulo}</span><strong>{d.numero}</strong>
            <small className="pp-contagem">{(noDia(d.iso).length + avulsosNoDia(d.iso).length) || ''}</small>
          </button>
        ))}
      </div>
      {novoAvulso
        ? <NovoAvulso negocio={negocio} dia={dia} fidelidade={fiel.ligado} aoFechar={() => setNovoAvulso(false)} aoSalvar={() => { setNovoAvulso(false); void carregar(); void fiel.recarregar(); }} />
        : <button type="button" className="botao secundario" onClick={() => setNovoAvulso(true)}>Registrar atendimento avulso</button>}
      {agenda === null && <p className="aviso-suave">Carregando agenda…</p>}
      {agenda !== null && doDia.length === 0 && avulsosDoDia.length === 0 && <p className="vazio">Nenhum agendamento neste dia.</p>}
      <ul className="pp-lista">
        {doDia.map((a) => {
          const [ini, fim] = lerPeriodo(a.periodo);
          const passou = fim < new Date();
          const valor = a.valor_cobrado_centavos ?? a.valor_centavos;
          // Antes do atendimento: confirmação. Depois que passou ou foi marcado como atendido: agradecimento.
          const depois = a.status === 'concluido' || passou;
          const msg = preencherMensagem(textoDaMensagem(depois ? 'agradecimento' : 'confirmacao', negocio.mensagens), {
            cliente: a.cliente_nome.split(' ')[0],
            dia: dataCurta(ini, negocio.fuso),
            hora: hora(ini, negocio.fuso),
            servicos: a.servicos.map((x) => x.nome).join(', '),
            profissional: a.profissionais?.nome ?? '',
            valor: brl(valor),
            endereco: a.local === 'domicilio' ? `Atendimento em casa: ${a.endereco ?? ''}` : (negocio.endereco ?? ''),
            negocio: negocio.nome,
          }) + fiel.recado(a.cliente_tel);
          const confirmar = fiel.ligado && esperaConfirmar(a);
          const aberto = a.status === 'pendente' || a.status === 'confirmado';
          return (
            <li key={a.id} className={`pp-item pp-ag ${a.status}`}>
              <div className="pp-item-topo">
                <span className="pp-hora">{hora(ini, negocio.fuso)}<small>até {hora(fim, negocio.fuso)}</small></span>
                <span className="pp-item-nome">{a.cliente_nome}
                  <small>{a.servicos.map((s) => s.nome).join(', ')}{a.profissionais ? ` · com ${a.profissionais.nome}` : ''}</small>
                </span>
                <span className={`pp-chip ${confirmar ? 'pendente' : a.status}`}>{confirmar ? 'Falta confirmar' : passou && (a.status === 'confirmado' || a.status === 'pendente') ? 'Atendido' : STATUS[a.status]}</span>
              </div>
              <dl className="pp-detalhes">
                <dt>WhatsApp</dt><dd>{telefoneBonito(a.cliente_tel)}</dd>
                <dt>Local</dt><dd>{a.local === 'domicilio' ? `Em casa: ${a.endereco ?? ''}` : 'No estabelecimento'}</dd>
                {a.cor_esmalte && <><dt>Esmalte</dt><dd>{a.cor_esmalte}</dd></>}
                {a.observacao && <><dt>Pedido</dt><dd>{a.observacao}</dd></>}
                <dt>Valor</dt><dd>{brl(valor)}{a.valor_cobrado_centavos !== null && <span className="pp-riscado"> {brl(a.valor_centavos)}</span>} · nº {a.numero}</dd>
                {a.premio_id && <><dt>Prêmio</dt><dd>Fidelidade: {brl(a.desconto_centavos)} de desconto</dd></>}
              </dl>
              <FidelidadeDoCliente cliente={fiel.clienteDo(a.cliente_tel)} programa={fiel.programa} unidade={fiel.unidade}
                aoUsar={aberto && !a.premio_id ? (p) => usarPremio(a, p) : undefined} />
              {ajustando?.id === a.id && (
                <div className="pp-ajuste-valor">
                  <label className="campo">Valor cobrado
                    <span className="pp-prefixo"><span>R$</span>
                      <input value={ajustando.valor} onChange={(e) => setAjustando({ id: a.id, valor: e.target.value })} inputMode="decimal" autoFocus />
                    </span>
                  </label>
                  <button type="button" className="botao" onClick={() => salvarValor(a)}>Salvar valor</button>
                </div>
              )}
              <div className="pp-acoes">
                {a.status === 'pendente' && !passou && (
                  <button type="button" className="botao" onClick={() => mudarStatus(a, 'confirmado')}>Confirmar</button>
                )}
                {confirmar && <button type="button" className="botao" onClick={() => mudarStatus(a, 'concluido')}>Marcar como atendido</button>}
                {a.status !== 'faltou' && (
                  <a className="botao whatsapp" href={linkWhatsApp(a.cliente_tel, msg)} target="_blank" rel="noopener">{depois ? 'Agradecer no WhatsApp' : 'Avisar no WhatsApp'}</a>
                )}
                {passou && a.status !== 'faltou' && (
                  <>
                    {a.status !== 'concluido' && !confirmar && <button type="button" className="botao secundario" onClick={() => mudarStatus(a, 'concluido')}>Marcar como atendido</button>}
                    <button type="button" className="botao secundario" onClick={() => mudarStatus(a, 'faltou')}>Cliente faltou</button>
                    {ajustando?.id !== a.id && <button type="button" className="pp-link-botao" onClick={() => setAjustando({ id: a.id, valor: centavosParaCampo(valor) })}>Ajustar valor</button>}
                  </>
                )}
                {a.status === 'faltou' && (
                  <button type="button" className="pp-link-botao" onClick={() => mudarStatus(a, 'concluido')}>Ela veio, desfazer falta</button>
                )}
                {!passou && (cancelando === a.id ? (
                  <button type="button" className="botao perigo" onClick={() => mudarStatus(a, 'cancelado')}>Sim, cancelar e liberar o horário</button>
                ) : (
                  a.status !== 'concluido' && <button type="button" className="pp-link-botao" onClick={() => setCancelando(a.id)}>Cancelar</button>
                ))}
              </div>
            </li>
          );
        })}
        {avulsosDoDia.map((v) => (
          <li key={v.id} className="pp-item pp-ag avulso">
            <div className="pp-item-topo">
              <span className="pp-hora">{hora(new Date(v.quando), negocio.fuso)}</span>
              <span className="pp-item-nome">{v.cliente_nome || 'Cliente sem agendamento'}
                <small>{v.descricao}{v.profissionais ? ` · com ${v.profissionais.nome}` : ''}</small>
              </span>
              <span className="pp-chip avulso">Avulso</span>
            </div>
            <div className="pp-acoes">
              <strong className="pp-valor-avulso">{brl(v.valor_centavos)}</strong>
              <button type="button" className="pp-link-botao" onClick={() => apagarAvulso(v.id)}>Apagar</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
