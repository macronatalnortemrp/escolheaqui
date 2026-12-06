import type { Aparencia } from '../../lib/aparencia.ts';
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
  aparencia: Aparencia;
  mensagens: Partial<Record<TipoMensagem, string>>;
  status: 'teste' | 'ativo' | 'suspenso';
  vence_em: string | null;
}

export const CAMPOS_NEGOCIO = 'id, nome, slug, tema, modulos, recursos, fuso, whatsapp, endereco, aparencia, mensagens, status, vence_em';

/** Telas do painel. As três últimas ficam dentro de Ajustes. */
export type Tela = 'agenda' | 'pedidos' | 'servicos' | 'equipe' | 'ajustes' | 'aparencia' | 'mensagens' | 'negocio';
export const DENTRO_DE_AJUSTES: Tela[] = ['aparencia', 'mensagens', 'negocio'];

export interface PropsTela {
  negocio: NegocioPainel;
  ehAdmin: boolean;
  aoSalvar: (n: NegocioPainel) => void;
  irPara: (t: Tela) => void;
}
