// Fontes do título da página que o dono pode escolher. Lista fechada: todas testadas com acento
// e no tamanho da capa. Cada uma é carregada do Google Fonts só quando é usada.

export interface Fonte {
  id: string;
  nome: string;
  grupo: 'Elegantes' | 'Manuscritas' | 'Vintage' | 'Modernas';
  familia: string;      // valor de font-family
  google: string;       // trecho family=... da URL do Google Fonts
  estilo?: { fontStyle?: string; fontWeight?: number; textTransform?: 'uppercase'; fontStretch?: string };
  escala?: number;      // fontes manuscritas parecem menores: sobe um pouco
}

export const FONTES: Fonte[] = [
  { id: 'gloock', nome: 'Gloock', grupo: 'Elegantes', familia: "'Gloock', serif", google: 'Gloock' },
  { id: 'playfair', nome: 'Playfair', grupo: 'Elegantes', familia: "'Playfair Display', serif", google: 'Playfair+Display:ital,wght@1,700', estilo: { fontStyle: 'italic', fontWeight: 700 } },
  { id: 'fraunces', nome: 'Fraunces', grupo: 'Elegantes', familia: "'Fraunces', serif", google: 'Fraunces:opsz,wght@9..144,800', estilo: { fontWeight: 800 } },
  { id: 'great-vibes', nome: 'Great Vibes', grupo: 'Manuscritas', familia: "'Great Vibes', cursive", google: 'Great+Vibes', escala: 1.3 },
  { id: 'dancing', nome: 'Dancing Script', grupo: 'Manuscritas', familia: "'Dancing Script', cursive", google: 'Dancing+Script:wght@700', estilo: { fontWeight: 700 }, escala: 1.1 },
  { id: 'pacifico', nome: 'Pacifico', grupo: 'Manuscritas', familia: "'Pacifico', cursive", google: 'Pacifico' },
  { id: 'sacramento', nome: 'Sacramento', grupo: 'Manuscritas', familia: "'Sacramento', cursive", google: 'Sacramento', escala: 1.35 },
  { id: 'caveat', nome: 'Caveat', grupo: 'Manuscritas', familia: "'Caveat', cursive", google: 'Caveat:wght@700', estilo: { fontWeight: 700 }, escala: 1.15 },
  { id: 'abril', nome: 'Abril Fatface', grupo: 'Vintage', familia: "'Abril Fatface', serif", google: 'Abril+Fatface' },
  { id: 'rye', nome: 'Rye', grupo: 'Vintage', familia: "'Rye', serif", google: 'Rye', escala: 0.85 },
  { id: 'limelight', nome: 'Limelight', grupo: 'Vintage', familia: "'Limelight', serif", google: 'Limelight', escala: 0.9 },
  { id: 'alfa-slab', nome: 'Alfa Slab One', grupo: 'Vintage', familia: "'Alfa Slab One', serif", google: 'Alfa+Slab+One', escala: 0.9 },
  { id: 'archivo', nome: 'Archivo', grupo: 'Modernas', familia: "'Archivo', sans-serif", google: 'Archivo:wdth,wght@62,800', estilo: { fontWeight: 800, fontStretch: '62%' } },
  { id: 'big-shoulders', nome: 'Big Shoulders', grupo: 'Modernas', familia: "'Big Shoulders Display', sans-serif", google: 'Big+Shoulders+Display:wght@900', estilo: { fontWeight: 900, textTransform: 'uppercase' } },
  { id: 'lilita', nome: 'Lilita One', grupo: 'Modernas', familia: "'Lilita One', sans-serif", google: 'Lilita+One' },
];

export const GRUPOS = ['Elegantes', 'Manuscritas', 'Vintage', 'Modernas'] as const;

export function acharFonte(id: string | undefined | null): Fonte | undefined {
  return FONTES.find((f) => f.id === id);
}

/** URL do Google Fonts para uma ou mais fontes da lista. */
export function urlFontes(fontes: Fonte[]): string {
  return `https://fonts.googleapis.com/css2?${fontes.map((f) => `family=${f.google}`).join('&')}&display=swap`;
}

/** Garante que a(s) fonte(s) estão carregadas na página (um <link> por conjunto, sem repetir). */
export function carregarFontes(fontes: Fonte[]): void {
  if (typeof document === 'undefined' || fontes.length === 0) return;
  const url = urlFontes(fontes);
  if (document.querySelector(`link[data-fontes="${CSS.escape(url)}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.dataset.fontes = url;
  document.head.appendChild(link);
}

/** Estilo inline do título com a fonte escolhida. */
export function estiloDaFonte(f: Fonte | undefined): Record<string, string | number> {
  if (!f) return {};
  return {
    fontFamily: f.familia,
    fontStyle: f.estilo?.fontStyle ?? 'normal',
    fontWeight: f.estilo?.fontWeight ?? 400,
    textTransform: f.estilo?.textTransform ?? 'none',
    fontStretch: f.estilo?.fontStretch ?? '100%',
    '--escala': f.escala ?? 1,
  };
}
