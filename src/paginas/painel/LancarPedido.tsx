// Lançar pedido na mesa: o cardápio inteiro em uma lista curta, com busca. Item sem opções entra com um toque no "+";
// item com tamanho ou adicionais, ou com observação, abre a mesma tela do item que o cliente vê.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Categoria } from '../../lib/api.ts';
import { brl, paraSlug } from '../../lib/formatar.ts';
import { erroDaComanda, type FormaPagamento } from '../../lib/mesa.ts';
import { adicionar, chaveDaLinha, detalhesDaLinha, esgotada, itensParaPedir, limparSacola, precoBase, quantidadeTotal, subtotal, type LinhaSacola, type Produto } from '../../lib/sacola.ts';
import { supabase } from '../../lib/supabase.ts';
import { PAGAMENTO } from '../../lib/whatsapp.ts';
import { BarraFlutuante } from '../../componentes/BarraFlutuante.tsx';
import { Quantidade } from '../../componentes/Quantidade.tsx';
import { TelaProduto } from '../TelaProduto.tsx';
import type { NegocioPainel } from './tipos.ts';

/** Conta já aberta (comanda_id) ou uma nova, pelo número, pelo nome ou pelos dois. */
export interface AlvoDoPedido { titulo: string; comanda_id?: string; mesa?: number; nome?: string }

export function LancarPedido({ negocio, alvo, catalogo, naHora, inicial, aoMudar, aoLancar }: {
  negocio: NegocioPainel; alvo: AlvoDoPedido; catalogo: { categorias: Categoria[]; produtos: Produto[] } | null; naHora: boolean;
  inicial: LinhaSacola[]; aoMudar: (l: LinhaSacola[]) => void; aoLancar: (numero: number) => void;
}) {
  const [linhas, setLinhas] = useState(inicial);
  const [busca, setBusca] = useState('');
  const [recado, setRecado] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Produto | null>(null);
  const [pagamento, setPagamento] = useState<FormaPagamento | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const mudar = (l: LinhaSacola[]) => { setErro(''); setLinhas(l); aoMudar(l); };
  // O cardápio pode ter mudado desde que o pedido começou
  useEffect(() => {
    if (!catalogo) return;
    setLinhas((l) => { const c = limparSacola(l, catalogo.produtos); return c.length === l.length ? l : c; });
  }, [catalogo]);

  const grupos = useMemo(() => {
    if (!catalogo) return [];
    const termo = paraSlug(busca);
    const produtos = catalogo.produtos.filter((p) => !termo || paraSlug(p.nome).includes(termo));
    const lista = catalogo.categorias.map((c) => ({ id: c.id, nome: c.nome, itens: produtos.filter((p) => p.categoria_id === c.id) }));
    const soltos = produtos.filter((p) => !catalogo.categorias.some((c) => c.id === p.categoria_id));
    return [...lista, { id: 'outros', nome: catalogo.categorias.length ? 'Outros' : 'Cardápio', itens: soltos }].filter((g) => g.itens.length);
  }, [catalogo, busca]);

  if (!catalogo) return <p className="aviso-suave">Abrindo o cardápio…</p>;
  if (!catalogo.produtos.length) return <p className="vazio">O cardápio está vazio. Cadastre ou ligue os itens em Cardápio para poder lançar.</p>;

  const total = subtotal(linhas, catalogo.produtos);
  const qtd = quantidadeTotal(linhas);
  const semDetalhe = (p: Produto): Omit<LinhaSacola, 'chave'> => ({ item_id: p.id, variacao_id: null, opcoes: [], observacao: '', quantidade: 1 });
  const definir = (chave: string, n: number) => mudar(n < 1 ? linhas.filter((l) => l.chave !== chave) : linhas.map((l) => (l.chave === chave ? { ...l, quantidade: n } : l)));

  async function lancar() {
    setErro('');
    setEnviando(true);
    const { data, error } = await supabase.rpc('lancar_pedido_mesa', {
      p_negocio: negocio.id,
      p_dados: { comanda_id: alvo.comanda_id, mesa: alvo.mesa, cliente_nome: alvo.nome, observacao: recado?.trim() || undefined, pagamento: pagamento ?? undefined, itens: itensParaPedir(linhas) },
    });
    setEnviando(false);
    if (error) return setErro(erroDaComanda(error));
    aoLancar((data as { numero: number }).numero);
  }

  return (
    <div className="pp-form-item pp-lancar">
      <label className="campo">Buscar no cardápio
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: bacon" autoComplete="off" />
      </label>
      {grupos.length === 0 && <p className="vazio">Nada com esse nome. Confira a busca.</p>}
      {grupos.map((g) => (
        <section key={g.id} className="pp-cartao pp-cardapio">
          <h2 className="pp-subtitulo">{g.nome}</h2>
          <ul>
            {g.itens.map((p) => {
              const temOpcoes = p.variacoes.length > 0 || p.grupos.length > 0;
              const acabou = p.variacoes.length > 0 && p.variacoes.every(esgotada);
              const simples = linhas.find((l) => l.chave === chaveDaLinha(p.id, null, [], ''));
              const outras = linhas.filter((l) => l.item_id === p.id && l !== simples);
              return (
                <li key={p.id}>
                  <div className="pp-cardapio-item">
                    <button type="button" className="pp-cardapio-nome" disabled={acabou} onClick={() => setAberto(p)}>
                      <strong>{p.nome}</strong>
                      <small>{acabou ? 'Acabou' : <>{brl(precoBase(p))}, <u>{temOpcoes ? 'escolher opções' : 'observação'}</u></>}</small>
                    </button>
                    {!acabou && (simples && !temOpcoes
                      ? <Quantidade valor={simples.quantidade} min={0} aoMudar={(n) => definir(simples.chave, n)} />
                      : <button type="button" className="pp-mais-item" aria-label={`Adicionar ${p.nome}`} onClick={() => (temOpcoes ? setAberto(p) : mudar(adicionar(linhas, semDetalhe(p))))}>+</button>)}
                  </div>
                  {outras.map((l) => (
                    <div key={l.chave} className="pp-cardapio-item detalhe">
                      <span>{detalhesDaLinha(p, l).join(', ')}{l.observacao && <small className="pp-obs">Obs.: {l.observacao}</small>}</span>
                      <Quantidade valor={l.quantidade} min={0} aoMudar={(n) => definir(l.chave, n)} />
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {recado === null
        ? <button type="button" className="pp-link-botao pp-recado" onClick={() => setRecado('')}>Escrever um recado para a cozinha</button>
        : <label className="campo">Recado para a cozinha<input value={recado} onChange={(e) => setRecado(e.target.value)} maxLength={200} autoFocus placeholder="Ex.: trazer tudo junto" /></label>}
      {naHora && (
        <section className="pp-cartao">
          <h2 className="pp-subtitulo">O cliente já pagou?</h2>
          <div className="pp-formas quatro" role="group" aria-label="Pagamento">
            <button type="button" aria-pressed={!pagamento} onClick={() => setPagamento(null)}>Ainda não</button>
            {(['pix', 'cartao', 'dinheiro'] as FormaPagamento[]).map((f) => <button key={f} type="button" aria-pressed={pagamento === f} onClick={() => setPagamento(f)}>{PAGAMENTO[f]}</button>)}
          </div>
        </section>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}

      {qtd > 0 && <BarraFlutuante rotulo={`${qtd} ${qtd === 1 ? 'item' : 'itens'}`} valor={brl(total)} acao={enviando ? 'Lançando…' : 'Lançar pedido'} desabilitado={enviando} aoClicar={lancar} />}
      {aberto && <EscolhaDoItem p={aberto} aoFechar={() => setAberto(null)} aoAdicionar={(l) => { mudar(adicionar(linhas, l)); setAberto(null); }} />}
    </div>
  );
}

/** A tela do item por cima do painel. <dialog>: prende o foco, fecha com Esc e com o "voltar" do Android. */
function EscolhaDoItem({ p, aoFechar, aoAdicionar }: { p: Produto; aoFechar: () => void; aoAdicionar: (l: Omit<LinhaSacola, 'chave'>) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="pp-dialogo" aria-label={p.nome} onClose={aoFechar}>
      <TelaProduto p={{ ...p, fotos: [] }} comida pedeObs aoVoltar={aoFechar} aoAdicionar={aoAdicionar} />
    </dialog>
  );
}
