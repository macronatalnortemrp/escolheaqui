import type { ReactNode } from 'react';

interface Props {
  selecionado: boolean;
  aoEscolher: () => void;
  desabilitado?: boolean;
  rotulo?: string; // texto lido por leitores de tela, ex.: "GG, esgotado"
  children: ReactNode;
}

/** Botão de escolha: tamanho, forma de pagamento, categoria, horário */
export function Escolha({ selecionado, aoEscolher, desabilitado, rotulo, children }: Props) {
  return (
    <button
      type="button"
      className="escolha"
      aria-pressed={selecionado}
      aria-label={rotulo}
      disabled={desabilitado}
      onClick={aoEscolher}
    >
      {children}
    </button>
  );
}
