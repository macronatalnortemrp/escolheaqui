// Negócios de exemplo da landing e a mensagem que cada escolha gera. Sem DOM, para dar para testar.
import { brl, numeroPedido } from '../lib/formatar.ts';
import { TEXTOS_SEGMENTO } from '../lib/segmentos.ts';
import type { Segmento } from '../lib/fontes.ts';

export type Tema = 'comida' | 'barbearia' | 'beleza' | 'moda';

export interface ItemDaTela { nome: string; detalhe: string; centavos: number }

export interface NegocioExemplo {
  tipo: string;
  segmento: Segmento;
  nome: string;
  agenda: boolean;
  cliente: string;
  /** Últimas linhas da mensagem: entrega e pagamento, ou data e horário. */
  final: string;
  resposta: string;
  itens: ItemDaTela[];
  escolhidos: number[];
}

/** WhatsApp que recebe quem quer contratar. */
export const WHATSAPP_VENDAS = '84988981921';
export const NUMERO_EXEMPLO = numeroPedido(43);

export const NEGOCIOS: Record<Tema, NegocioExemplo> = {
  comida: {
    tipo: 'Lanchonete', segmento: 'lanchonete', nome: 'Chapa Quente', agenda: false, cliente: 'Marina',
    final: 'Entregar em: Rua das Flores, 100\nPagamento: Pix', resposta: 'Recebido, Marina! Já vai para a chapa.',
    itens: [
      { nome: 'Smash da casa', detalhe: 'Pão, carne e queijo', centavos: 2800 },
      { nome: 'Batata frita', detalhe: 'Porção média', centavos: 1500 },
      { nome: 'Refrigerante', detalhe: 'Lata 350 ml', centavos: 600 },
    ],
    escolhidos: [0, 1],
  },
  barbearia: {
    tipo: 'Barbearia', segmento: 'barbearia', nome: 'Barbearia Cais', agenda: true, cliente: 'João',
    final: 'Data: sábado\nHorário: 14:30', resposta: 'Confirmado, João! Até sábado.',
    itens: [
      { nome: 'Corte', detalhe: '40 min', centavos: 4000 },
      { nome: 'Barba', detalhe: '25 min', centavos: 2500 },
      { nome: 'Sobrancelha', detalhe: '10 min', centavos: 1500 },
    ],
    escolhidos: [0, 1],
  },
  beleza: {
    tipo: 'Beleza', segmento: 'beleza', nome: 'Studio Íris', agenda: true, cliente: 'Renata',
    final: 'Data: sexta\nHorário: 10:00', resposta: 'Confirmado, Renata! Até sexta.',
    itens: [
      { nome: 'Manicure', detalhe: '40 min', centavos: 3500 },
      { nome: 'Pedicure', detalhe: '50 min', centavos: 3500 },
      { nome: 'Esmaltação em gel', detalhe: '1h', centavos: 7000 },
    ],
    escolhidos: [0, 1],
  },
  moda: {
    tipo: 'Loja', segmento: 'vitrine', nome: 'Bella Moda', agenda: false, cliente: 'Paula',
    final: 'Retirada: na loja\nPagamento: Cartão', resposta: 'Separado, Paula! Pode vir buscar.',
    itens: [
      { nome: 'Vestido midi', detalhe: 'Tamanho M', centavos: 12990 },
      { nome: 'Camisa de linho', detalhe: 'Tamanho P', centavos: 8990 },
      { nome: 'Saia longa', detalhe: 'Tamanho M', centavos: 9990 },
    ],
    escolhidos: [0],
  },
};

export const TEMAS = Object.keys(NEGOCIOS) as Tema[];
export const textosDoTema = (tema: Tema) => TEXTOS_SEGMENTO[NEGOCIOS[tema].segmento];

/** Marca ou desmarca um item; sempre fica pelo menos um. */
export function alternar(escolhidos: number[], item: number): number[] {
  if (!escolhidos.includes(item)) return [...escolhidos, item].sort((a, b) => a - b);
  return escolhidos.length > 1 ? escolhidos.filter((i) => i !== item) : escolhidos;
}

export const total = (n: NegocioExemplo, escolhidos: number[]) => escolhidos.reduce((soma, i) => soma + n.itens[i].centavos, 0);

export interface MensagemExemplo { titulo: string; itens: string; total: string; final: string }

export function mensagemExemplo(n: NegocioExemplo, escolhidos: number[]): MensagemExemplo {
  return {
    titulo: `NOVO ${n.agenda ? 'AGENDAMENTO' : 'PEDIDO'} #${NUMERO_EXEMPLO}`,
    itens: escolhidos.map((i) => (n.agenda ? '' : '1x ') + n.itens[i].nome).join('\n'),
    total: `Total: ${brl(total(n, escolhidos))}`,
    final: n.final,
  };
}

export const CONVITE_PADRAO = 'Olá! Vi o site do Escolhe Aqui e quero uma página para o meu negócio.';

/** Mensagem de quem montou a prévia: já conta o nome e o tipo do negócio. */
export function convitePersonalizado(nome: string, tema: Tema): string {
  const n = nome.trim();
  if (!n || n === NEGOCIOS[tema].nome) return `Olá! Montei uma prévia no site do Escolhe Aqui (${NEGOCIOS[tema].tipo}) e quero uma página assim.`;
  return `Olá! Montei uma prévia no site do Escolhe Aqui para ${n} (${NEGOCIOS[tema].tipo}) e quero uma página assim.`;
}
