// Aparência: a identidade visual do cliente (tabela identidades).
// Logo, 5 cores (com "pegar da logo", "montar cores pela logo" e conta-gotas da tela),
// fonte do título e do texto, foto da capa, textura de fundo e textos. Toda alteração pode ser desfeita.
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { reduzirImagem } from '../../lib/imagem.ts';
import { PAPEIS, avisosDeContraste, normalizarHex, paletaDaImagem, paraHex, type Paleta, type Papel } from '../../lib/cores.ts';
import {
  CAMPOS_IDENTIDADE, campoDaCor, carregarFontesDaIdentidade, estiloDaIdentidade, identidadeVazia, paletaEmUso, type Identidade,
} from '../../lib/identidade.ts';
import { segmentoDoTema } from '../../lib/fontes.ts';
import { amostraDeTexto, textosDoNegocio, type TextosSegmento } from '../../lib/segmentos.ts';
import { layoutParaSalvar } from '../../lib/capa.ts';
import { Capa } from '../../componentes/Capa.tsx';
import { SeletorFonte } from '../../componentes/SeletorFonte.tsx';
import { ehDePedidos, type PropsTela } from './tipos.ts';

type Imagem = 'logo_url' | 'capa_url' | 'textura_url';
const TAMANHO: Record<Imagem, number> = { logo_url: 512, capa_url: 1600, textura_url: 1600 };
const NOME_ARQUIVO: Record<Imagem, string> = { logo_url: 'logo', capa_url: 'capa', textura_url: 'textura' };

/** O corpo da prévia: lista de exemplo do jeito que a página do segmento mostra. */
function CorpoPrevia({ t }: { t: TextosSegmento }) {
  return (
    <div className="pp-mini-corpo" aria-hidden="true">
      <p className="titulo secao-titulo">{t.tituloLista}</p>
      {t.lista === 'servicos' && t.exemplos.map((e, i) => (
        <span key={e.nome} className="servico" aria-pressed={i === 1}><span className="servico-nome">{e.nome}<small>{e.detalhe}</small></span><strong>{e.preco}</strong></span>
      ))}
      {t.lista === 'linhas' && (
        <div className="produtos lista">
          {t.exemplos.map((e) => (
            <span key={e.nome} className="produto"><span className="produto-texto"><span className="produto-nome">{e.nome}</span><small>{e.detalhe}</small><span className="preco"><strong>{e.preco}</strong></span></span></span>
          ))}
        </div>
      )}
      {t.lista === 'grade' && (
        <div className="produtos grade">
          {t.exemplos.map((e) => (
            <span key={e.nome} className="produto"><span className="sem-foto">{e.nome.slice(0, 1)}</span><span className="produto-texto"><span className="produto-nome">{e.nome}</span><span className="preco"><strong>{e.preco}</strong></span></span></span>
          ))}
        </div>
      )}
      <span className="pp-mini-botao">{t.acao}</span>
    </div>
  );
}

interface ContaGotas { open(): Promise<{ sRGBHex: string }> }
const temContaGotas = typeof window !== 'undefined' && 'EyeDropper' in window;

/** Imagem (logo ou foto da capa) desenhada num canvas: tocar pega a cor exata do ponto. */
function ImagemParaCores({ url, nome, pegando, aoPegar, aoMontar }: {
  url: string; nome: string; pegando: Papel | null; aoPegar: (hex: string) => void; aoMontar: (p: Paleta) => void;
}) {
  const tela = useRef<HTMLCanvasElement | null>(null);
  const [problema, setProblema] = useState('');

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = tela.current;
      if (!c) return;
      const escala = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.max(1, Math.round(img.naturalWidth * escala));
      c.height = Math.max(1, Math.round(img.naturalHeight * escala));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      setProblema('');
    };
    img.onerror = () => setProblema(`Não consegui abrir a ${nome} para pegar as cores. Envie a imagem de novo.`);
    img.src = url;
  }, [url]);

  const ler = (): CanvasRenderingContext2D | null => {
    try {
      const ctx = tela.current?.getContext('2d') ?? null;
      ctx?.getImageData(0, 0, 1, 1);
      return ctx;
    } catch {
      setProblema(`O navegador não deixou ler as cores desta imagem. Envie a ${nome} de novo.`);
      return null;
    }
  };

  const tocar = (e: MouseEvent<HTMLCanvasElement>) => {
    const c = tela.current; const ctx = ler();
    if (!c || !ctx) return;
    const r = c.getBoundingClientRect();
    const x = Math.min(c.width - 1, Math.floor(((e.clientX - r.left) / r.width) * c.width));
    const y = Math.min(c.height - 1, Math.floor(((e.clientY - r.top) / r.height) * c.height));
    const [pr, pg, pb] = ctx.getImageData(x, y, 1, 1).data;
    aoPegar(paraHex(pr, pg, pb));
  };

  const montar = () => {
    const c = tela.current; const ctx = ler();
    if (c && ctx) aoMontar(paletaDaImagem(ctx.getImageData(0, 0, c.width, c.height).data));
  };

  return (
    <div className="pp-logo-cores">
      <canvas ref={tela} className={pegando ? 'pegando' : ''} onClick={tocar}
        aria-label={pegando ? `${nome}: toque no ponto da cor que quer usar` : nome} />
      <p className="aviso-suave">{pegando
        ? `Toque na ${nome} para pegar a cor de "${PAPEIS.find((p) => p.papel === pegando)!.nome}".`
        : `Para pegar uma cor exata, toque em Pegar da imagem ao lado da cor e depois toque na ${nome}.`}</p>
      {problema && <p className="erro" role="alert">{problema}</p>}
      <button type="button" className="botao secundario" onClick={montar}>Montar cores pela {nome}</button>
    </div>
  );
}

export function AbaAparencia({ negocio }: PropsTela) {
  const [id, setId] = useState<Identidade | null>(null);
  const [versoes, setVersoes] = useState(0);
  const [pegando, setPegando] = useState<Papel | null>(null);
  const [enviando, setEnviando] = useState<Imagem | null>(null);
  const [enviadas, setEnviadas] = useState<string[]>([]);
  const [hexDigitado, setHexDigitado] = useState<Partial<Record<Papel, string>>>({});
  const [confirmarAviso, setConfirmarAviso] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [posicionando, setPosicionando] = useState(false);
  const [fonteCores, setFonteCores] = useState<'logo_url' | 'capa_url'>('logo_url');
  const logoRef = useRef<HTMLDivElement | null>(null);

  const carregar = useCallback(async () => {
    const [i, h] = await Promise.all([
      supabase.from('identidades').select(CAMPOS_IDENTIDADE).eq('negocio_id', negocio.id).maybeSingle(),
      supabase.from('identidades_historico').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id),
    ]);
    setId((i.data as Identidade | null) ?? identidadeVazia(negocio.id));
    setVersoes(h.count ?? 0);
  }, [negocio.id]);
  useEffect(() => { void carregar(); }, [carregar]);
  useEffect(() => { carregarFontesDaIdentidade(id); }, [id]);

  if (!id) return <p className="aviso-suave">Carregando…</p>;

  const paleta = paletaEmUso(id, negocio.tema);
  const avisos = avisosDeContraste(paleta);
  const segmento = segmentoDoTema(negocio.tema);
  // Cores podem vir da logo ou da foto da capa; com as duas, o dono escolhe
  const campoCores = id[fonteCores] ? fonteCores : id.logo_url ? 'logo_url' : id.capa_url ? 'capa_url' : null;
  const imagemCores = campoCores ? id[campoCores] : null;
  const nomeImagemCores = campoCores === 'capa_url' ? 'foto da capa' : 'logo';
  const textos = textosDoNegocio(negocio.tema, !ehDePedidos(negocio));
  const mudar = (parte: Partial<Identidade>) => { setAviso(''); setConfirmarAviso(false); setId((x) => ({ ...x!, ...parte })); };
  const comCor = (p: Papel, hex: string | null) => ({ [campoDaCor(p)]: hex }) as Partial<Identidade>;
  const mudarCor = (p: Papel, hex: string | null) => { mudar(comCor(p, hex)); setHexDigitado((h) => ({ ...h, [p]: undefined })); };

  async function subir(campo: Imagem, e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setErro(''); setEnviando(campo);
    try {
      const blob = await reduzirImagem(arquivo, TAMANHO[campo], campo === 'textura_url' ? 0.75 : 0.85);
      const caminho = `${negocio.id}/${NOME_ARQUIVO[campo]}-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const { error } = await supabase.storage.from('midia').upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (error) throw error;
      setEnviadas((l) => [...l, caminho]);
      mudar({ [campo]: supabase.storage.from('midia').getPublicUrl(caminho).data.publicUrl } as Partial<Identidade>);
    } catch (falha) {
      const msg = falha instanceof Error ? falha.message : '';
      setErro(/IMAGEM|NAO_E/.test(msg) ? 'Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.' : 'Não foi possível enviar a imagem. Confira a internet e tente de novo.');
    } finally {
      setEnviando(null);
    }
  }

  async function contaGotas(p: Papel) {
    try {
      const Classe = (window as unknown as { EyeDropper: new () => ContaGotas }).EyeDropper;
      const hex = normalizarHex((await new Classe().open()).sRGBHex);
      if (hex) mudarCor(p, hex);
    } catch { /* a pessoa cancelou */ }
  }

  async function salvar() {
    setErro(''); setAviso('');
    if (avisos.length && !confirmarAviso) { setConfirmarAviso(true); return; }
    setSalvando(true);
    const dados = { ...id!, frase: id!.frase?.trim() || null, subtitulo: id!.subtitulo?.trim() || null, capa_layout: layoutParaSalvar(id!.capa_layout) };
    const { data, error } = await supabase.from('identidades').upsert(dados, { onConflict: 'negocio_id' }).select(CAMPOS_IDENTIDADE).single();
    setSalvando(false);
    if (error || !data) return setErro('Não foi possível salvar. Tente de novo.');
    // Fotos enviadas agora e descartadas antes de salvar não servem para nada: apaga.
    // As antigas ficam guardadas, porque o Desfazer pode precisar delas.
    const salva = data as Identidade;
    const emUso = [salva.logo_url, salva.capa_url, salva.textura_url].join(' ');
    const sobras = enviadas.filter((c) => !emUso.includes(c));
    if (sobras.length) void supabase.storage.from('midia').remove(sobras);
    setEnviadas([]); setConfirmarAviso(false); setPegando(null); setPosicionando(false);
    setId(salva);
    void supabase.from('identidades_historico').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id)
      .then(({ count }) => setVersoes(count ?? 0));
    setAviso('Aparência salva. Já está valendo na sua página.');
  }

  async function desfazer() {
    setErro(''); setAviso('');
    const { data, error } = await supabase.rpc('desfazer_identidade', { p_negocio: negocio.id });
    if (error || !data) return setErro('Não há mais nada para desfazer.');
    setId(data as Identidade);
    setHexDigitado({});
    setVersoes((v) => Math.max(0, v - 1));
    setAviso('Voltou para a versão anterior. Ela já está valendo na sua página.');
  }

  const imagem = (campo: Imagem, titulo: string, dica: string) => (
    <div className="pp-imagem">
      <label className="pp-enviar">
        <input type="file" accept="image/*" onChange={(e) => subir(campo, e)} disabled={enviando !== null} />
        {id[campo]
          ? <img src={id[campo]!} alt="" className={campo === 'logo_url' ? 'inteira' : ''} />
          : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>}
        <strong>{enviando === campo ? 'Enviando…' : id[campo] ? 'Trocar' : titulo}</strong>
        <small>{dica}</small>
      </label>
      {id[campo] && <button type="button" className="pp-link-botao" onClick={() => mudar({ [campo]: null } as Partial<Identidade>)}>Tirar</button>}
    </div>
  );

  return (
    <>
      <div className="pp-previa">
        <div data-tema={negocio.tema} className={`pp-mini${id.textura_url ? ' com-textura' : ''}`} style={estiloDaIdentidade(id, negocio.tema)}>
          <Capa previa nome={negocio.nome} identidade={id} endereco={negocio.endereco} tituloPadrao={textos.frase}
            editando={posicionando} aoMudarLayout={(l) => mudar({ capa_layout: l })} />
          <CorpoPrevia t={textos} />
        </div>
        <div className="pp-posicionar">
          <button type="button" className="botao secundario" aria-pressed={posicionando} onClick={() => setPosicionando(!posicionando)}>
            {posicionando ? 'Pronto' : 'Posicionar logo e textos'}
          </button>
          {layoutParaSalvar(id.capa_layout) && (
            <button type="button" className="pp-link-botao" onClick={() => mudar({ capa_layout: null })}>Voltar ao padrão</button>
          )}
        </div>
        {posicionando && (
          <p className="pp-alerta" role="status">
            Arraste a logo e o bloco de textos para onde quiser dentro da capa. Depois toque em Salvar aparência.
          </p>
        )}
        <p className="aviso-suave">Prévia da sua página. Só muda para os clientes quando você salvar.</p>
      </div>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Logo</h2>
        <div className="duas">{imagem('logo_url', 'Logo', 'PNG sem fundo fica melhor')}</div>
      </section>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Cores</h2>
        {imagemCores && (
          <div className="pp-cores-imagem" ref={(el) => { logoRef.current = el; }}>
            {id.logo_url && id.capa_url && (
              <div className="alternar" role="group" aria-label="Pegar cores de qual imagem">
                <button type="button" aria-pressed={campoCores === 'logo_url'} onClick={() => setFonteCores('logo_url')}>Da logo</button>
                <button type="button" aria-pressed={campoCores === 'capa_url'} onClick={() => setFonteCores('capa_url')}>Da foto da capa</button>
              </div>
            )}
            <ImagemParaCores key={imagemCores} url={imagemCores} nome={nomeImagemCores} pegando={pegando}
              aoPegar={(hex) => { if (pegando) { mudarCor(pegando, hex); setPegando(null); } }}
              aoMontar={(p) => { mudar(Object.fromEntries(PAPEIS.map((x) => [campoDaCor(x.papel), p[x.papel]])) as Partial<Identidade>); setHexDigitado({}); }} />
          </div>
        )}
        <div className="pp-cores">
          {PAPEIS.map(({ papel, nome, ajuda }) => {
            const valor = paleta[papel];
            const proprio = Boolean(id[campoDaCor(papel)]);
            return (
              <div key={papel} className={`pp-cor${pegando === papel ? ' ativa' : ''}`}>
                <input type="color" value={valor.toLowerCase()} aria-label={nome} onChange={(e) => mudarCor(papel, normalizarHex(e.target.value))} />
                <span className="pp-cor-nome">{nome}<small>{proprio ? ajuda : 'Cor do tema'}</small></span>
                <input className="pp-hex" aria-label={`${nome}, código da cor`} value={hexDigitado[papel] ?? valor} maxLength={7}
                  onChange={(e) => {
                    const t = e.target.value;
                    setHexDigitado((h) => ({ ...h, [papel]: t }));
                    const ok = normalizarHex(t);
                    if (ok && t.replace('#', '').length === 6) mudar(comCor(papel, ok));
                  }}
                  onBlur={() => setHexDigitado((h) => ({ ...h, [papel]: undefined }))} />
                <div className="pp-cor-acoes">
                  {imagemCores && (
                    <button type="button" className="pp-acao" aria-pressed={pegando === papel}
                      onClick={() => { setPegando(pegando === papel ? null : papel); if (pegando !== papel) logoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>
                      {pegando === papel ? `Toque na ${nomeImagemCores}` : 'Pegar da imagem'}
                    </button>
                  )}
                  {temContaGotas && (
                    <button type="button" className="pp-acao pp-icone" aria-label={`Conta-gotas da tela para ${nome}`} title="Conta-gotas da tela" onClick={() => contaGotas(papel)}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M14 4l6 6-2 2-6-6zM12 6l-8 8v4h4l8-8" /></svg>
                    </button>
                  )}
                  {proprio && <button type="button" className="pp-link-botao" onClick={() => mudarCor(papel, null)}>Usar do tema</button>}
                </div>
              </div>
            );
          })}
        </div>
        {avisos.length > 0 && <div className="pp-alerta" role="status">{avisos.map((a) => <p key={a}>{a}</p>)}</div>}
        {!imagemCores && <p className="aviso-suave">Envie a logo ou a foto da capa para pegar as cores direto delas.</p>}
        {!temContaGotas && <p className="aviso-suave">O conta-gotas da tela só existe no Chrome do computador. No celular, use Pegar da imagem.</p>}
      </section>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Fontes</h2>
        <SeletorFonte rotulo="Fonte do título" tipo="titulo" valor={id.fonte_titulo} segmento={segmento}
          amostra={(id.frase || negocio.nome).slice(0, 22)} aoEscolher={(f) => mudar({ fonte_titulo: f })} />
        <SeletorFonte rotulo="Fonte do texto" tipo="texto" valor={id.fonte_texto} segmento={segmento}
          amostra={amostraDeTexto(textos)} aoEscolher={(f) => mudar({ fonte_texto: f })} />
      </section>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Imagens de fundo</h2>
        <div className="duas">
          {imagem('capa_url', 'Foto da capa', 'No topo, atrás do título')}
          {imagem('textura_url', 'Fundo da página', 'Textura ou foto atrás de tudo')}
        </div>
        {id.capa_url && (
          <label className="campo">Escurecer a foto da capa para o texto aparecer: {id.escurecer}%
            <input type="range" min={0} max={80} step={5} value={id.escurecer} onChange={(e) => mudar({ escurecer: Number(e.target.value) })} />
          </label>
        )}
        <p className="aviso-suave">As fotos são reduzidas no seu aparelho antes de enviar, então a página continua leve.</p>
      </section>

      <section className="pp-cartao">
        <label className="campo">Frase de capa
          <input value={id.frase ?? ''} onChange={(e) => mudar({ frase: e.target.value })} placeholder={textos.frase} maxLength={60} />
        </label>
        <label className="campo">Texto abaixo da frase
          <input value={id.subtitulo ?? ''} onChange={(e) => mudar({ subtitulo: e.target.value })} placeholder="Opcional" maxLength={120} />
        </label>
      </section>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="pp-ok" role="status">{aviso}</p>}
      {confirmarAviso && <p className="pp-alerta">Algumas cores ficam difíceis de ler (veja em Cores). Toque de novo para salvar mesmo assim.</p>}
      <div className="pp-acoes">
        {versoes > 0 && <button type="button" className="botao secundario" onClick={desfazer} disabled={salvando}>Desfazer última alteração</button>}
        <button type="button" className="botao" onClick={salvar} disabled={salvando || enviando !== null}>
          {salvando ? 'Salvando…' : confirmarAviso ? 'Salvar mesmo assim' : 'Salvar aparência'}
        </button>
      </div>
    </>
  );
}
