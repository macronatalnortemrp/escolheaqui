// Caixa de escolha de fonte: cada opção aparece escrita na própria fonte.
// As sugeridas para o segmento do cliente vêm primeiro; as outras continuam disponíveis.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  FONTES_TEXTO, GRUPOS, carregarFontes, estiloDaFonte, fontesParaSegmento,
  type FonteTexto, type FonteTitulo, type Segmento,
} from '../lib/fontes.ts';

const NOME_SEGMENTO: Record<Segmento, string> = { beleza: 'beleza', barbearia: 'barbearia', lanchonete: 'lanchonete', vitrine: 'vitrine' };

export function SeletorFonte({ rotulo, tipo, valor, segmento, amostra, aoEscolher }: {
  rotulo: string;
  tipo: 'titulo' | 'texto';
  valor: string | null;
  segmento: Segmento;
  amostra: string;
  aoEscolher: (id: string | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement | null>(null);
  const { sugeridas, outras } = fontesParaSegmento(segmento);
  const todas: (FonteTitulo | FonteTexto)[] = tipo === 'titulo' ? [...sugeridas, ...outras] : FONTES_TEXTO;
  const atual = todas.find((f) => f.id === valor);

  // A fonte escolhida sempre carregada; a lista inteira só quando a caixa abre
  useEffect(() => { if (atual) carregarFontes([atual]); }, [atual]);
  useEffect(() => { if (aberto) carregarFontes(todas); }, [aberto, todas.length]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  const escolher = (id: string | null) => { aoEscolher(id); setAberto(false); };
  const opcao = (f: FonteTitulo | FonteTexto) => (
    <button key={f.id} type="button" className="pp-fonte-opcao" aria-pressed={f.id === valor} onClick={() => escolher(f.id)}>
      <span style={estiloDaFonte(f) as CSSProperties}>{amostra}</span>
      <small>{f.nome}</small>
    </button>
  );

  return (
    <div className="pp-seletor-fonte" ref={caixa}>
      <span className="aviso-suave">{rotulo}</span>
      <button type="button" className="pp-seletor-atual" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <span style={estiloDaFonte(atual) as CSSProperties}>{amostra}</span>
        <small>{atual ? atual.nome : 'Fonte do tema'}</small>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {aberto && (
        <div className="pp-fonte-lista" role="group" aria-label={rotulo}>
          <button type="button" className="pp-fonte-opcao" aria-pressed={!valor} onClick={() => escolher(null)}>
            <span>{amostra}</span><small>Fonte do tema</small>
          </button>
          {tipo === 'titulo' ? (
            <>
              <span className="pp-fonte-grupo">Sugeridas para {NOME_SEGMENTO[segmento]}</span>
              {sugeridas.map(opcao)}
              {GRUPOS.map((g) => {
                const doGrupo = outras.filter((f) => f.grupo === g);
                return doGrupo.length ? [<span key={g} className="pp-fonte-grupo">{g}</span>, ...doGrupo.map(opcao)] : null;
              })}
            </>
          ) : FONTES_TEXTO.map(opcao)}
        </div>
      )}
    </div>
  );
}
