// Serviços: nome, preço, duração, foto de exemplo (opcional), ligado ou desligado.
// Desligar esconde da página sem apagar o histórico. Sem foto, o serviço aparece na página como sempre.
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl } from '../../lib/formatar.ts';
import { reduzirImagem } from '../../lib/imagem.ts';
import { centavosParaCampo, erroAmigavel, paraCentavos } from '../../lib/painel.ts';
import type { NegocioPainel } from './tipos.ts';

interface Servico {
  id: string;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  duracao_min: number;
  ativo: boolean;
  ordem: number;
  fotos: { id: string; url: string }[];
}

const caminhoDaUrl = (url: string) => decodeURIComponent(url.split('/object/public/midia/')[1] ?? '');

/** Uma foto de exemplo por serviço (tabela fotos). Trocar apaga a anterior, inclusive do Storage. */
function FotoServico({ negocioId, servico, aoMudar }: { negocioId: string; servico: Servico; aoMudar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const atual = servico.fotos[0];

  async function apagarAntigas() {
    if (!servico.fotos.length) return;
    await supabase.from('fotos').delete().in('id', servico.fotos.map((f) => f.id));
    const caminhos = servico.fotos.map((f) => caminhoDaUrl(f.url)).filter(Boolean);
    if (caminhos.length) void supabase.storage.from('midia').remove(caminhos);
  }

  async function subir(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setErro(''); setEnviando(true);
    try {
      const blob = await reduzirImagem(arquivo, 1200, 0.82);
      const caminho = `${negocioId}/servicos/${servico.id}-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const { error } = await supabase.storage.from('midia').upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (error) throw error;
      const url = supabase.storage.from('midia').getPublicUrl(caminho).data.publicUrl;
      await apagarAntigas();
      const ins = await supabase.from('fotos').insert({ negocio_id: negocioId, item_id: servico.id, url, ordem: 0 });
      if (ins.error) { void supabase.storage.from('midia').remove([caminho]); throw ins.error; }
    } catch (falha) {
      const msg = falha instanceof Error ? falha.message : '';
      setErro(/IMAGEM|NAO_E/.test(msg) ? 'Não consegui abrir essa imagem. Use uma foto JPG ou PNG.' : 'Não foi possível enviar a foto. Confira a internet e tente de novo.');
    }
    setEnviando(false);
    aoMudar();
  }

  async function tirar() {
    setErro('');
    await apagarAntigas();
    aoMudar();
  }

  return (
    <div className="pp-foto-servico">
      <span className="aviso-suave">Foto de exemplo (opcional)</span>
      <div className="pp-foto-servico-linha">
        {atual ? <img src={atual.url} alt="" className="pp-miniatura" /> : <span className="pp-miniatura vazia" aria-hidden="true">+</span>}
        <label className="pp-acao pp-enviar-foto">
          <input type="file" accept="image/*" onChange={subir} disabled={enviando} />
          {enviando ? 'Enviando…' : atual ? 'Trocar foto' : 'Pôr foto'}
        </label>
        {atual && !enviando && <button type="button" className="pp-link-botao" onClick={tirar}>Tirar</button>}
      </div>
      <p className="aviso-suave">Aparece pequena ao lado do serviço; o cliente toca para ver grande. Sem foto, fica como está.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </div>
  );
}

const DURACOES = [15, 20, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 240];
const duracaoTexto = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`);

function CamposServico({ inicial, rotulo, aoSalvar, aoCancelar }: {
  inicial: { nome: string; descricao: string; preco: string; duracao: number };
  rotulo: string;
  aoSalvar: (v: { nome: string; descricao: string | null; preco_centavos: number; duracao_min: number }) => Promise<string | null>;
  aoCancelar?: () => void;
}) {
  const [nome, setNome] = useState(inicial.nome);
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [preco, setPreco] = useState(inicial.preco);
  const [duracao, setDuracao] = useState(inicial.duracao);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const opcoes = DURACOES.includes(duracao) ? DURACOES : [...DURACOES, duracao].sort((a, b) => a - b);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const centavos = paraCentavos(preco);
    if (!nome.trim()) return setErro('Dê um nome ao serviço.');
    if (centavos === null) return setErro('Preço inválido. Exemplo: 35 ou 35,90.');
    setSalvando(true);
    const problema = await aoSalvar({ nome: nome.trim(), descricao: descricao.trim() || null, preco_centavos: centavos, duracao_min: duracao });
    setSalvando(false);
    if (problema) setErro(problema);
  }

  return (
    <form className="pp-form-item" onSubmit={enviar}>
      <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={60} /></label>
      <label className="campo">Descrição curta<input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Opcional" maxLength={120} /></label>
      <div className="duas">
        <label className="campo">Preço
          <span className="pp-prefixo"><span>R$</span><input value={preco} onChange={(e) => setPreco(e.target.value)} inputMode="decimal" placeholder="0,00" required /></span>
        </label>
        <label className="campo">Duração
          <select value={duracao} onChange={(e) => setDuracao(Number(e.target.value))}>
            {opcoes.map((m) => <option key={m} value={m}>{duracaoTexto(m)}</option>)}
          </select>
        </label>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pp-acoes">
        <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : rotulo}</button>
        {aoCancelar && <button type="button" className="pp-link-botao" onClick={aoCancelar}>Cancelar</button>}
      </div>
    </form>
  );
}

export function AbaServicos({ negocio }: { negocio: NegocioPainel }) {
  const [servicos, setServicos] = useState<Servico[] | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from('itens')
      .select('id, nome, descricao, preco_centavos, duracao_min, ativo, ordem, fotos(id, url, ordem)')
      .eq('negocio_id', negocio.id).eq('tipo', 'servico')
      .order('ordem').order('nome');
    if (error) return setErro('Não foi possível carregar os serviços.');
    setServicos(((data ?? []) as (Servico & { fotos: { id: string; url: string; ordem: number }[] })[])
      .map((s) => ({ ...s, fotos: [...(s.fotos ?? [])].sort((a, b) => a.ordem - b.ordem) })));
  }, [negocio.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function alternar(s: Servico) {
    setErro('');
    const { error } = await supabase.from('itens').update({ ativo: !s.ativo }).eq('id', s.id);
    if (error) return setErro('Não foi possível atualizar. Tente de novo.');
    void carregar();
  }

  const ativos = servicos?.filter((s) => s.ativo).length ?? 0;

  return (
    <>
      <h1 className="titulo pp-titulo">Serviços</h1>
      <p className="aviso-suave">{ativos === 1 ? '1 serviço aparece' : `${ativos} serviços aparecem`} na sua página. Serviço desligado some da página, mas continua nos agendamentos antigos.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {servicos === null && <p className="aviso-suave">Carregando…</p>}
      {servicos?.length === 0 && <p className="vazio">Nenhum serviço ainda. Crie o primeiro abaixo.</p>}
      <ul className="pp-lista">
        {servicos?.map((s) => (
          <li key={s.id} className={`pp-item${s.ativo ? '' : ' desligado'}`}>
            {editando === s.id ? (
              <>
              <FotoServico negocioId={negocio.id} servico={s} aoMudar={() => void carregar()} />
              <CamposServico
                rotulo="Salvar serviço"
                inicial={{ nome: s.nome, descricao: s.descricao ?? '', preco: centavosParaCampo(s.preco_centavos), duracao: s.duracao_min }}
                aoCancelar={() => setEditando(null)}
                aoSalvar={async (v) => {
                  const { error } = await supabase.from('itens').update(v).eq('id', s.id);
                  if (error) return erroAmigavel(error.message);
                  setEditando(null); void carregar(); return null;
                }}
              />
              </>
            ) : (
              <>
                <div className="pp-item-topo">
                  {s.fotos[0] && <img src={s.fotos[0].url} alt="" className="pp-miniatura" />}
                  <span className="pp-item-nome">{s.nome}<small>{duracaoTexto(s.duracao_min)}{s.descricao ? ` · ${s.descricao}` : ''}</small></span>
                  <strong className="pp-preco">{brl(s.preco_centavos)}</strong>
                </div>
                <div className="pp-acoes">
                  <button type="button" className="pp-acao" onClick={() => { setEditando(s.id); setCriando(false); }}>Editar</button>
                  <label className="pp-interruptor">
                    <input type="checkbox" checked={s.ativo} onChange={() => alternar(s)} />
                    <span>{s.ativo ? 'Aparece na página' : 'Desligado'}</span>
                  </label>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {criando ? (
        <section className="pp-cartao">
          <h2 className="pp-subtitulo">Novo serviço</h2>
          <CamposServico
            rotulo="Criar serviço"
            inicial={{ nome: '', descricao: '', preco: '', duracao: 30 }}
            aoCancelar={() => setCriando(false)}
            aoSalvar={async (v) => {
              const ordem = Math.max(0, ...(servicos ?? []).map((s) => s.ordem)) + 1;
              const { error } = await supabase.from('itens').insert({ ...v, negocio_id: negocio.id, tipo: 'servico', ordem });
              if (error) return erroAmigavel(error.message);
              setCriando(false); void carregar(); return null;
            }}
          />
          <p className="aviso-suave">Para pôr uma foto de exemplo, crie o serviço e toque em Editar.</p>
        </section>
      ) : (
        <button type="button" className="botao secundario" onClick={() => { setCriando(true); setEditando(null); }}>Novo serviço</button>
      )}
    </>
  );
}
