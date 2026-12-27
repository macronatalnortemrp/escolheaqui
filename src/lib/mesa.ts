// Comandas e pedidos na mesa (lanchonete): a configuração do dono, a conta e o link do QR code.
import type { StatusPedido } from './mensagens.ts';

export type FormaPagamento = 'pix' | 'cartao' | 'dinheiro';

/** As escolhas do dono (tabela atendimento_mesa). Sem linha no banco = tudo desligado. */
export interface ConfigMesa {
  ativo: boolean;
  qr: boolean;
  identificacao: 'mesa' | 'objeto' | 'nome';
  quantidade: number;
  aceite: 'manual' | 'automatico';
  pagamento: 'final' | 'na_hora';
}

export const CAMPOS_MESA = 'ativo, qr, identificacao, quantidade, aceite, pagamento';
export const MESA_PADRAO: ConfigMesa = { ativo: false, qr: false, identificacao: 'mesa', quantidade: 10, aceite: 'manual', pagamento: 'final' };

export interface ItemDaConta {
  nome: string;
  quantidade: number;
  variacao: string | null;
  opcoes: string[];
  observacao: string | null;
  total_centavos: number;
}

export interface PedidoDaComanda {
  id: string;
  numero: number;
  cliente_nome: string;
  itens: ItemDaConta[];
  total_centavos: number;
  status: StatusPedido;
  aceito: boolean;
  origem: 'site' | 'equipe' | 'qr';
  pago_em: string | null;
  pagamento: FormaPagamento | null;
  observacao: string | null;
  criado_em: string;
}

export interface Comanda {
  id: string;
  numero: number | null;
  nome: string;
  status: 'aberta' | 'fechada' | 'cancelada' | 'juntada';
  aberta_em: string;
  fechada_em: string | null;
  pedidos: PedidoDaComanda[];
}

/** "Mesa 5", ou o nome de quem está sem número. */
export const tituloDaComanda = (c: Pick<Comanda, 'numero' | 'nome'>) => (c.numero ? `Mesa ${c.numero}` : c.nome);
/** Para o meio da frase: "mesa 5" ou "comanda de Carla". */
export const comandaNaFrase = (c: Pick<Comanda, 'numero' | 'nome'>) => (c.numero ? `mesa ${c.numero}` : `comanda de ${c.nome}`);

const soma = (l: PedidoDaComanda[]) => l.reduce((s, p) => s + p.total_centavos, 0);

/** Os valores da conta. Pedido do QR code que o dono ainda não aceitou fica separado: pode ser recusado. */
export function contaDaComanda(pedidos: PedidoDaComanda[]) {
  const vivos = pedidos.filter((p) => p.status !== 'cancelado').sort((a, b) => a.criado_em.localeCompare(b.criado_em));
  const aceitos = vivos.filter((p) => p.aceito);
  const aReceber = soma(aceitos.filter((p) => !p.pago_em));
  const total = soma(aceitos);
  return { vivos, aceitos, faltaAceitar: vivos.filter((p) => !p.aceito), total, aReceber, pago: total - aReceber };
}

/** "1 pedido novo, 2 em preparo": o que ainda não chegou na mesa. */
export function andamentoDaComanda(pedidos: PedidoDaComanda[]): string {
  const { aceitos } = contaDaComanda(pedidos);
  const novos = aceitos.filter((p) => p.status === 'novo').length;
  const preparo = aceitos.filter((p) => p.status === 'separando' || p.status === 'pronto').length;
  const partes = [
    novos ? `${novos} ${novos === 1 ? 'pedido novo' : 'pedidos novos'}` : '',
    preparo ? `${preparo} ${novos ? '' : preparo === 1 ? 'pedido ' : 'pedidos '}em preparo` : '',
  ].filter(Boolean);
  return partes.join(', ');
}

/** Espera desde que o pedido chegou: "agora", "há 12 min", "há 1 h 05". */
export function espera(criadoEm: string, agora = Date.now()): string {
  const min = Math.floor((agora - new Date(criadoEm).getTime()) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
  const dias = Math.floor(min / 1440);
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** Número 0 = QR code único, para quem identifica só pelo nome. */
export interface MesaDoLink { mesa: number; codigo: string }

export const linkDaMesa = (origem: string, slug: string, m: MesaDoLink) => `${origem}/${slug}#mesa=${m.mesa}.${m.codigo}`;

/** Lê "#mesa=5.a1b2c3d4e5". O que não tem esse formato é ignorado. */
export function mesaDoEndereco(hash: string): MesaDoLink | null {
  const m = /^#mesa=(\d{1,3})\.([0-9a-f]{10})$/i.exec(hash);
  return m ? { mesa: Number(m[1]), codigo: m[2].toLowerCase() } : null;
}

/** Frase do topo da conta no celular do cliente, pelo andamento do que ainda não foi entregue. */
export function situacaoDaConta(pedidos: { status: StatusPedido; aceito: boolean }[], negocio: string): { titulo: string; texto: string } {
  const abertos = pedidos.filter((p) => !['cancelado', 'concluido'].includes(p.status));
  if (abertos.some((p) => !p.aceito)) return { titulo: 'Pedido enviado', texto: `${negocio} recebeu e já vai confirmar. Esta tela se atualiza sozinha.` };
  if (abertos.some((p) => p.status !== 'novo')) return { titulo: 'Pedido na cozinha', texto: `${negocio} aceitou e já está preparando.` };
  if (abertos.length) return { titulo: 'Pedido recebido', texto: `${negocio} recebeu e já vai começar a preparar.` };
  if (pedidos[0]?.status === 'cancelado') return { titulo: 'Pedido não aceito', texto: 'Fale com um atendente para saber o motivo ou escolha outra coisa.' };
  return { titulo: 'Tudo entregue', texto: 'Bom apetite! Se quiser mais alguma coisa, é só pedir por aqui.' };
}

const ERROS_DA_EQUIPE: Record<string, string> = {
  CONTA_MUDOU: 'A conta mudou enquanto esta tela estava aberta. Confira o valor novo e tente de novo.',
  PEDIDO_SEM_ACEITE: 'Há pedido do QR code esperando. Aceite ou recuse antes de fechar a conta.',
  PAGAMENTO_INVALIDO: 'Escolha como o cliente pagou.',
  COMANDA_FECHADA: 'Esta comanda já foi fechada ou cancelada. Volte para a lista.',
  COMANDA_PAGA: 'Esta parte da conta já foi paga. Devolva o dinheiro ao cliente e cancele o pedido em Pedidos.',
  COMANDAS_DESLIGADAS: 'As comandas estão desligadas. Ligue em Ajustes, Pedidos na mesa.',
  MESA_OCUPADA: 'Esse número já está em outra comanda aberta. Escolha outro número ou junte as duas.',
  MESA_INVALIDA: 'Escolha um número de 1 a 999.',
  NOME_OBRIGATORIO: 'Escolha o número da mesa ou digite o nome do cliente.',
  SEM_ESTOQUE: 'Um dos itens acabou no estoque. Diminua a quantidade ou tire o item.',
  ITEM_INDISPONIVEL: 'Um dos itens saiu do cardápio. Tire o item e lance de novo.',
  VARIACAO_INVALIDA: 'Uma das opções não existe mais no cardápio. Tire o item e escolha de novo.',
  OPCAO_: 'Uma das opções mudou no cardápio. Tire o item e escolha de novo.',
};

/** Frase para os erros das funções de comanda, para quem está no painel. */
export function erroDaComanda(e: { message?: string } | null): string {
  const c = Object.keys(ERROS_DA_EQUIPE).find((x) => e?.message?.includes(x));
  return c ? ERROS_DA_EQUIPE[c] : 'Não foi possível concluir. Confira a internet e tente de novo.';
}
