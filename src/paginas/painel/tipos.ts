import type { ConfigMesa } from '../../lib/mesa.ts';
import type { TipoMensagem } from '../../lib/mensagens.ts';

export interface NegocioPainel {
  id: string;
  nome: string;
  slug: string;
  tema: string;
  modulos: string[];
  recursos: Record<string, unknown>;
  fuso: string;
  whatsapp: string;
  endereco: string | null;
  mensagens: Partial<Record<TipoMensagem, string>>;
  status: 'teste' | 'ativo' | 'suspenso' | 'desativado';
  vence_em: string | null;
  entrega: unknown;
  formas_pagamento: ('pix' | 'cartao' | 'dinheiro')[];
  pix_chave: string | null;
  pix_nome: string | null;
  pix_cidade: string | null;
}

export const CAMPOS_NEGOCIO = 'id, nome, slug, tema, modulos, recursos, fuso, whatsapp, endereco, mensagens, status, vence_em, entrega, formas_pagamento, pix_chave, pix_nome, pix_cidade';

/** Telas do painel. As seis últimas ficam dentro de Ajustes. */
export type Tela = 'agenda' | 'pedidos' | 'comandas' | 'produtos' | 'servicos' | 'equipe' | 'faturamento' | 'ajustes'
  | 'aparencia' | 'mensagens' | 'negocio' | 'entrega' | 'fidelidade' | 'mesa';
export const DENTRO_DE_AJUSTES: Tela[] = ['aparencia', 'mensagens', 'negocio', 'entrega', 'fidelidade', 'mesa'];

/** Negócio de pedidos (loja, lanchonete) ou de agendamento (barbearia, beleza). */
export const ehDePedidos = (n: Pick<NegocioPainel, 'modulos'>) => !n.modulos.includes('agendamento');

/** Comandas e pedidos na mesa: só para lanchonete. */
export const podeTerMesa = (n: Pick<NegocioPainel, 'modulos' | 'tema'>) => ehDePedidos(n) && n.tema === 'comida';

/** Uma tela dentro da aba (ex.: a comanda aberta) troca o topo do painel por "voltar + título". */
export interface TopoDaTela { titulo: string; aoVoltar: () => void; semMenu?: boolean }

export interface PropsTela {
  negocio: NegocioPainel;
  ehAdmin: boolean;
  aoSalvar: (n: NegocioPainel) => void;
  irPara: (t: Tela) => void;
  /** null = o dono nunca mexeu nisso (ou o negócio não é lanchonete): tudo desligado. */
  mesa: ConfigMesa | null;
  aoSalvarMesa: (m: ConfigMesa) => void;
  definirTopo: (t: TopoDaTela | null) => void;
}
