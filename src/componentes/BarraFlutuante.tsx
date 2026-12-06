interface Props {
  rotulo: string;   // ex.: "2 itens" ou "Sáb, 28 com Rafael"
  valor: string;    // ex.: "R$ 64,00" ou "14:30 às 15:20"
  acao: string;     // ex.: "Ver pedido"
  aoClicar: () => void;
  desabilitado?: boolean;
}

/** A barra escura que flutua no rodapé com o resumo e a próxima ação */
export function BarraFlutuante({ rotulo, valor, acao, aoClicar, desabilitado }: Props) {
  return (
    <div className="barra">
      <span className="resumo">
        {rotulo}
        <strong>{valor}</strong>
      </span>
      <button type="button" className="acao" disabled={desabilitado} onClick={aoClicar}>
        {acao}
      </button>
    </div>
  );
}
