// O que o dono personaliza na página: textos da capa, fonte do título, logo e foto de fundo.
export interface Aparencia {
  frase?: string;
  subtitulo?: string;
  fonte?: string;        // id de src/lib/fontes.ts
  logo_url?: string;
  fundo_url?: string;
  escurecer?: number;    // 0 a 80 (%): película escura sobre a foto para o texto aparecer
  [outra: string]: unknown;
}

export const ESCURECER_PADRAO = 45;
