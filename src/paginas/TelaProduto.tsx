// O item aberto: cor, tamanho, adicionais, observação e quantidade. Usado na página pública e no painel, ao lançar pedido na mesa.
import { useEffect, useMemo, useState, type UIEvent } from 'react';
import { brl } from '../lib/formatar.ts';
import { acharVariacao, coresETamanhos, esgotada, faltaEscolher, precoBase, precoUnitario, type LinhaSacola, type Produto } from '../lib/sacola.ts';
import { BarraFlutuante } from '../componentes/BarraFlutuante.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { GrupoOpcoes } from '../componentes/GrupoOpcoes.tsx';
import { Quantidade } from '../componentes/Quantidade.tsx';

export const Voltar = ({ aoClicar }: { aoClicar: () => void }) => (
  <button type="button" className="voltar" aria-label="Voltar" onClick={aoClicar}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>
);

/** Preço com a promoção: o antigo riscado ao lado */
export function Preco({ p }: { p: Produto }) {
  return (
    <span className="preco">
      {p.preco_promo_centavos !== null && <s>{brl(p.preco_centavos)}</s>}
      <strong>{p.variacoes.some((v) => v.preco_extra_centavos > 0) ? 'a partir de ' : ''}{brl(precoBase(p) + Math.min(0, ...p.variacoes.map((v) => v.preco_extra_centavos)))}</strong>
    </span>
  );
}

export function TelaProduto({ p, comida, pedeObs, aoAdicionar, aoVoltar }: {
  p: Produto;
  comida: boolean;
  pedeObs: boolean;
  aoAdicionar: (l: Omit<LinhaSacola, 'chave'>) => void;
  aoVoltar: () => void;
}) {
  const { cores, tamanhos } = useMemo(() => coresETamanhos(p.variacoes), [p.variacoes]);
  const [cor, setCor] = useState<string | null>(cores.length === 1 ? cores[0] : null);
  const [tamanho, setTamanho] = useState<string | null>(tamanhos.length === 1 ? tamanhos[0] : null);
  const [opcoes, setOpcoes] = useState<Record<string, string[]>>({});
  const [obs, setObs] = useState('');
  const [qtd, setQtd] = useState(1);
  const [erro, setErro] = useState('');
  const [foto, setFoto] = useState(0);

  const variacao = p.variacoes.length ? acharVariacao(p.variacoes, cores.length ? cor : null, tamanhos.length ? tamanho : null) : null;
  const escolhidas = Object.values(opcoes).flat();
  const falta = faltaEscolher(p, variacao?.id ?? null, escolhidas);
  const maximo = Math.min(99, variacao?.estoque ?? 99);
  const unit = precoUnitario(p, variacao?.id ?? null, escolhidas);

  useEffect(() => { setErro(''); }, [cor, tamanho, opcoes]);
  useEffect(() => { if (qtd > maximo && maximo > 0) setQtd(maximo); }, [maximo, qtd]);

  // Um tamanho fica riscado quando não existe na cor escolhida ou acabou
  const tamanhoDisponivel = (t: string) => {
    const v = acharVariacao(p.variacoes, cores.length ? cor : null, t);
    return cores.length && !cor ? p.variacoes.some((x) => x.tamanho === t && !esgotada(x)) : !!v && !esgotada(v);
  };
  const corDisponivel = (c: string) => p.variacoes.some((x) => x.cor === c && !esgotada(x));

  const rolarFoto = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setFoto(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };

  function confirmar() {
    if (falta) return setErro(falta);
    aoAdicionar({ item_id: p.id, variacao_id: variacao?.id ?? null, opcoes: escolhidas, observacao: obs, quantidade: qtd });
  }

  return (
    <div className="pagina">
      <div className="topo"><Voltar aoClicar={aoVoltar} /></div>
      {p.fotos.length > 0 && (
        <div className="galeria-caixa">
          <div className="galeria" onScroll={rolarFoto}>
            {p.fotos.map((u, i) => <img key={u} src={u} alt={i === 0 ? p.nome : `${p.nome}, foto ${i + 1}`} loading={i ? 'lazy' : 'eager'} />)}
          </div>
          {p.fotos.length > 1 && (
            <div className="pontos" aria-hidden="true">{p.fotos.map((u, i) => <span key={u} className={i === foto ? 'ativo' : ''} />)}</div>
          )}
        </div>
      )}
      <div className="conteudo">
        <div className="produto-cabeca">
          <h1 className="titulo produto-titulo">{p.nome}</h1>
          <Preco p={p} />
          {p.descricao && <p className="produto-descricao">{p.descricao}</p>}
        </div>

        {cores.length > 0 && (
          <fieldset className="grupo">
            <legend><span>Cor{cor ? `: ${cor}` : ''}</span></legend>
            <div className="escolhas">
              {cores.map((c) => (
                <Escolha key={c} selecionado={cor === c} desabilitado={!corDisponivel(c)} rotulo={corDisponivel(c) ? undefined : `${c}, esgotada`}
                  aoEscolher={() => { setCor(c); if (tamanho && !acharVariacao(p.variacoes, c, tamanho)) setTamanho(null); }}>{c}</Escolha>
              ))}
            </div>
          </fieldset>
        )}
        {tamanhos.length > 0 && (
          <fieldset className="grupo">
            <legend><span>Tamanho</span></legend>
            <div className="escolhas">
              {tamanhos.map((t) => (
                <Escolha key={t} selecionado={tamanho === t} desabilitado={!tamanhoDisponivel(t)} rotulo={tamanhoDisponivel(t) ? undefined : `${t}, esgotado`}
                  aoEscolher={() => setTamanho(t)}>{t}</Escolha>
              ))}
            </div>
          </fieldset>
        )}
        {variacao && variacao.estoque !== null && variacao.estoque > 0 && variacao.estoque <= 3 && (
          <p className="aviso-suave">{variacao.estoque === 1 ? 'Última peça' : `Últimas ${variacao.estoque} peças`} nessa opção.</p>
        )}

        {p.grupos.map((g) => (
          <GrupoOpcoes key={g.id} nome={g.nome} min={g.min} max={g.max} opcoes={g.opcoes}
            escolhidas={opcoes[g.id] ?? []} aoMudar={(ids) => setOpcoes((o) => ({ ...o, [g.id]: ids }))} />
        ))}

        {pedeObs && (
          <label className="campo">Alguma observação? (opcional)
            <input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={140} placeholder={comida ? 'Ex.: sem cebola' : 'Ex.: é para presente'} />
          </label>
        )}

        <div className="linha-quantidade">
          <span className="rotulo">Quantidade</span>
          <Quantidade valor={qtd} aoMudar={setQtd} max={Math.max(1, maximo)} />
        </div>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
      <BarraFlutuante
        rotulo={falta ?? `${qtd} × ${p.nome}`}
        valor={brl(unit * qtd)}
        acao={comida ? 'Adicionar' : 'Pôr na sacola'}
        aoClicar={confirmar}
      />
    </div>
  );
}
