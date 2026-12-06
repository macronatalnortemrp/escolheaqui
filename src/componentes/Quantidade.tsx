interface Props {
  valor: number;
  aoMudar: (n: number) => void;
  min?: number;
  max?: number;
}

/** Seletor de quantidade − 1 + */
export function Quantidade({ valor, aoMudar, min = 1, max = 99 }: Props) {
  return (
    <div className="quantidade">
      <button type="button" aria-label="Diminuir quantidade" disabled={valor <= min} onClick={() => aoMudar(valor - 1)}>−</button>
      <output aria-live="polite">{valor}</output>
      <button type="button" aria-label="Aumentar quantidade" disabled={valor >= max} onClick={() => aoMudar(valor + 1)}>+</button>
    </div>
  );
}
