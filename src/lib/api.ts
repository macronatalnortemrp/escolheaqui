// Acesso ao banco pela página pública. Só lê o que as regras de segurança liberam
// e grava apenas pelas funções criar_agendamento / criar_pedido.
import type { Ligacao } from './equipe.ts';
import { supabase } from './supabase.ts';
import type { AgendamentoCriado, PedidoCriado } from './whatsapp.ts';
import { lerEntrega, type ConfigEntrega, type GrupoProduto, type Produto, type Variacao } from './sacola.ts';
import { CAMPOS_PROGRAMA, type Cartao, type Programa } from './fidelidade.ts';
import { situacaoDoPlano, type Status } from './plano.ts';
import type { FormaPagamento, ItemDaConta } from './mesa.ts';
import type { StatusPedido } from './mensagens.ts';
import { CAMPOS_IDENTIDADE, type Identidade } from './identidade.ts';

export interface Negocio {
  id: string;
  slug: string;
  nome: string;
  tema: string;
  modulos: string[];
  recursos: Record<string, unknown>;
  whatsapp: string;
  endereco: string | null;
  fuso: string;
  entrega: ConfigEntrega;
  formas_pagamento: ('pix' | 'cartao' | 'dinheiro')[];
  pix_chave: string | null;
  pix_nome: string | null;
  pix_cidade: string | null;
}

export interface Servico {
  id: string;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  duracao_min: number;
  /** Foto de exemplo (opcional): aparece pequena ao lado do serviço e amplia ao tocar. */
  foto: string | null;
}

export interface Profissional {
  id: string;
  nome: string;
  foto_url: string | null;
}

export interface DadosAgenda {
  negocio: Negocio;
  identidade: Identidade | null;
  programa: Programa | null; // fidelidade ligada
  servicos: Servico[];
  profissionais: Profissional[];
  diasAbertos: number[]; // 0 = domingo
  ligacoes: Ligacao[];   // quais serviços cada profissional faz (sem linha = faz todos)
}

export interface Horario {
  slot_inicio: string;
  slot_fim: string;
  slot_profissional: string;
  slot_profissional_nome: string;
}

const CAMPOS_PUBLICOS = 'id, slug, nome, tema, modulos, recursos, whatsapp, endereco, fuso, entrega, formas_pagamento, pix_chave, pix_nome, pix_cidade, status, vence_em';

export interface Categoria {
  id: string;
  nome: string;
}

export interface DadosLoja {
  negocio: Negocio;
  identidade: Identidade | null;
  programa: Programa | null; // fidelidade ligada
  categorias: Categoria[];
  produtos: Produto[];
}

/** Negócio fora do ar por fim do teste ou suspensão: só o que a página de pausa mostra. */
export interface NegocioPausado { nome: string; tema: string; whatsapp: string; identidade: Identidade | null }

export type DadosPagina = { tipo: 'agenda'; dados: DadosAgenda } | { tipo: 'loja'; dados: DadosLoja } | { tipo: 'pausada'; negocio: NegocioPausado };

/** Carrega a página do negócio: agendamento, pedidos ou em pausa. null = negócio não existe ou foi desativado. */
export async function carregarPagina(slug: string): Promise<DadosPagina | null> {
  const { data, error } = await supabase.from('negocios').select(CAMPOS_PUBLICOS).eq('slug', slug).maybeSingle();
  if (error) throw error;
  // O dono e o admin enxergam o negócio mesmo em pausa; a página mostra a eles o mesmo que ao cliente
  if (!data || ['pausada', 'desativado'].includes(situacaoDoPlano(data as { status: Status; vence_em: string | null }).tipo)) {
    const pausada = await supabase.rpc('pagina_pausada', { p_slug: slug });
    if (pausada.error) throw pausada.error;
    return pausada.data ? { tipo: 'pausada', negocio: pausada.data as NegocioPausado } : null;
  }
  const negocio = { ...data, entrega: lerEntrega(data.entrega) } as Negocio;
  if (negocio.modulos.includes('agendamento')) return { tipo: 'agenda', dados: await carregarAgenda(negocio) };
  return { tipo: 'loja', dados: await carregarLoja(negocio) };
}

/** Programa de fidelidade ligado. Se falhar, a página segue sem ele. */
async function buscarPrograma(negocioId: string): Promise<Programa | null> {
  const { data } = await supabase.from('fidelidades').select(CAMPOS_PROGRAMA).eq('negocio_id', negocioId).eq('ativo', true).maybeSingle();
  return (data as unknown as Programa | null) ?? null;
}

/** O cartão de quem abriu o link. null = o link não vale neste negócio. */
export async function buscarCartao(slug: string, token: string): Promise<Cartao | null> {
  const { data, error } = await supabase.rpc('cartao_fidelidade', { p_slug: slug, p_token: token });
  if (error) throw error;
  return (data as Cartao | null) ?? null;
}

async function carregarAgenda(negocio: Negocio): Promise<DadosAgenda> {
  const [servicos, profissionais, expedientes, identidade, ligacoes, programa] = await Promise.all([
    supabase.from('itens').select('id, nome, descricao, preco_centavos, duracao_min, fotos(url, ordem)')
      .eq('negocio_id', negocio.id).eq('tipo', 'servico').eq('ativo', true).order('ordem'),
    supabase.from('profissionais').select('id, nome, foto_url')
      .eq('negocio_id', negocio.id).eq('ativo', true).order('ordem'),
    supabase.from('expedientes').select('dia_semana').eq('negocio_id', negocio.id),
    supabase.from('identidades').select(CAMPOS_IDENTIDADE).eq('negocio_id', negocio.id).maybeSingle(),
    supabase.from('profissional_servicos').select('profissional_id, item_id').eq('negocio_id', negocio.id),
    buscarPrograma(negocio.id),
  ]);
  for (const r of [servicos, profissionais, expedientes]) if (r.error) throw r.error;

  return {
    negocio,
    identidade: (identidade.data ?? null) as Identidade | null,
    programa,
    servicos: ((servicos.data ?? []) as (Omit<Servico, 'foto'> & { fotos: { url: string; ordem: number }[] | null })[])
      .map(({ fotos, ...s }) => ({ ...s, foto: [...(fotos ?? [])].sort((a, b) => a.ordem - b.ordem)[0]?.url ?? null })),
    profissionais: (profissionais.data ?? []) as Profissional[],
    diasAbertos: [...new Set((expedientes.data ?? []).map((e: { dia_semana: number }) => e.dia_semana))],
    ligacoes: (ligacoes.data ?? []) as Ligacao[],
  };
}

interface LinhaItem {
  id: string; categoria_id: string | null; nome: string; descricao: string | null;
  preco_centavos: number; preco_promo_centavos: number | null;
  fotos: { url: string; ordem: number }[];
  variacoes: (Variacao & { ativo: boolean })[];
  grupos_opcoes: { id: string; nome: string; min: number; max: number; ordem: number;
    opcoes: { id: string; nome: string; preco_extra_centavos: number; ativo: boolean; ordem: number }[] }[];
}

/** Categorias e itens ligados, com fotos, variações e opções em ordem. */
export async function carregarCatalogo(negocioId: string): Promise<{ categorias: Categoria[]; produtos: Produto[] }> {
  const [categorias, itens] = await Promise.all([
    supabase.from('categorias').select('id, nome').eq('negocio_id', negocioId).order('ordem').order('nome'),
    supabase.from('itens')
      .select('id, categoria_id, nome, descricao, preco_centavos, preco_promo_centavos, fotos(url, ordem), '
        + 'variacoes(id, cor, tamanho, estoque, preco_extra_centavos, ativo), '
        + 'grupos_opcoes(id, nome, min, max, ordem, opcoes(id, nome, preco_extra_centavos, ativo, ordem))')
      .eq('negocio_id', negocioId).eq('tipo', 'produto').eq('ativo', true).order('ordem').order('nome'),
  ]);
  for (const r of [categorias, itens]) if (r.error) throw r.error;
  const porOrdem = <T extends { ordem: number }>(a: T, b: T) => a.ordem - b.ordem;

  const produtos: Produto[] = ((itens.data ?? []) as unknown as LinhaItem[]).map((i) => ({
    id: i.id, categoria_id: i.categoria_id, nome: i.nome, descricao: i.descricao,
    preco_centavos: i.preco_centavos, preco_promo_centavos: i.preco_promo_centavos,
    fotos: [...(i.fotos ?? [])].sort(porOrdem).map((f) => f.url),
    variacoes: (i.variacoes ?? []).filter((v) => v.ativo).map(({ ativo: _, ...v }) => v),
    grupos: [...(i.grupos_opcoes ?? [])].sort(porOrdem).map((g): GrupoProduto => ({
      id: g.id, nome: g.nome, min: g.min, max: g.max,
      opcoes: [...(g.opcoes ?? [])].filter((o) => o.ativo).sort(porOrdem)
        .map((o) => ({ id: o.id, nome: o.nome, preco_extra_centavos: o.preco_extra_centavos })),
    })).filter((g) => g.opcoes.length > 0),
  }));
  return { categorias: (categorias.data ?? []) as Categoria[], produtos };
}

/** Página da loja ou cardápio. */
async function carregarLoja(negocio: Negocio): Promise<DadosLoja> {
  const [catalogo, identidade, programa] = await Promise.all([
    carregarCatalogo(negocio.id),
    supabase.from('identidades').select(CAMPOS_IDENTIDADE).eq('negocio_id', negocio.id).maybeSingle(),
    buscarPrograma(negocio.id),
  ]);
  return { negocio, identidade: (identidade.data ?? null) as Identidade | null, programa, ...catalogo };
}

/** Dias em que ninguém atende por folga ou feriado. Se falhar, a página segue sem marcar nada como fechado. */
export async function buscarDiasFechados(negocioId: string, de: string, ate: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('dias_fechados', { p_negocio: negocioId, p_de: de, p_ate: ate });
  return error || !Array.isArray(data) ? [] : (data as string[]);
}

export async function buscarHorarios(negocioId: string, data: string, servicos: string[], profissional: string | null): Promise<Horario[]> {
  const { data: linhas, error } = await supabase.rpc('horarios_livres', {
    p_negocio: negocioId,
    p_data: data,
    p_servicos: servicos,
    p_profissional: profissional,
  });
  if (error) throw error;
  return (linhas ?? []) as Horario[];
}

export interface PedidoAgendamento {
  servicos: string[];
  profissional_id: string | null;
  inicio: string;
  local: 'estabelecimento' | 'domicilio';
  endereco?: string;
  cor_esmalte?: string;
  observacao?: string;
  cliente_nome: string;
  cliente_tel: string;
  /** Prêmio da fidelidade: o token do cartão e qual prêmio usar. */
  cartao?: string;
  premio_id?: string;
}

export async function reservar(slug: string, dados: PedidoAgendamento): Promise<AgendamentoCriado> {
  const { data, error } = await supabase.rpc('criar_agendamento', { p_slug: slug, p_dados: dados });
  if (error) throw error;
  return data as AgendamentoCriado;
}

export interface ItemParaPedir { item_id: string; variacao_id: string | null; quantidade: number; opcoes: string[]; observacao?: string }

export interface DadosPedido {
  itens: ItemParaPedir[];
  entrega: 'retirada' | 'entrega';
  bairro?: string;
  endereco?: string;
  pagamento: 'pix' | 'cartao' | 'dinheiro';
  troco_para_centavos?: number;
  observacao?: string;
  cliente_nome: string;
  cliente_tel: string;
  /** Prêmio da fidelidade: o token do cartão e qual prêmio usar. */
  cartao?: string;
  premio_id?: string;
}

export async function fazerPedido(slug: string, dados: DadosPedido): Promise<PedidoCriado> {
  const { data, error } = await supabase.rpc('criar_pedido', { p_slug: slug, p_dados: dados });
  if (error) throw error;
  return data as PedidoCriado;
}

// ------------------------------------------------------------------ pedido na mesa, pelo QR code
/** O que o QR code abre: o número (0 = sem número) e como o dono escolheu atender. */
export interface MesaAberta { mesa: number; aceite: 'manual' | 'automatico'; pagamento: 'final' | 'na_hora' }

/** null = QR code que não vale (trocado, desligado ou de um número que não existe mais). */
export async function buscarMesa(slug: string, mesa: number, codigo: string): Promise<MesaAberta | null> {
  const { data, error } = await supabase.rpc('mesa_do_qr', { p_slug: slug, p_mesa: mesa, p_codigo: codigo });
  if (error) throw error;
  return (data as MesaAberta | null) ?? null;
}

export interface DadosPedidoMesa {
  mesa: number;
  codigo: string;
  /** Token da conta que este celular já tem aberta. */
  comanda?: string;
  cliente_nome?: string;
  observacao?: string;
  pagamento?: FormaPagamento;
  itens: ItemParaPedir[];
}

export async function pedirNaMesa(slug: string, dados: DadosPedidoMesa): Promise<{ comanda: string; numero: number; total_centavos: number; aceito: boolean }> {
  const { data, error } = await supabase.rpc('pedir_na_mesa', { p_slug: slug, p_dados: dados });
  if (error) throw error;
  return data;
}

export interface ContaDaMesa {
  mesa: number | null;
  nome: string;
  status: 'aberta' | 'fechada' | 'cancelada' | 'juntada';
  total_centavos: number;
  a_pagar_centavos: number;
  /** Do mais novo para o mais antigo. */
  pedidos: { id: string; numero: number; criado_em: string; status: StatusPedido; aceito: boolean; pago: boolean; pagamento: FormaPagamento | null; total_centavos: number; itens: ItemDaConta[] }[];
}

export async function buscarConta(slug: string, token: string): Promise<ContaDaMesa | null> {
  const { data, error } = await supabase.rpc('conta_da_mesa', { p_slug: slug, p_token: token });
  if (error) throw error;
  return (data as ContaDaMesa | null) ?? null;
}
