// A identidade visual de um cliente (tabela identidades): cores, fontes, imagens e textos da capa.
import type { CSSProperties } from 'react';
import { variaveisDaPaleta, comAlfa, type Paleta, type Papel } from './cores.ts';
import type { LayoutCapa } from './capa.ts';
import { acharFonteTexto, acharFonteTitulo, carregarFontes, variaveisDaFonteTitulo } from './fontes.ts';

export interface Identidade {
  negocio_id: string;
  cor_fundo: string | null;
  cor_cartao: string | null;
  cor_texto: string | null;
  cor_destaque: string | null;
  cor_detalhe: string | null;
  fonte_titulo: string | null;
  fonte_texto: string | null;
  logo_url: string | null;
  capa_url: string | null;
  textura_url: string | null;
  escurecer: number;
  frase: string | null;
  subtitulo: string | null;
  /** Posição da logo e das informações na capa e enquadramento da foto (nulo = padrão). */
  capa_layout: LayoutCapa | null;
}

export const CAMPOS_IDENTIDADE =
  'negocio_id, cor_fundo, cor_cartao, cor_texto, cor_destaque, cor_detalhe, fonte_titulo, fonte_texto, logo_url, capa_url, textura_url, escurecer, frase, subtitulo, capa_layout';

export function identidadeVazia(negocioId: string): Identidade {
  return {
    negocio_id: negocioId, cor_fundo: null, cor_cartao: null, cor_texto: null, cor_destaque: null, cor_detalhe: null,
    fonte_titulo: null, fonte_texto: null, logo_url: null, capa_url: null, textura_url: null, escurecer: 45, frase: null, subtitulo: null, capa_layout: null,
  };
}

/** Cores do tema de cada segmento, para completar o que o dono não escolheu. */
export const PALETA_DO_TEMA: Record<string, Paleta> = {
  moda: { fundo: '#F4F4F2', cartao: '#FFFFFF', texto: '#000000', destaque: '#000000', detalhe: '#DEDED9' },
  comida: { fundo: '#FFFFFF', cartao: '#FBF4EC', texto: '#2A1A12', destaque: '#D6332A', detalhe: '#C9A93A' },
  barbearia: { fundo: '#EDEFEC', cartao: '#FFFFFF', texto: '#12302A', destaque: '#12302A', detalhe: '#B98B3E' },
  beleza: { fundo: '#F7F1EF', cartao: '#FFFFFF', texto: '#3B1F2B', destaque: '#3B1F2B', detalhe: '#D9A9A6' },
};

const CAMPO: Record<Papel, keyof Identidade> = { fundo: 'cor_fundo', cartao: 'cor_cartao', texto: 'cor_texto', destaque: 'cor_destaque', detalhe: 'cor_detalhe' };
export const campoDaCor = (p: Papel) => CAMPO[p] as 'cor_fundo' | 'cor_cartao' | 'cor_texto' | 'cor_destaque' | 'cor_detalhe';

/** As 5 cores em uso: as escolhidas pelo dono, completadas pelas do tema. */
export function paletaEmUso(id: Identidade, tema: string): Paleta {
  const base = PALETA_DO_TEMA[tema] ?? PALETA_DO_TEMA.beleza;
  return {
    fundo: id.cor_fundo ?? base.fundo,
    cartao: id.cor_cartao ?? base.cartao,
    texto: id.cor_texto ?? base.texto,
    destaque: id.cor_destaque ?? base.destaque,
    detalhe: id.cor_detalhe ?? base.detalhe,
  };
}

const temCor = (id: Identidade) => Boolean(id.cor_fundo || id.cor_cartao || id.cor_texto || id.cor_destaque || id.cor_detalhe);

/** Estilo do elemento raiz da página do cliente: variáveis de cor, fontes e textura de fundo. */
export function estiloDaIdentidade(id: Identidade | null, tema: string): CSSProperties {
  if (!id) return {};
  const p = paletaEmUso(id, tema);
  const fonteT = acharFonteTitulo(id.fonte_titulo);
  const fonteX = acharFonteTexto(id.fonte_texto);
  const vars: Record<string, string> = {
    ...(temCor(id) ? variaveisDaPaleta(p) : {}),
    ...variaveisDaFonteTitulo(fonteT),
    ...(fonteX ? { '--fonte-texto': fonteX.familia } : {}),
  };
  if (id.textura_url) {
    // Película da cor de fundo por cima da textura, para o texto solto continuar legível
    vars['--textura'] = `linear-gradient(${comAlfa(p.fundo, 0.35)}, ${comAlfa(p.fundo, 0.35)}), url("${id.textura_url}")`;
  }
  return vars as CSSProperties;
}

export function carregarFontesDaIdentidade(id: Identidade | null): void {
  if (!id) return;
  const lista = [acharFonteTitulo(id.fonte_titulo), acharFonteTexto(id.fonte_texto)].filter((f): f is NonNullable<typeof f> => Boolean(f));
  carregarFontes(lista);
}
