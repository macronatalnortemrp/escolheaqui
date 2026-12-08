// Foto em tela cheia, por cima da página: fecha no X, tocando fora da foto ou com Esc.
import { useEffect, useRef } from 'react';

export function FotoAmpliada({ url, titulo, detalhe, aoFechar }: { url: string; titulo: string; detalhe?: string; aoFechar: () => void }) {
  const fechar = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    fechar.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    document.addEventListener('keydown', esc);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = rolagem; };
  }, [aoFechar]);
  return (
    <div className="foto-ampliada" role="dialog" aria-modal="true" aria-label={`Foto de ${titulo}`} onClick={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <button ref={fechar} type="button" className="foto-ampliada-fechar" aria-label="Fechar foto" onClick={aoFechar}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <img src={url} alt={titulo} />
      <p>{titulo}</p>
      {detalhe && <small>{detalhe}</small>}
    </div>
  );
}
