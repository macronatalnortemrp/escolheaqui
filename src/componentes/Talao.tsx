import { numeroPedido } from '../lib/formatar.ts';

export interface LinhaTalao {
  texto: string;
  valor?: string;
  detalhes?: string[];
}

interface TalaoProps {
  titulo: string;      // "Pedido", "Comanda" ou "Agendamento"
  numero?: number;    // sem número = ainda não reservado
  negocio: string;
  linhas: LinhaTalao[];
  totalRotulo?: string;
  total: string;
}

/** O papel de fechamento: talão (moda), comanda (comida). As cores vêm do tema. */
export function Talao({ titulo, numero, negocio, linhas, totalRotulo = 'Total', total }: TalaoProps) {
  return (
    <div className="talao" role="group" aria-label={numero ? `${titulo} número ${numero}` : titulo}>
      <div className="linha cabecalho">
        <span>{titulo}{numero ? ` nº ${numeroPedido(numero)}` : ''}</span>
        <span>{negocio}</span>
      </div>
      {linhas.map((l, i) => (
        <div key={i}>
          <div className="linha">
            <span>{l.texto}</span>
            <span>{l.valor ?? ''}</span>
          </div>
          {l.detalhes?.map((d, j) => (
            <div className="detalhe" key={j}>{d}</div>
          ))}
        </div>
      ))}
      <div className="linha total">
        <span>{totalRotulo}</span>
        <span>{total}</span>
      </div>
    </div>
  );
}

interface CartaoProps extends TalaoProps {
  dataTexto: string;  // "sábado, 28/11"
  horaInicio: string; // "14:30"
  horaFim: string;    // "15:20"
}

/** Cartão de horário (barbearia, manicure): hora grande no topo e o talão embaixo */
export function CartaoHorario({ dataTexto, horaInicio, horaFim, ...talao }: CartaoProps) {
  return (
    <div className="cartao-horario">
      <div className="topo">
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13 }}>{dataTexto}</span>
          <span className="hora">{horaInicio}</span>
        </span>
        <span style={{ fontSize: 13, paddingBottom: 4 }}>até {horaFim}</span>
      </div>
      <Talao {...talao} />
    </div>
  );
}
