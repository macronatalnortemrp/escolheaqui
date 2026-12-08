// Posição da logo e do bloco de informações dentro da capa, e o enquadramento da foto.
// Tudo em porcentagem (0 a 100), então a capa fica igual no celular, no computador e na prévia do painel.
// Logo e informações: 0 = encostado no começo da área, 100 = encostado no fim (nunca sai da capa).
// Foto: o ponto da imagem que fica alinhado ao mesmo ponto da capa (como background-position).

export interface Ponto { x: number; y: number }
export interface LayoutCapa { logo?: Ponto; info?: Ponto; foto?: Ponto }

export const LAYOUT_PADRAO: Required<LayoutCapa> = {
  logo: { x: 0, y: 0 },
  info: { x: 0, y: 100 },
  foto: { x: 50, y: 50 },
};

const limitar = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;

function ponto(v: unknown): Ponto | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { x, y } = v as Record<string, unknown>;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return { x: limitar(x), y: limitar(y) };
}

/** Lê o que veio do banco (pode ser nulo ou incompleto) e completa com o padrão. */
export function layoutEmUso(v: unknown): Required<LayoutCapa> {
  const l = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    logo: ponto(l.logo) ?? LAYOUT_PADRAO.logo,
    info: ponto(l.info) ?? LAYOUT_PADRAO.info,
    foto: ponto(l.foto) ?? LAYOUT_PADRAO.foto,
  };
}

/** O que guardar no banco: só o que difere do padrão; nada diferente = nulo. */
export function layoutParaSalvar(l: LayoutCapa | null): LayoutCapa | null {
  if (!l) return null;
  const saida: LayoutCapa = {};
  for (const k of ['logo', 'info', 'foto'] as const) {
    const p = ponto(l[k]);
    if (p && (p.x !== LAYOUT_PADRAO[k].x || p.y !== LAYOUT_PADRAO[k].y)) saida[k] = p;
  }
  return Object.keys(saida).length ? saida : null;
}

/**
 * Peça arrastada dentro da área: a partir do ponto inicial e do deslocamento em pixels,
 * devolve a nova posição em porcentagem do espaço livre (área menos o tamanho da peça).
 */
export function arrastarPeca(inicio: Ponto, dx: number, dy: number, area: { w: number; h: number }, peca: { w: number; h: number }): Ponto {
  const livreX = area.w - peca.w;
  const livreY = area.h - peca.h;
  return {
    x: livreX > 0 ? limitar(inicio.x + (dx / livreX) * 100) : 0,
    y: livreY > 0 ? limitar(inicio.y + (dy / livreY) * 100) : 0,
  };
}

/**
 * Proporção da capa (largura / altura) para uma foto: a da própria foto, limitada entre 4 x 5 e 16 x 9.
 * Fora desses limites a foto aparece inteira com uma cópia desfocada preenchendo o resto. 0 = sem foto.
 */
export function proporcaoDaCapa(w: number, h: number): number {
  if (!w || !h) return 0;
  return Math.round(Math.min(16 / 9, Math.max(4 / 5, w / h)) * 1000) / 1000;
}
