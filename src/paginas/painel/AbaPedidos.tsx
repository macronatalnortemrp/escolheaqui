// Pedidos (loja e lanchonete): os que chegaram, o andamento (novo → separando → pronto → saiu → entregue),
// aviso ao cliente no WhatsApp e cancelamento (que devolve o estoque).
// Com as comandas ligadas (lanchonete), os pedidos da mesa entram na mesma fila, por ordem de chegada, com a espera de cada um.
// A lista se atualiza sozinha enquanto a tela está aberta: a cada 30 segundos, ou 10 com as comandas ligadas.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl, dataCurta, hora, numeroPedido, telefoneBonito } from '../../lib/formatar.ts';
import { linkWhatsApp, PAGAMENTO } from '../../lib/whatsapp.ts';
import { mensagemAndamentoPedido, type StatusPedido } from '../../lib/mensagens.ts';
import { espera, type FormaPagamento, type ItemDaConta } from '../../lib/mesa.ts';
import { hojeNoFuso } from '../../lib/datas.ts';
import type { Premio } from '../../lib/fidelidade.ts';
import { FidelidadeDoCliente } from './FidelidadeDoCliente.tsx';
import { erroFidelidade, useFidelidade } from './useFidelidade.ts';
import { ItensDoPedido } from './ItensDoPedido.tsx';
import { PrimeirosPassos } from './PrimeirosPassos.tsx';
import { useAvisoSonoro } from './useAvisoSonoro.ts';
import type { PropsTela } from './tipos.ts';

interface Pedido {
  id: string;
  numero: number;
  cliente_nome: string;
  cliente_tel: string;
  itens: ItemDaConta[];
  subtotal_centavos: number;
  taxa_centavos: number;
  desconto_centavos: number;
  premio_id: string | null;
  total_centavos: number;
  pagamento: FormaPagamento | null;
  troco_para_centavos: number | null;
  entrega: 'retirada' | 'entrega' | 'mesa';
  bairro: string | null;
  endereco: string | null;
  observacao: string | null;
  status: StatusPedido;
  criado_em: string;
  /** Só com as comandas ligadas. */
  aceito?: boolean;
  pago_em?: string | null;
  comanda?: { numero: number | null; nome: string } | null;
}

const CAMPOS = 'id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, taxa_centavos, desconto_centavos, premio_id, total_centavos, '
  + 'pagamento, troco_para_centavos, entrega, bairro, endereco, observacao, status, criado_em';
const CAMPOS_DA_MESA = ', aceito, pago_em, comanda:comandas!pedidos_comanda_id_fkey(numero, nome)';

type Filtro = 'abertos' | 'concluidos' | 'cancelados';
const ABERTOS: StatusPedido[] = ['novo', 'separando', 'pronto', 'saiu'];
const DIAS_DE_HISTORICO = 30;

function nomeDoStatus(s: StatusPedido, comida: boolean, entrega: Pedido['entrega']): string {
  return {
    novo: 'Novo',
    separando: entrega === 'mesa' ? 'Em preparo' : comida ? 'Preparando' : 'Separando',
    pronto: entrega !== 'retirada' ? 'Pronto' : 'Pronto para retirar',
    saiu: 'Saiu para entrega',
    concluido: 'Entregue',
    cancelado: 'Cancelado',
  }[s];
}

/** O próximo passo de cada pedido: um botão só, para o dono não pensar */
function proximo(p: Pedido, comida: boolean): { status: StatusPedido; rotulo: string } | null {
  if (p.entrega === 'mesa') {
    if (p.aceito === false) return null;
    return p.status === 'novo' ? { status: 'separando', rotulo: 'Começar a preparar' }
      : p.status === 'concluido' || p.status === 'cancelado' ? null : { status: 'concluido', rotulo: 'Entregue na mesa' };
  }
  switch (p.status) {
    case 'novo': return { status: 'separando', rotulo: comida ? 'Começar a preparar' : 'Começar a separar' };
    case 'separando': return { status: 'pronto', rotulo: 'Marcar como pronto' };
    case 'pronto': return p.entrega === 'entrega' ? { status: 'saiu', rotulo: 'Saiu para entrega' } : { status: 'concluido', rotulo: 'Cliente retirou' };
    case 'saiu': return { status: 'concluido', rotulo: 'Foi entregue' };
    default: return null;
  }
}

export function AbaPedidos({ negocio, irPara, mesa }: PropsTela) {
  const comida = negocio.tema === 'comida';
  const comMesa = mesa !== null; // já usou comandas algum dia: a lista pode ter pedidos da mesa
  const naMesa = mesa?.ativo === true;
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('abertos');
  const [erro, setErro] = useState('');
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [recebendo, setRecebendo] = useState<string | null>(null);
  const novosIds = useMemo(() => pedidos && pedidos.filter((p) => p.status === 'novo').map((p) => p.id), [pedidos]);
  const som = useAvisoSonoro(naMesa ? novosIds : null);
  const fiel = useFidelidade(negocio, (pedidos ?? []).map((p) => p.cliente_tel));

  const carregar = useCallback(async () => {
    const desde = new Date(Date.now() - DIAS_DE_HISTORICO * 24 * 3600 * 1000).toISOString();
    const { data, error } = await supabase
      .from('pedidos')
      .select(CAMPOS + (comMesa ? CAMPOS_DA_MESA : ''))
      .eq('negocio_id', negocio.id)
      .or(`status.in.(${ABERTOS.join(',')}),criado_em.gte."${desde}"`)
      .order('criado_em', { ascending: false })
      .limit(300);
    if (error) return setErro('Não foi possível carregar os pedidos. Confira a internet.');
    setErro('');
    setPedidos((data ?? []) as unknown as Pedido[]);
  }, [negocio.id, comMesa]);

  useEffect(() => {
    void carregar();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void carregar(); }, naMesa ? 10000 : 30000);
    const aoVoltar = () => { if (document.visibilityState === 'visible') void carregar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [carregar, naMesa]);

  async function mudar(p: Pedido, status: StatusPedido, mais: Partial<Pick<Pedido, 'aceito' | 'pago_em' | 'pagamento'>> = {}) {
    setErro('');
    const { error } = await supabase.from('pedidos').update({ status, ...mais }).eq('id', p.id);
    if (error) return setErro(/PEDIDO_CANCELADO/.test(error.message) ? 'Pedido cancelado não volta. Peça para o cliente fazer um novo.' : 'Não foi possível atualizar. Tente de novo.');
    setCancelando(null);
    setRecebendo(null);
    setPedidos((l) => l?.map((x) => (x.id === p.id ? { ...x, status, ...mais } : x)) ?? null);
    void fiel.recarregar();
  }

  async function usarPremio(p: Pedido, premio: Premio) {
    setErro('');
    const { error } = await supabase.rpc('usar_premio', { p_premio: premio.id, p_pedido: p.id });
    if (error) return setErro(erroFidelidade(error.message));
    void carregar();
    void fiel.recarregar();
  }

  const novos = (pedidos ?? []).filter((p) => p.status === 'novo' && p.aceito !== false).length;
  const aAceitar = (pedidos ?? []).filter((p) => p.status === 'novo' && p.aceito === false).length;
  const lista = (pedidos ?? []).filter((p) =>
    filtro === 'abertos' ? ABERTOS.includes(p.status) : filtro === 'concluidos' ? p.status === 'concluido' : p.status === 'cancelado');
  // Abertos: o mais antigo primeiro (fila de preparo). Histórico: o mais recente primeiro.
  if (filtro === 'abertos') lista.reverse();

  const hoje = hojeNoFuso(negocio.fuso);
  const quando = (iso: string) => {
    const d = new Date(iso);
    return hojeNoFuso(negocio.fuso, d) === hoje ? `hoje, ${hora(d, negocio.fuso)}` : `${dataCurta(d, negocio.fuso)}, ${hora(d, negocio.fuso)}`;
  };

  return (
    <>
      <h1 className="titulo pp-titulo">Pedidos</h1>
      <PrimeirosPassos negocio={negocio} irPara={irPara} />
      {aAceitar > 0 && <p className="pp-alerta"><strong>{aAceitar === 1 ? '1 pedido do QR code' : `${aAceitar} pedidos do QR code`}</strong> esperando você aceitar.</p>}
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
          const daMesa = p.entrega === 'mesa';
          const aAceitar = p.aceito === false && p.status === 'novo';
          const podeReceber = daMesa && !p.pago_em && !aAceitar && p.status !== 'cancelado' && mesa?.pagamento === 'na_hora';
          const emAberto = ABERTOS.includes(p.status);
          const mesaDele = p.comanda?.numero ?? null;
          const nomeNaMesa = p.cliente_nome || p.comanda?.nome || '';
          const titulo = !daMesa ? p.cliente_nome
            : mesaDele ? `Mesa ${mesaDele}` : `${nomeNaMesa}${mesa?.identificacao === 'nome' ? '' : ', sem mesa'}`;
          const aviso = p.entrega === 'mesa' ? '' : mensagemAndamentoPedido(p.status, {
            cliente: p.cliente_nome, numero: numeroPedido(p.numero), negocio: negocio.nome, total: brl(p.total_centavos),
            entrega: p.entrega, endereco: negocio.endereco, comida,
          }) + (p.status === 'cancelado' ? '' : fiel.recado(p.cliente_tel));
          return (
            <li key={p.id} className={`pp-item pp-pedido ${p.status}`}>
              <div className="pp-item-topo">
                <span className="pp-item-nome">{naMesa ? titulo : `Nº ${numeroPedido(p.numero)} · ${titulo}`}
                  <small>
                    {daMesa && mesaDele && nomeNaMesa ? `${nomeNaMesa}, ` : ''}{naMesa ? `nº ${numeroPedido(p.numero)}, ` : ''}{quando(p.criado_em)}
                    {!daMesa && `${naMesa ? ',' : ' ·'} ${p.entrega === 'entrega' ? 'Entrega' : 'Retirada'}`}
                    {naMesa && emAberto && <>, <strong className="pp-espera">{espera(p.criado_em)}</strong></>}
                  </small>
                </span>
                <span className={`pp-chip ${p.status}`}>{aAceitar ? 'Falta aceitar' : nomeDoStatus(p.status, comida, p.entrega)}</span>
              </div>
              <ItensDoPedido itens={p.itens} />
              <dl className="pp-detalhes">
                <dt>Total</dt>
                <dd><strong>{brl(p.total_centavos)}</strong>{p.taxa_centavos > 0 && ` (entrega ${brl(p.taxa_centavos)})`}</dd>
                <dt>Pagamento</dt>
                <dd>{daMesa && !p.pago_em ? (p.pagamento ? `${PAGAMENTO[p.pagamento]}, falta receber` : 'Na conta da mesa') : p.pagamento && PAGAMENTO[p.pagamento]}{daMesa && p.pago_em && ', pago'}{p.troco_para_centavos ? ` · troco para ${brl(p.troco_para_centavos)} (levar ${brl(p.troco_para_centavos - p.total_centavos)})` : ''}</dd>
                {p.premio_id && <><dt>Prêmio</dt><dd>Fidelidade: {brl(p.desconto_centavos)} de desconto</dd></>}
                {p.entrega === 'entrega' && <><dt>Endereço</dt><dd>{[p.endereco, p.bairro].filter(Boolean).join(', ')}</dd></>}
                {!daMesa && <><dt>WhatsApp</dt><dd>{telefoneBonito(p.cliente_tel)}</dd></>}
                {p.observacao && <><dt>Recado</dt><dd>{p.observacao}</dd></>}
              </dl>
              {p.status !== 'cancelado' && !daMesa && (
                <FidelidadeDoCliente cliente={fiel.clienteDo(p.cliente_tel)} programa={fiel.programa} unidade={fiel.unidade}
                  aoUsar={ABERTOS.includes(p.status) && !p.premio_id ? (x) => usarPremio(p, x) : undefined} />
              )}
              <div className="pp-acoes">
                {passo && <button type="button" className="botao" onClick={() => mudar(p, passo.status)}>{passo.rotulo}</button>}
                {aAceitar && <button type="button" className="botao confirmar" onClick={() => mudar(p, 'separando', { aceito: true })}>Aceitar pedido</button>}
                {podeReceber && recebendo !== p.id && <button type="button" className="botao secundario" onClick={() => setRecebendo(p.id)}>Marcar como pago</button>}
                {!daMesa && <a className="botao whatsapp" href={linkWhatsApp(p.cliente_tel, aviso)} target="_blank" rel="noopener">Avisar no WhatsApp</a>}
                {ABERTOS.includes(p.status) && (cancelando === p.id ? (
                  <>
                    <button type="button" className="botao perigo" onClick={() => mudar(p, 'cancelado')}>{aAceitar ? 'Sim, recusar pedido' : 'Sim, cancelar pedido'}</button>
                    <button type="button" className="pp-link-botao" onClick={() => setCancelando(null)}>Não</button>
                  </>
                ) : (
                  <button type="button" className="pp-link-botao" onClick={() => setCancelando(p.id)}>{aAceitar ? 'Recusar' : 'Cancelar'}</button>
                ))}
              </div>
              {podeReceber && recebendo === p.id && (
                <div className="pp-pergunta">
                  <strong>Como o cliente pagou?</strong>
                  <div className="pp-formas" role="group" aria-label="Como o cliente pagou">
                    {(['pix', 'cartao', 'dinheiro'] as FormaPagamento[]).map((f) => (
                      <button key={f} type="button" onClick={() => mudar(p, p.status, { pagamento: f, pago_em: new Date().toISOString() })}>{PAGAMENTO[f]}</button>
                    ))}
                  </div>
                  <button type="button" className="pp-link-botao" onClick={() => setRecebendo(null)}>Ainda não pagou</button>
                </div>
              )}
              {cancelando === p.id && <p className="aviso-suave">{aAceitar ? 'O cliente vê no celular que o pedido não foi aceito.' : `Cancelar devolve ${comida ? 'os itens' : 'as peças'} ao estoque e não tem volta. ${daMesa ? (p.pago_em ? 'Devolva o dinheiro ao cliente.' : 'O valor sai da conta.') : 'Depois avise o cliente pelo WhatsApp.'}`}</p>}
            </li>
          );
        })}
      </ul>
      {naMesa && (
        <label className="pp-chave pp-som">
          <span><strong>Avisar com som</strong><small>Toca quando chega pedido novo, com esta tela aberta</small></span>
          <span className="pp-interruptor"><input type="checkbox" checked={som.ligado} onChange={som.alternar} /></span>
        </label>
      )}
    </>
  );
}
