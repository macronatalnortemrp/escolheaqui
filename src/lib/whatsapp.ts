// Monta as mensagens que chegam no WhatsApp do dono.
// Usa SEMPRE o que o banco devolveu (criar_pedido / criar_agendamento), nunca os valores da tela,
// para que o total da mensagem seja o mesmo que ficou gravado.

import { brl, dataCurta, hora, numeroPedido, whatsappInternacional } from './formatar.ts';

export interface ItemPedido {
  nome: string;
  quantidade: number;
  variacao: string | null;
  opcoes: string[];
  observacao: string | null;
  total_centavos: number;
}

export interface PedidoCriado {
  numero: number;
  negocio: string;
  whatsapp: string;
  endereco_negocio: string | null;
  pix_chave: string | null;
  itens: ItemPedido[];
  subtotal_centavos: number;
  taxa_centavos: number;
  /** Prêmio da fidelidade já descontado do total. */
  desconto_centavos?: number;
  total_centavos: number;
  entrega: 'retirada' | 'entrega';
  pagamento: 'pix' | 'cartao' | 'dinheiro';
}

export interface ServicoAgendado {
  nome: string;
  preco_centavos: number;
  duracao_min: number;
}

export interface AgendamentoCriado {
  numero: number;
  negocio: string;
  whatsapp: string;
  fuso: string;
  endereco_negocio: string | null;
  profissional: string;
  servicos: ServicoAgendado[];
  inicio: string;
  fim: string;
  valor_centavos: number;
  /** Prêmio da fidelidade já descontado do valor. */
  desconto_centavos?: number;
  taxa_deslocamento_centavos: number;
  local: 'estabelecimento' | 'domicilio';
}

export interface DadosCliente {
  nome: string;
  telefone: string;
  endereco?: string;
  bairro?: string;
  observacao?: string;
  trocoParaCentavos?: number;
  corEsmalte?: string;
}

/** O link que abre o WhatsApp com a mensagem escrita */
export function linkWhatsApp(numero: string, texto: string): string {
  return `https://wa.me/${whatsappInternacional(numero)}?text=${encodeURIComponent(texto)}`;
}

export const PAGAMENTO = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' } as const;

export function mensagemPedido(p: PedidoCriado, c: DadosCliente, linkPainel?: string): string {
  const l: string[] = [];
  l.push(`*NOVO PEDIDO #${numeroPedido(p.numero)}* – ${p.negocio}`, '');
  l.push(`*Cliente:* ${c.nome.trim()}`, `*WhatsApp:* ${c.telefone.trim()}`, '');
  l.push('*Itens:*');
  for (const i of p.itens) {
    l.push(`${i.quantidade}x ${i.nome} – ${brl(i.total_centavos)}`);
    const detalhes = [i.variacao, ...i.opcoes.map((o) => o.toLowerCase())].filter(Boolean).join(', ');
    if (detalhes) l.push(`   ${detalhes}`);
    if (i.observacao) l.push(`   Obs.: ${i.observacao}`);
  }
  l.push('', `Subtotal: ${brl(p.subtotal_centavos)}`);
  if (p.desconto_centavos) l.push(`Prêmio da fidelidade: -${brl(p.desconto_centavos)}`);
  if (p.taxa_centavos > 0) l.push(`Entrega${c.bairro ? ` (${c.bairro})` : ''}: ${brl(p.taxa_centavos)}`);
  l.push(`*Total: ${brl(p.total_centavos)}*`, '');
  l.push(`*Pagamento:* ${PAGAMENTO[p.pagamento]}`);
  if (p.pagamento === 'pix' && p.pix_chave) l.push(`Chave Pix: ${p.pix_chave}`);
  if (p.pagamento === 'dinheiro' && c.trocoParaCentavos) l.push(`Troco para: ${brl(c.trocoParaCentavos)}`);
  l.push('');
  l.push(p.entrega === 'entrega'
    ? `*Entregar em:* ${[c.endereco?.trim(), c.bairro?.trim()].filter(Boolean).join(', ')}`
    : `*Retirada:* ${p.endereco_negocio ?? 'no local'}`);
  if (c.observacao?.trim()) l.push('', `*Obs.:* ${c.observacao.trim()}`);
  if (linkPainel) l.push('', `Ver pedido: ${linkPainel}`);
  return l.join('\n');
}

export function mensagemAgendamento(a: AgendamentoCriado, c: DadosCliente, linkPainel?: string): string {
  const inicio = new Date(a.inicio);
  const fim = new Date(a.fim);
  const minutos = a.servicos.reduce((s, x) => s + x.duracao_min, 0);
  const l: string[] = [];
  l.push(`*NOVO AGENDAMENTO #${numeroPedido(a.numero)}* – ${a.negocio}`, '');
  l.push(`*Cliente:* ${c.nome.trim()}`, `*WhatsApp:* ${c.telefone.trim()}`, '');
  l.push(`*Serviços:* ${a.servicos.map((s) => s.nome).join(', ')} (${minutos} min)`);
  l.push(`*Profissional:* ${a.profissional}`);
  l.push(`*Data:* ${dataCurta(inicio, a.fuso)}`);
  l.push(`*Horário:* ${hora(inicio, a.fuso)} às ${hora(fim, a.fuso)}`);
  l.push(
    a.local === 'domicilio'
      ? `*Local:* Em casa: ${c.endereco?.trim() ?? ''}`
      : `*Local:* No estabelecimento${a.endereco_negocio ? `, ${a.endereco_negocio}` : ''}`,
  );
  if (c.corEsmalte) l.push(`*Cor do esmalte:* ${c.corEsmalte}`);
  const taxa = a.taxa_deslocamento_centavos > 0 ? ` (inclui ${brl(a.taxa_deslocamento_centavos)} de deslocamento)` : '';
  l.push('');
  if (a.desconto_centavos) l.push(`*Prêmio da fidelidade:* -${brl(a.desconto_centavos)}`);
  l.push(`*Valor:* ${brl(a.valor_centavos)}${taxa}, pagamento no local`);
  if (c.observacao?.trim()) l.push('', `*Obs.:* ${c.observacao.trim()}`);
  if (linkPainel) l.push('', `Confirmar ou cancelar: ${linkPainel}`);
  return l.join('\n');
}
