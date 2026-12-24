// Faixa de fidelidade dentro do cartão da agenda ou do pedido: quanto falta e o botão para usar o prêmio.
import { textoFalta, tituloPremio, type ClienteFiel, type Premio, type Programa, type Unidade } from '../../lib/fidelidade.ts';
import { Progresso } from '../../componentes/Fidelidade.tsx';

interface Props {
  cliente: ClienteFiel | null;
  programa: Programa | null;
  unidade: Unidade;
  /** Presente só quando dá para aplicar o prêmio neste horário ou pedido. */
  aoUsar?: (p: Premio) => void;
}

export function FidelidadeDoCliente({ cliente, programa, unidade, aoUsar }: Props) {
  if (!cliente || !programa) return null;
  const premio = cliente.premios[0];
  if (!programa.ativo && !premio) return null;
  return (
    <div className="pp-fidelidade">
      {programa.ativo && (
        <>
          <span>Fidelidade: {Math.min(cliente.feitos, programa.meta)} de {programa.meta}. {textoFalta(cliente.feitos, programa.meta, unidade)}.</span>
          <Progresso feitos={cliente.feitos} meta={programa.meta} />
        </>
      )}
      {premio && (
        <div className="pp-fidelidade-premio">
          <strong>Tem prêmio: {tituloPremio(premio)}</strong>
          {aoUsar && <button type="button" className="pp-acao" onClick={() => aoUsar(premio)}>Usar neste {unidade.um === 'visita' ? 'atendimento' : 'pedido'}</button>}
        </div>
      )}
    </div>
  );
}
