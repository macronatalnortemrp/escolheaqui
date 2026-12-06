export interface NegocioPainel {
  id: string;
  nome: string;
  slug: string;
  modulos: string[];
  fuso: string;
  whatsapp: string;
  endereco: string | null;
  aparencia: { frase?: string; subtitulo?: string; [chave: string]: unknown };
  status: 'teste' | 'ativo' | 'suspenso';
  vence_em: string | null;
}

export const CAMPOS_NEGOCIO = 'id, nome, slug, modulos, fuso, whatsapp, endereco, aparencia, status, vence_em';
