import { brl } from '../lib/formatar.ts';
import { detalhesDaLinha, precoUnitario, type LinhaSacola, type Produto } from '../lib/sacola.ts';
import { Quantidade } from './Quantidade.tsx';

/** Os itens escolhidos, com quantidade e "Tirar". */
export function LinhasSacola({ sacola, produtos, aoMudar }: { sacola: LinhaSacola[]; produtos: Produto[]; aoMudar: (s: LinhaSacola[]) => void }) {
  return (
    <ul className="linhas-sacola">
      {sacola.map((l) => {
        const p = produtos.find((x) => x.id === l.item_id)!;
        const v = p.variacoes.find((x) => x.id === l.variacao_id);
        const detalhes = detalhesDaLinha(p, l);
        return (
          <li key={l.chave} className="linha-sacola">
            {p.fotos[0] && <img src={p.fotos[0]} alt="" />}
            <div className="linha-sacola-texto">
              <strong>{p.nome}</strong>
              {detalhes.length > 0 && <small>{detalhes.join(', ')}</small>}
              {l.observacao && <small>Obs.: {l.observacao}</small>}
              <span>{brl(precoUnitario(p, l.variacao_id, l.opcoes) * l.quantidade)}</span>
            </div>
            <div className="linha-sacola-acoes">
              <Quantidade valor={l.quantidade} max={Math.min(99, v?.estoque ?? 99)}
                aoMudar={(n) => aoMudar(sacola.map((x) => (x.chave === l.chave ? { ...x, quantidade: n } : x)))} />
              <button type="button" className="link-discreto" onClick={() => aoMudar(sacola.filter((x) => x.chave !== l.chave))}>Tirar</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
