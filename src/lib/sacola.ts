// Catálogo e sacola da página de pedidos (loja e lanchonete).
// O preço aqui é só uma prévia para o cliente: quem decide o valor é o banco (criar_pedido),
// com as mesmas regras: promoção, acréscimo da variação, adicionais e taxa por bairro.

export interface Variacao {
  id: string;
  cor: string | null;
  tamanho: string | null;
  estoque: number | null; // null = sem controle de estoque
  preco_extra_centavos: number;
}

export interface OpcaoProduto {
  id: string;
  nome: string;
  preco_extra_centavos: number;
}

export interface GrupoProduto {
  id: string;
  nome: string;
  min: number;
  max: number;
  opcoes: OpcaoProduto[];
}

export interface Produto {
  id: string;
  categoria_id: string | null;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  preco_promo_centavos: number | null;
  fotos: string[];
  variacoes: Variacao[];
  grupos: GrupoProduto[];
}

export interface LinhaSacola {
  chave: string;
  item_id: string;
  variacao_id: string | null;
  opcoes: string[];
  observacao: string;
  quantidade: number;
}

export interface ConfigEntrega {
  retirada: boolean;
  entrega: boolean;
  taxa_padrao_centavos: number;
  taxas: { bairro: string; taxa_centavos: number }[];
  tempo?: string;
}

export const ENTREGA_PADRAO: ConfigEntrega = { retirada: true, entrega: false, taxa_padrao_centavos: 0, taxas: [] };

/** Lê a configuração de entrega do banco, completando o que faltar. */
export function lerEntrega(bruto: unknown): ConfigEntrega {
  const e = (bruto ?? {}) as Partial<ConfigEntrega>;
  return {
    retirada: e.retirada !== false,
    entrega: e.entrega === true,
    taxa_padrao_centavos: Number(e.taxa_padrao_centavos ?? 0) || 0,
    taxas: Array.isArray(e.taxas) ? e.taxas.filter((t) => t && typeof t.bairro === 'string' && t.bairro.trim()) : [],
    tempo: typeof e.tempo === 'string' && e.tempo.trim() ? e.tempo.trim() : undefined,
  };
}

export const precoBase = (p: Pick<Produto, 'preco_centavos' | 'preco_promo_centavos'>) =>
  p.preco_promo_centavos ?? p.preco_centavos;

/** Preço de uma unidade com a variação e os adicionais escolhidos. */
export function precoUnitario(p: Produto, variacaoId: string | null, opcoes: string[]): number {
  const v = p.variacoes.find((x) => x.id === variacaoId);
  const extras = p.grupos.flatMap((g) => g.opcoes).filter((o) => opcoes.includes(o.id))
    .reduce((s, o) => s + o.preco_extra_centavos, 0);
  return precoBase(p) + (v?.preco_extra_centavos ?? 0) + extras;
}

/** O que ainda falta escolher antes de pôr na sacola, ou null se está tudo certo. */
export function faltaEscolher(p: Produto, variacaoId: string | null, opcoes: string[]): string | null {
  if (p.variacoes.length) {
    const v = p.variacoes.find((x) => x.id === variacaoId);
    if (!v) {
      const temCor = p.variacoes.some((x) => x.cor);
      const temTamanho = p.variacoes.some((x) => x.tamanho);
      return temCor && temTamanho ? 'Escolha a cor e o tamanho.' : temCor ? 'Escolha a cor.' : 'Escolha o tamanho.';
    }
    if (v.estoque !== null && v.estoque <= 0) return 'Essa opção acabou. Escolha outra.';
  }
  for (const g of p.grupos) {
    const n = g.opcoes.filter((o) => opcoes.includes(o.id)).length;
    if (n < g.min) return g.min === 1 ? `Escolha: ${g.nome}.` : `Escolha pelo menos ${g.min} em ${g.nome}.`;
    if (n > g.max) return `Escolha no máximo ${g.max} em ${g.nome}.`;
  }
  return null;
}

/** Itens iguais (mesma variação, opções e observação) viram uma linha só, somando a quantidade. */
export function chaveDaLinha(itemId: string, variacaoId: string | null, opcoes: string[], observacao: string): string {
  return [itemId, variacaoId ?? '', [...opcoes].sort().join('+'), observacao.trim().toLowerCase()].join('|');
}

export function adicionar(sacola: LinhaSacola[], nova: Omit<LinhaSacola, 'chave'>): LinhaSacola[] {
  const chave = chaveDaLinha(nova.item_id, nova.variacao_id, nova.opcoes, nova.observacao);
  const existe = sacola.find((l) => l.chave === chave);
  if (existe) return sacola.map((l) => (l.chave === chave ? { ...l, quantidade: Math.min(99, l.quantidade + nova.quantidade) } : l));
  return [...sacola, { ...nova, observacao: nova.observacao.trim(), chave }];
}

/** Tira da sacola o que não existe mais no catálogo (produto desligado, variação apagada, opção removida). */
export function limparSacola(sacola: LinhaSacola[], produtos: Produto[]): LinhaSacola[] {
  return sacola.filter((l) => {
    const p = produtos.find((x) => x.id === l.item_id);
    if (!p) return false;
    if (p.variacoes.length && !p.variacoes.some((v) => v.id === l.variacao_id)) return false;
    const ids = p.grupos.flatMap((g) => g.opcoes.map((o) => o.id));
    return l.opcoes.every((o) => ids.includes(o)) && faltaEscolher(p, l.variacao_id, l.opcoes) === null;
  });
}

export function subtotal(sacola: LinhaSacola[], produtos: Produto[]): number {
  return sacola.reduce((s, l) => {
    const p = produtos.find((x) => x.id === l.item_id);
    return p ? s + precoUnitario(p, l.variacao_id, l.opcoes) * l.quantidade : s;
  }, 0);
}

export const quantidadeTotal = (sacola: LinhaSacola[]) => sacola.reduce((s, l) => s + l.quantidade, 0);

/** As linhas do jeito que o banco espera receber. */
export const itensParaPedir = (sacola: LinhaSacola[]) => sacola.map((l) => ({
  item_id: l.item_id, variacao_id: l.variacao_id, quantidade: l.quantidade, opcoes: l.opcoes, observacao: l.observacao || undefined,
}));

/** Taxa de entrega igual à do banco: bairro da lista (sem diferenciar maiúsculas) ou a taxa padrão. */
export function taxaDoBairro(e: ConfigEntrega, bairro: string): number {
  const b = bairro.trim().toLowerCase();
  const achado = e.taxas.find((t) => t.bairro.trim().toLowerCase() === b);
  return achado ? achado.taxa_centavos : e.taxa_padrao_centavos;
}

/** Detalhes da linha para o talão: "Azul, M", "ao ponto, bacon". */
export function detalhesDaLinha(p: Produto, l: Pick<LinhaSacola, 'variacao_id' | 'opcoes'>): string[] {
  const v = p.variacoes.find((x) => x.id === l.variacao_id);
  const nomes = p.grupos.flatMap((g) => g.opcoes).filter((o) => l.opcoes.includes(o.id)).map((o) => o.nome.toLowerCase());
  return [v ? [v.cor, v.tamanho].filter(Boolean).join(', ') : '', ...nomes].filter(Boolean);
}

const ORDEM_TAMANHOS = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'EG', 'EGG', 'U', 'ÚNICO'];

/** Ordena tamanhos como numa arara: PP, P, M, G, GG... e números em ordem crescente. */
export function ordenarTamanhos(lista: string[]): string[] {
  const peso = (t: string) => {
    const i = ORDEM_TAMANHOS.indexOf(t.trim().toUpperCase());
    if (i >= 0) return i;
    const n = Number(t.replace(',', '.'));
    return Number.isFinite(n) ? 100 + n : 1000;
  };
  return [...lista].sort((a, b) => peso(a) - peso(b) || a.localeCompare(b, 'pt-BR'));
}

/** Cores e tamanhos que aparecem nas variações, sem repetir. */
export function coresETamanhos(variacoes: Variacao[]): { cores: string[]; tamanhos: string[] } {
  const cores = [...new Set(variacoes.map((v) => v.cor).filter((c): c is string => !!c))];
  const tamanhos = ordenarTamanhos([...new Set(variacoes.map((v) => v.tamanho).filter((t): t is string => !!t))]);
  return { cores, tamanhos };
}

/** A variação que corresponde à cor e ao tamanho escolhidos. */
export function acharVariacao(variacoes: Variacao[], cor: string | null, tamanho: string | null): Variacao | null {
  return variacoes.find((v) => (v.cor ?? null) === cor && (v.tamanho ?? null) === tamanho) ?? null;
}

export const esgotada = (v: Variacao | null | undefined) => !!v && v.estoque !== null && v.estoque <= 0;

/** Painel: "Preto, Azul" x "P, M, G" vira a grade de variações a criar. */
export function gerarGrade(cores: string, tamanhos: string): { cor: string | null; tamanho: string | null }[] {
  const separar = (t: string) => [...new Set(t.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))];
  const c = separar(cores);
  const t = ordenarTamanhos(separar(tamanhos));
  if (!c.length && !t.length) return [];
  if (!c.length) return t.map((tamanho) => ({ cor: null, tamanho }));
  if (!t.length) return c.map((cor) => ({ cor, tamanho: null }));
  return c.flatMap((cor) => t.map((tamanho) => ({ cor, tamanho })));
}
