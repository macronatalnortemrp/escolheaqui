// Capa da página pública. Também aparece como prévia no painel, na tela Aparência, onde dá para
// arrastar a logo e o bloco de informações (modo "editando").
// A foto nunca é cortada: a capa segue a proporção da foto (entre 4 x 5 e 16 x 9) e, se a foto for mais larga
// ou mais alta que isso, ela aparece inteira sobre uma cópia desfocada dela mesma.
// A capa nunca passa de 65% da altura da tela; o título diminui sozinho se não couber.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Identidade } from '../lib/identidade.ts';
import { arrastarPeca, layoutEmUso, proporcaoDaCapa, type LayoutCapa, type Ponto } from '../lib/capa.ts';

type Alvo = 'logo' | 'info';

export function Capa({ nome, identidade, endereco, tituloPadrao, previa = false, editando = false, aoMudarLayout }: {
  nome: string;
  identidade: Identidade | null;
  endereco?: string | null;
  tituloPadrao: string;
  previa?: boolean;
  editando?: boolean;
  aoMudarLayout?: (l: LayoutCapa) => void;
}) {
  const id = identidade;
  const comFoto = Boolean(id?.capa_url);
  const layout = layoutEmUso(id?.capa_layout);
  const capa = useRef<HTMLElement | null>(null);
  const area = useRef<HTMLDivElement | null>(null);
  const logo = useRef<HTMLDivElement | null>(null);
  const info = useRef<HTMLDivElement | null>(null);
  const arrasto = useRef<{ alvo: Alvo; x: number; y: number; inicio: Ponto } | null>(null);
  const [foto, setFoto] = useState({ w: 0, h: 0 });

  // Título diminui até caber: o bloco de informações não pode passar da área nem bater na logo acima dele.
  const chave = `${foto.w}x${foto.h}|${id?.frase}|${id?.subtitulo}|${id?.logo_url}|${id?.fonte_titulo}|${endereco}|${nome}|${tituloPadrao}|${layout.logo.x},${layout.logo.y},${layout.info.x},${layout.info.y}`;
  useLayoutEffect(() => {
    const c = capa.current; const a = area.current; const l = logo.current; const i = info.current;
    if (!c || !a || !l || !i) return;
    const ajustar = () => {
      const H = a.clientHeight; const W = a.clientWidth;
      const naoCabe = () => {
        if (i.offsetHeight > H) return true;
        if (layout.logo.y >= layout.info.y) return false;
        const fimLogo = (layout.logo.y / 100) * (H - l.offsetHeight) + l.offsetHeight;
        const inicioInfo = (layout.info.y / 100) * (H - i.offsetHeight);
        const esqL = (layout.logo.x / 100) * (W - l.offsetWidth);
        const esqI = (layout.info.x / 100) * (W - i.offsetWidth);
        const juntosNaHorizontal = esqL < esqI + i.offsetWidth && esqI < esqL + l.offsetWidth;
        return juntosNaHorizontal && fimLogo + 8 > inicioInfo;
      };
      let ajuste = 1;
      c.style.setProperty('--ajuste', '1');
      while (ajuste > 0.5 && naoCabe()) {
        ajuste = Math.round((ajuste - 0.05) * 100) / 100;
        c.style.setProperty('--ajuste', String(ajuste));
      }
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(a);
    // Fontes do Google chegam depois e mudam o tamanho do texto
    void document.fonts?.ready.then(ajustar);
    return () => obs.disconnect();
  }, [chave]);

  // Tamanho real da foto: a capa segue a proporção dela
  useEffect(() => {
    setFoto({ w: 0, h: 0 });
    if (!id?.capa_url) return;
    const img = new Image();
    img.onload = () => setFoto({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = id.capa_url;
  }, [id?.capa_url]);

  function comecar(e: PointerEvent<HTMLElement>) {
    if (!editando) return;
    const peca = (e.target as HTMLElement).closest('[data-peca]')?.getAttribute('data-peca') as Alvo | undefined;
    const alvo = peca ?? null;
    if (!alvo) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { alvo, x: e.clientX, y: e.clientY, inicio: layout[alvo] };
  }

  function mover(e: PointerEvent<HTMLElement>) {
    const d = arrasto.current;
    if (!d || !aoMudarLayout) return;
    const dx = e.clientX - d.x; const dy = e.clientY - d.y;
    const a = area.current!; const p = (d.alvo === 'logo' ? logo : info).current!;
    const novo = arrastarPeca(d.inicio, dx, dy, { w: a.clientWidth, h: a.clientHeight }, { w: p.offsetWidth, h: p.offsetHeight });
    aoMudarLayout({ ...layout, [d.alvo]: novo });
  }

  const soltar = () => { arrasto.current = null; };

  const proporcao = proporcaoDaCapa(foto.w, foto.h);
  const estilo = {
    ...(comFoto ? { '--foto': `url("${id!.capa_url}")` } : {}),
    ...(proporcao ? { aspectRatio: String(proporcao) } : {}),
    '--escurecer': String((id?.escurecer ?? 45) / 100),
  } as CSSProperties;
  const posicao = (p: Ponto) => ({ '--x': String(p.x), '--y': String(p.y) }) as CSSProperties;
  const Titulo = previa ? 'p' : 'h1';
  return (
    <section ref={capa} className={`capa${comFoto ? ' com-foto' : ''}${previa ? ' previa' : ''}${editando ? ' editando' : ''}`} style={estilo}
      onPointerDown={comecar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
      {comFoto && <><div className="capa-foto-fundo" aria-hidden="true" /><div className="capa-foto" aria-hidden="true" /></>}
      <div className="capa-area" ref={area}>
        <div className="capa-peca" data-peca={editando ? 'logo' : undefined} ref={logo} style={posicao(layout.logo)}>
          {id?.logo_url
            ? <img className="capa-logo" src={id.logo_url} alt={`Logo de ${nome}`} draggable={false} />
            : <span className="capa-nome">{nome}</span>}
        </div>
        <div className="capa-peca capa-textos" data-peca={editando ? 'info' : undefined} ref={info} style={posicao(layout.info)}>
          {id?.logo_url && <span className="capa-nome-pequeno">{nome}</span>}
          <Titulo className="titulo capa-titulo">{id?.frase || tituloPadrao}</Titulo>
          {id?.subtitulo && <p className="capa-sub">{id.subtitulo}</p>}
          {endereco && <p className="capa-sub">{endereco}</p>}
        </div>
      </div>
    </section>
  );
}
