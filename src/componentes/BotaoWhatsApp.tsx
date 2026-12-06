import type { MouseEvent, ReactNode } from 'react';

interface Props {
  /**
   * Chamado no clique. Deve gravar o pedido/agendamento e devolver o link wa.me,
   * ou null se faltar algum dado (aí o clique é cancelado).
   * IMPORTANTE: é um link de verdade (<a target=_blank>), não window.open, porque vários
   * navegadores e apps bloqueiam janelas abertas por script.
   */
  prepararLink: () => string | null;
  children: ReactNode;
}

export function BotaoWhatsApp({ prepararLink, children }: Props) {
  const aoClicar = (ev: MouseEvent<HTMLAnchorElement>) => {
    const link = prepararLink();
    if (!link) {
      ev.preventDefault();
      return;
    }
    ev.currentTarget.href = link;
  };
  return (
    <a className="botao whatsapp" href="#" target="_blank" rel="noopener" onClick={aoClicar}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20l1.3-3.9A8 8 0 1 1 8 19.1z" />
      </svg>
      {children}
    </a>
  );
}
