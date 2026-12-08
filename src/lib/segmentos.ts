// O que muda de um segmento para outro na página do cliente: frase da capa, título da lista,
// botão principal, jeito de mostrar a lista e os itens de exemplo da prévia do painel.
// Comum a todos: capa (logo, nome, frase, texto, endereço), cores, fontes, foto, textura e WhatsApp.
import { segmentoDoTema, type Segmento } from './fontes.ts';

export interface ItemExemplo { nome: string; detalhe: string; preco: string }

export interface TextosSegmento {
  segmento: Segmento;
  /** Frase da capa quando o dono não escreveu a dele. */
  frase: string;
  /** Título acima da lista de serviços ou produtos. */
  tituloLista: string;
  /** Texto do botão principal (barra de baixo). */
  acao: string;
  /** agendamento: serviços em cartões; lista: cardápio em linhas; grade: peças em 2 colunas. */
  lista: 'servicos' | 'linhas' | 'grade';
  exemplos: [ItemExemplo, ItemExemplo];
}

export const TEXTOS_SEGMENTO: Record<Segmento, TextosSegmento> = {
  barbearia: {
    segmento: 'barbearia', frase: 'Escolha seu horário', tituloLista: 'Escolha o serviço', acao: 'Escolher horário', lista: 'servicos',
    exemplos: [{ nome: 'Corte', detalhe: '40 min', preco: 'R$ 40,00' }, { nome: 'Corte + barba', detalhe: '1h', preco: 'R$ 65,00' }],
  },
  beleza: {
    segmento: 'beleza', frase: 'Escolha seu horário', tituloLista: 'Escolha o serviço', acao: 'Escolher horário', lista: 'servicos',
    exemplos: [{ nome: 'Manicure', detalhe: '40 min', preco: 'R$ 35,00' }, { nome: 'Manicure + Pedicure', detalhe: '1h30', preco: 'R$ 60,00' }],
  },
  lanchonete: {
    segmento: 'lanchonete', frase: 'Faça seu pedido', tituloLista: 'Cardápio', acao: 'Ver pedido', lista: 'linhas',
    exemplos: [
      { nome: 'Cachorro-quente completo', detalhe: 'Salsicha, purê, milho e batata palha', preco: 'R$ 18,00' },
      { nome: 'Combo com refri', detalhe: 'Cachorro-quente e lata 350 ml', preco: 'R$ 25,00' },
    ],
  },
  vitrine: {
    segmento: 'vitrine', frase: 'Escolha suas peças', tituloLista: 'Peças', acao: 'Ver sacola', lista: 'grade',
    exemplos: [{ nome: 'Vestido midi', detalhe: 'P ao GG', preco: 'R$ 129,90' }, { nome: 'Camisa de linho', detalhe: 'P ao GG', preco: 'R$ 89,90' }],
  },
};

/**
 * Textos do negócio. A página de agendamento sempre fala em horário, mesmo que o tema seja de outro segmento;
 * a de pedidos usa os textos da lanchonete (tema comida) ou da loja.
 */
export function textosDoNegocio(tema: string, agendamento: boolean): TextosSegmento {
  const s = segmentoDoTema(tema);
  if (agendamento) return s === 'barbearia' || s === 'beleza' ? TEXTOS_SEGMENTO[s] : TEXTOS_SEGMENTO.beleza;
  return s === 'lanchonete' ? TEXTOS_SEGMENTO.lanchonete : TEXTOS_SEGMENTO.vitrine;
}

/** Amostra para a escolha da fonte do texto: o item de exemplo mais longo, com o preço. */
export const amostraDeTexto = (t: TextosSegmento) => `${t.exemplos[1].nome}  ${t.exemplos[1].preco}`;
