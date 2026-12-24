// Pedidos (loja e lanchonete): os que chegaram, o andamento (novo → separando → pronto → saiu → entregue),
// aviso ao cliente no WhatsApp e cancelamento (que devolve o estoque).
// A lista se atualiza sozinha a cada 30 segundos enquanto a tela está aberta.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl, dataCurta, hora, numeroPedido, telefoneBonito } from '../../lib/formatar.ts';
import { linkWhatsApp, PAGAMENTO } from '../../lib/whatsapp.ts';
import { mensagemAndamentoPedido, type StatusPedido } from '../../lib/mensagens.ts';
import { hojeNoFuso } from '../../lib/datas.ts';
import { lerEntrega } from '../../lib/sacola.ts';
import type { Premio } from '../../lib/fidelidade.ts';
import { FidelidadeDoCliente } from './FidelidadeDoCliente.tsx';
import { erroFidelidade, useFidelidade } from './useFidelidade.ts';
import type { PropsTela } from './tipos.ts';

interface ItemDoPedido {
  nome: string;
  quantidade: number;
  variacao: string | null;
  opcoes: string[];
  observacao: string | null;
  total_centavos: number;
}

interface Pedido {
  id: string;
  numero: number;
  cliente_nome: string;
  cliente_tel: string;
  itens: ItemDoPedido[];
  subtotal_centavos: number;
  taxa_centavos: number;
  desconto_centavos: number;
  premio_id: string | null;
  total_centavos: number;
  pagamento: 'pix' | 'cartao' | 'dinheiro';
  troco_para_centavos: number | null;
  entrega: 'retirada' | 'entrega';
  bairro: string | null;
  endereco: string | null;
  observacao: string | null;
  status: StatusPedido;
  criado_em: string;
}

type Filtro = 'abertos' | 'concluidos' | 'cancelados';
const ABERTOS: StatusPedido[] = ['novo', 'separando', 'pronto', 'saiu'];
const DIAS_DE_HISTORICO = 30;

function nomeDoStatus(s: StatusPedido, comida: boolean, entrega: Pedido['entrega']): string {
  return {
    novo: 'Novo',
    separando: comida ? 'Preparando' : 'Separando',
    pronto: entrega === 'entrega' ? 'Pronto' : 'Pronto para retirar',
    saiu: 'Saiu para entrega',
    concluido: 'Entregue',
    cancelado: 'Cancelado',
  }[s];
}

/** O próximo passo de cada pedido: um botão só, para o dono não pensar */
function proximo(p: Pedido, comida: boolean): { status: StatusPedido; rotulo: string } | null {
  switch (p.status) {
    case 'novo': return { status: 'separando', rotulo: comida ? 'Começar a preparar' : 'Começar a separar' };
    case 'separando': return { status: 'pronto', rotulo: 'Marcar como pronto' };
    case 'pronto': return p.entrega === 'entrega' ? { status: 'saiu', rotulo: 'Saiu para entrega' } : { status: 'concluido', rotulo: 'Cliente retirou' };
    case 'saiu': return { status: 'concluido', rotulo: 'Foi entregue' };
    default: return null;
  }
}

export function AbaPedidos({ negocio, irPara }: PropsTela) {
  const comida = negocio.tema === 'comida';
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('abertos');
  const [erro, setErro] = useState('');
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [produtos, setProdutos] = useState<number | null>(null);
  const fiel = useFidelidade(negocio, (pedidos ?? []).map((p) => p.cliente_tel));

  const carregar = useCallback(async () => {
    const desde = new Date(Date.now() - DIAS_DE_HISTORICO * 24 * 3600 * 1000).toISOString();
    const { data, error } = await supabase
      .from('pedidos')
      .select('id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, taxa_centavos, desconto_centavos, premio_id, total_centavos, pagamento, troco_para_centavos, entrega, bairro, endereco, observacao, status, criado_em')
      .eq('negocio_id', negocio.id)
      .or(`status.in.(${ABERTOS.join(',')}),criado_em.gte."${desde}"`)
      .order('criado_em', { ascending: false })
      .limit(300);
    if (error) return setErro('Não foi possível carregar os pedidos. Confira a internet.');
    setErro('');
    setPedidos((data ?? []) as Pedido[]);
  }, [negocio.id]);

  useEffect(() => {
    void carregar();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void carregar(); }, 30000);
    const aoVoltar = () => { if (document.visibilityState === 'visible') void carregar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [carregar]);

  // Para a lista "Deixe sua página pronta": quantos produtos ligados existem
  useEffect(() => {
    void supabase.from('itens').select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocio.id).eq('tipo', 'produto').eq('ativo', true)
      .then(({ count }) => setProdutos(count ?? 0));
  }, [negocio.id]);

  async function mudar(p: Pedido, status: StatusPedido) {
    setErro('');
    const { error } = await supabase.from('pedidos').update({ status }).eq('id', p.id);
    if (error) return setErro(/PEDIDO_CANCELADO/.test(error.message) ? 'Pedido cancelado não volta. Peça para o cliente fazer um novo.' : 'Não foi possível atualizar. Tente de novo.');
    setCancelando(null);
    setPedidos((l) => l?.map((x) => (x.id === p.id ? { ...x, status } : x)) ?? null);
    void fiel.recarregar();
  }

  async function usarPremio(p: Pedido, premio: Premio) {
    setErro('');
    const { error } = await supabase.rpc('usar_premio', { p_premio: premio.id, p_pedido: p.id });
    if (error) return setErro(erroFidelidade(error.message));
    void carregar();
    void fiel.recarregar();
  }

  const novos = (pedidos ?? []).filter((p) => p.status === 'novo').length;
  const lista = (pedidos ?? []).filter((p) =>
    filtro === 'abertos' ? ABERTOS.includes(p.status) : filtro === 'concluidos' ? p.status === 'concluido' : p.status === 'cancelado');
  // Abertos: o mais antigo primeiro (fila de preparo). Histórico: o mais recente primeiro.
  if (filtro === 'abertos') lista.reverse();

  const hoje = hojeNoFuso(negocio.fuso);
  const quando = (iso: string) => {
    const d = new Date(iso);
    return hojeNoFuso(negocio.fuso, d) === hoje ? `hoje, ${hora(d, negocio.fuso)}` : `${dataCurta(d, negocio.fuso)}, ${hora(d, negocio.fuso)}`;
  };
  const entregaCfg = lerEntrega(negocio.entrega);
  const faltaPix = negocio.formas_pagamento.includes('pix') && !negocio.pix_chave;

  return (
    <>
      <h1 className="titulo pp-titulo">Pedidos</h1>
      {produtos === 0 && (
        <section className="pp-cartao pp-pendencias">
          <strong>Deixe sua página pronta</strong>
          <p className="aviso-suave">Cadastre {comida ? 'o cardápio' : 'os produtos'} para os clientes começarem a pedir.</p>
          <button type="button" className="pp-link-forte" onClick={() => irPara('produtos')}>{comida ? 'Montar o cardápio' : 'Cadastrar produtos'}</button>
          {(faltaPix || (!entregaCfg.entrega && entregaCfg.retirada && !negocio.endereco)) && (
            <button type="button" className="pp-link-forte" onClick={() => irPara('entrega')}>Conferir entrega e pagamento</button>
          )}
        </section>
      )}
      {novos > 0 && <p className="pp-alerta">{novos === 1 ? '1 pedido novo' : `${novos} pedidos novos`} esperando você.</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}

      <div className="pp-segmentado" role="group" aria-label="Quais pedidos">
        {([['abertos', 'Em andamento'], ['concluidos', 'Entregues'], ['cancelados', 'Cancelados']] as [Filtro, string][]).map(([id, nome]) => (
          <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
            {nome}{id === 'abertos' && pedidos ? ` (${pedidos.filter((p) => ABERTOS.includes(p.status)).length})` : ''}
          </button>
        ))}
      </div>
      {filtro !== 'abertos' && <p className="aviso-suave">Mostrando os últimos {DIAS_DE_HISTORICO} dias.</p>}

      {pedidos === null && <p className="aviso-suave">Carregando pedidos…</p>}
      {pedidos !== null && lista.length === 0 && (
        <p className="vazio">{filtro === 'abertos' ? 'Nenhum pedido em andamento. Os novos aparecem aqui sozinhos.' : 'Nada por aqui.'}</p>
      )}

      <ul className="pp-lista">
        {lista.map((p) => {
          const passo = proximo(p, comida);
          const aviso = mensagemAndamentoPedido(p.status, {
            cliente: p.cliente_nome, numero: numeroPedido(p.numero), negocio: negocio.nome, total: brl(p.total_centavos),
            entrega: p.entrega, endereco: negocio.endereco, comida,
          }) + (p.status === 'cancelado' ? '' : fiel.recado(p.cliente_tel));
          return (
            <li key={p.id} className={`pp-item pp-pedido ${p.status}`}>
              <div className="pp-item-topo">
                <span className="pp-item-nome">Nº {numeroPedido(p.numero)} · {p.cliente_nome}
                  <small>{quando(p.criado_em)} · {p.entrega === 'entrega' ? 'Entrega' : 'Retirada'}</small>
                </span>
                <span className={`pp-chip ${p.status}`}>{nomeDoStatus(p.status, comida, p.entrega)}</span>
              </div>
              <ul className="pp-itens-pedido">
                {p.itens.map((i, k) => (
                  <li key={k}>
                    <span><span><strong>{i.quantidade}×</strong> {i.nome}</span>
                      {(i.variacao || i.opcoes.length > 0) && <small>{[i.variacao, ...i.opcoes.map((o) => o.toLowerCase())].filter(Boolean).join(', ')}</small>}
                      {i.observacao && <small className="pp-obs">Obs.: {i.observacao}</small>}
                    </span>
                    <span>{brl(i.total_centavos)}</span>
                  </li>
                ))}
              </ul>
              <dl className="pp-detalhes">
                <dt>Total</dt>
                <dd><strong>{brl(p.total_centavos)}</strong>{p.taxa_centavos > 0 && ` (entrega ${brl(p.taxa_centavos)})`}</dd>
                <dt>Pagamento</dt>
                <dd>{PAGAMENTO[p.pagamento]}{p.troco_para_centavos ? ` · troco para ${brl(p.troco_para_centavos)} (levar ${brl(p.troco_para_centavos - p.total_centavos)})` : ''}</dd>
                {p.premio_id && <><dt>Prêmio</dt><dd>Fidelidade: {brl(p.desconto_centavos)} de desconto</dd></>}
                {p.entrega === 'entrega' && <><dt>Endereço</dt><dd>{[p.endereco, p.bairro].filter(Boolean).join(', ')}</dd></>}
                <dt>WhatsApp</dt><dd>{telefoneBonito(p.cliente_tel)}</dd>
                {p.observacao && <><dt>Recado</dt><dd>{p.observacao}</dd></>}
              </dl>
              {p.status !== 'cancelado' && (
                <FidelidadeDoCliente cliente={fiel.clienteDo(p.cliente_tel)} programa={fiel.programa} unidade={fiel.unidade}
                  aoUsar={ABERTOS.includes(p.status) && !p.premio_id ? (x) => usarPremio(p, x) : undefined} />
              )}
              <div className="pp-acoes">
                {passo && <button type="button" className="botao" onClick={() => mudar(p, passo.status)}>{passo.rotulo}</button>}
                <a className="botao whatsapp" href={linkWhatsApp(p.cliente_tel, aviso)} target="_blank" rel="noopener">Avisar no WhatsApp</a>
                {ABERTOS.includes(p.status) && (cancelando === p.id ? (
                  <>
                    <button type="button" className="botao perigo" onClick={() => mudar(p, 'cancelado')}>Sim, cancelar pedido</button>
                    <button type="button" className="pp-link-botao" onClick={() => setCancelando(null)}>Não</button>
                  </>
                ) : (
                  <button type="button" className="pp-link-botao" onClick={() => setCancelando(p.id)}>Cancelar</button>
                ))}
              </div>
              {cancelando === p.id && <p className="aviso-suave">Cancelar devolve as peças ao estoque e não tem volta. Depois avise o cliente pelo WhatsApp.</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
