import type { ReactNode } from 'react';
import { brl } from '../../lib/formatar.ts';
import type { ItemDaConta } from '../../lib/mesa.ts';

/** Os itens de um pedido, com opções, observação e valor. `acao` põe um botão no fim da linha; `liso` tira o fundo cinza. */
export function ItensDoPedido({ itens, acao, liso }: { itens: ItemDaConta[]; acao?: (linha: number) => ReactNode; liso?: boolean }) {
  return (
    <ul className={liso ? 'pp-itens-pedido liso' : 'pp-itens-pedido'}>
      {itens.map((i, k) => (
        <li key={k}>
          <span><span><strong>{i.quantidade}×</strong> {i.nome}</span>
            {(i.variacao || i.opcoes.length > 0) && <small>{[i.variacao, ...i.opcoes.map((o) => o.toLowerCase())].filter(Boolean).join(', ')}</small>}
            {i.observacao && <small className="pp-obs">Obs.: {i.observacao}</small>}
          </span>
          <span>{brl(i.total_centavos)}{acao?.(k)}</span>
        </li>
      ))}
    </ul>
  );
}
