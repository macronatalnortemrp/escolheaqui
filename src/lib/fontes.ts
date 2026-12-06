// Fontes que o dono pode escolher: 41 para o título e 9 para o texto do corpo.
// Lista fechada, testada com acento. Cada fonte é baixada do Google Fonts só quando é usada,
// então a página do cliente carrega só as duas que ele escolheu.

export type Segmento = 'beleza' | 'barbearia' | 'lanchonete' | 'vitrine';

export interface FonteTitulo {
  id: string;
  nome: string;
  grupo: 'Manuscritas' | 'Elegantes' | 'Vintage e placa' | 'Divertidas' | 'Modernas e condensadas';
  familia: string;
  google: string;
  segmentos: Segmento[];
  peso?: number;
  italico?: boolean;
  caixaAlta?: boolean;
  largura?: string;
  escala?: number;   // manuscritas parecem menores no mesmo tamanho: sobe um pouco
}

export interface FonteTexto { id: string; nome: string; familia: string; google: string }

export const FONTES_TITULO: FonteTitulo[] = [
  { id: 'great-vibes', nome: 'Great Vibes', grupo: 'Manuscritas', familia: "'Great Vibes', cursive", google: 'Great+Vibes', segmentos: ['beleza'], escala: 1.3 },
  { id: 'allura', nome: 'Allura', grupo: 'Manuscritas', familia: "'Allura', cursive", google: 'Allura', segmentos: ['beleza'], escala: 1.35 },
  { id: 'alex-brush', nome: 'Alex Brush', grupo: 'Manuscritas', familia: "'Alex Brush', cursive", google: 'Alex+Brush', segmentos: ['beleza'], escala: 1.25 },
  { id: 'pinyon-script', nome: 'Pinyon Script', grupo: 'Manuscritas', familia: "'Pinyon Script', cursive", google: 'Pinyon+Script', segmentos: ['beleza'], escala: 1.15 },
  { id: 'parisienne', nome: 'Parisienne', grupo: 'Manuscritas', familia: "'Parisienne', cursive", google: 'Parisienne', segmentos: ['beleza', 'vitrine'], escala: 1.15 },
  { id: 'sacramento', nome: 'Sacramento', grupo: 'Manuscritas', familia: "'Sacramento', cursive", google: 'Sacramento', segmentos: ['beleza'], escala: 1.35 },
  { id: 'dancing', nome: 'Dancing Script', grupo: 'Manuscritas', familia: "'Dancing Script', cursive", google: 'Dancing+Script:wght@700', segmentos: ['beleza', 'lanchonete'], peso: 700, escala: 1.1 },
  { id: 'pacifico', nome: 'Pacifico', grupo: 'Manuscritas', familia: "'Pacifico', cursive", google: 'Pacifico', segmentos: ['lanchonete'] },
  { id: 'satisfy', nome: 'Satisfy', grupo: 'Manuscritas', familia: "'Satisfy', cursive", google: 'Satisfy', segmentos: ['lanchonete', 'beleza'], escala: 1.1 },
  { id: 'caveat', nome: 'Caveat', grupo: 'Manuscritas', familia: "'Caveat', cursive", google: 'Caveat:wght@700', segmentos: ['lanchonete'], peso: 700, escala: 1.15 },
  { id: 'cormorant', nome: 'Cormorant', grupo: 'Elegantes', familia: "'Cormorant Garamond', serif", google: 'Cormorant+Garamond:wght@600', segmentos: ['beleza', 'vitrine'], peso: 600, escala: 1.1 },
  { id: 'cinzel', nome: 'Cinzel', grupo: 'Elegantes', familia: "'Cinzel', serif", google: 'Cinzel:wght@600', segmentos: ['beleza', 'vitrine', 'barbearia'], peso: 600, escala: 0.9 },
  { id: 'playfair', nome: 'Playfair', grupo: 'Elegantes', familia: "'Playfair Display', serif", google: 'Playfair+Display:ital,wght@1,600', segmentos: ['beleza', 'vitrine'], peso: 600, italico: true },
  { id: 'gloock', nome: 'Gloock', grupo: 'Elegantes', familia: "'Gloock', serif", google: 'Gloock', segmentos: ['beleza', 'vitrine'] },
  { id: 'bodoni', nome: 'Bodoni', grupo: 'Elegantes', familia: "'Bodoni Moda', serif", google: 'Bodoni+Moda:wght@600', segmentos: ['vitrine', 'beleza'], peso: 600 },
  { id: 'marcellus', nome: 'Marcellus', grupo: 'Elegantes', familia: "'Marcellus', serif", google: 'Marcellus', segmentos: ['beleza', 'vitrine'] },
  { id: 'italiana', nome: 'Italiana', grupo: 'Elegantes', familia: "'Italiana', serif", google: 'Italiana', segmentos: ['vitrine', 'beleza'], escala: 1.05 },
  { id: 'dm-serif', nome: 'DM Serif', grupo: 'Elegantes', familia: "'DM Serif Display', serif", google: 'DM+Serif+Display', segmentos: ['vitrine', 'beleza', 'lanchonete'] },
  { id: 'prata', nome: 'Prata', grupo: 'Elegantes', familia: "'Prata', serif", google: 'Prata', segmentos: ['beleza', 'vitrine'] },
  { id: 'rye', nome: 'Rye', grupo: 'Vintage e placa', familia: "'Rye', serif", google: 'Rye', segmentos: ['barbearia'], escala: 0.85 },
  { id: 'alfa-slab', nome: 'Alfa Slab One', grupo: 'Vintage e placa', familia: "'Alfa Slab One', serif", google: 'Alfa+Slab+One', segmentos: ['barbearia', 'lanchonete'], escala: 0.9 },
  { id: 'abril', nome: 'Abril Fatface', grupo: 'Vintage e placa', familia: "'Abril Fatface', serif", google: 'Abril+Fatface', segmentos: ['barbearia', 'vitrine'] },
  { id: 'limelight', nome: 'Limelight', grupo: 'Vintage e placa', familia: "'Limelight', serif", google: 'Limelight', segmentos: ['barbearia', 'vitrine'], escala: 0.9 },
  { id: 'ultra', nome: 'Ultra', grupo: 'Vintage e placa', familia: "'Ultra', serif", google: 'Ultra', segmentos: ['barbearia', 'lanchonete'], escala: 0.85 },
  { id: 'sancreek', nome: 'Sancreek', grupo: 'Vintage e placa', familia: "'Sancreek', serif", google: 'Sancreek', segmentos: ['barbearia'], escala: 0.95 },
  { id: 'holtwood', nome: 'Holtwood', grupo: 'Vintage e placa', familia: "'Holtwood One SC', serif", google: 'Holtwood+One+SC', segmentos: ['barbearia'], escala: 0.75 },
  { id: 'bevan', nome: 'Bevan', grupo: 'Vintage e placa', familia: "'Bevan', serif", google: 'Bevan', segmentos: ['barbearia'], escala: 0.85 },
  { id: 'lilita', nome: 'Lilita One', grupo: 'Divertidas', familia: "'Lilita One', sans-serif", google: 'Lilita+One', segmentos: ['lanchonete'] },
  { id: 'bungee', nome: 'Bungee', grupo: 'Divertidas', familia: "'Bungee', sans-serif", google: 'Bungee', segmentos: ['lanchonete', 'barbearia'], escala: 0.8 },
  { id: 'luckiest-guy', nome: 'Luckiest Guy', grupo: 'Divertidas', familia: "'Luckiest Guy', sans-serif", google: 'Luckiest+Guy', segmentos: ['lanchonete'], escala: 0.9 },
  { id: 'chewy', nome: 'Chewy', grupo: 'Divertidas', familia: "'Chewy', sans-serif", google: 'Chewy', segmentos: ['lanchonete'] },
  { id: 'fredoka', nome: 'Fredoka', grupo: 'Divertidas', familia: "'Fredoka', sans-serif", google: 'Fredoka:wght@600', segmentos: ['lanchonete'], peso: 600 },
  { id: 'righteous', nome: 'Righteous', grupo: 'Divertidas', familia: "'Righteous', sans-serif", google: 'Righteous', segmentos: ['lanchonete', 'barbearia'] },
  { id: 'archivo', nome: 'Archivo condensada', grupo: 'Modernas e condensadas', familia: "'Archivo', sans-serif", google: 'Archivo:wdth,wght@62,800', segmentos: ['vitrine'], peso: 800, largura: '62%' },
  { id: 'big-shoulders', nome: 'Big Shoulders', grupo: 'Modernas e condensadas', familia: "'Big Shoulders Display', sans-serif", google: 'Big+Shoulders+Display:wght@800', segmentos: ['barbearia', 'vitrine'], peso: 800, caixaAlta: true },
  { id: 'bebas', nome: 'Bebas Neue', grupo: 'Modernas e condensadas', familia: "'Bebas Neue', sans-serif", google: 'Bebas+Neue', segmentos: ['barbearia', 'vitrine', 'lanchonete'], caixaAlta: true, escala: 1.1 },
  { id: 'oswald', nome: 'Oswald', grupo: 'Modernas e condensadas', familia: "'Oswald', sans-serif", google: 'Oswald:wght@600', segmentos: ['barbearia', 'vitrine', 'lanchonete'], peso: 600, caixaAlta: true },
  { id: 'anton', nome: 'Anton', grupo: 'Modernas e condensadas', familia: "'Anton', sans-serif", google: 'Anton', segmentos: ['barbearia', 'lanchonete'], caixaAlta: true },
  { id: 'josefin', nome: 'Josefin Sans', grupo: 'Modernas e condensadas', familia: "'Josefin Sans', sans-serif", google: 'Josefin+Sans:wght@600', segmentos: ['vitrine', 'beleza'], peso: 600 },
  { id: 'montserrat', nome: 'Montserrat', grupo: 'Modernas e condensadas', familia: "'Montserrat', sans-serif", google: 'Montserrat:wght@600', segmentos: ['vitrine', 'barbearia', 'lanchonete'], peso: 600, escala: 0.9 },
  { id: 'syne', nome: 'Syne', grupo: 'Modernas e condensadas', familia: "'Syne', sans-serif", google: 'Syne:wght@700', segmentos: ['vitrine'], peso: 700, escala: 0.9 },
];

export const FONTES_TEXTO: FonteTexto[] = [
  { id: 'lato', nome: 'Lato', familia: "'Lato', sans-serif", google: 'Lato:wght@400;700' },
  { id: 'montserrat-texto', nome: 'Montserrat', familia: "'Montserrat', sans-serif", google: 'Montserrat:wght@400;600' },
  { id: 'nunito', nome: 'Nunito Sans', familia: "'Nunito Sans', sans-serif", google: 'Nunito+Sans:wght@400;700' },
  { id: 'poppins', nome: 'Poppins', familia: "'Poppins', sans-serif", google: 'Poppins:wght@400;600' },
  { id: 'raleway', nome: 'Raleway', familia: "'Raleway', sans-serif", google: 'Raleway:wght@400;600' },
  { id: 'archivo-texto', nome: 'Archivo', familia: "'Archivo', sans-serif", google: 'Archivo:wght@400;600' },
  { id: 'lora', nome: 'Lora', familia: "'Lora', serif", google: 'Lora:wght@400;600' },
  { id: 'cormorant-texto', nome: 'Cormorant', familia: "'Cormorant Garamond', serif", google: 'Cormorant+Garamond:wght@500;700' },
  { id: 'roboto-condensed', nome: 'Roboto Condensed', familia: "'Roboto Condensed', sans-serif", google: 'Roboto+Condensed:wght@400;600' },
];

export const GRUPOS = ['Manuscritas', 'Elegantes', 'Vintage e placa', 'Divertidas', 'Modernas e condensadas'] as const;

/** Tema da plataforma -> segmento usado para sugerir fontes. */
export function segmentoDoTema(tema: string): Segmento {
  return ({ moda: 'vitrine', comida: 'lanchonete', barbearia: 'barbearia', beleza: 'beleza' } as Record<string, Segmento>)[tema] ?? 'vitrine';
}

export const acharFonteTitulo = (id?: string | null) => FONTES_TITULO.find((f) => f.id === id);
export const acharFonteTexto = (id?: string | null) => FONTES_TEXTO.find((f) => f.id === id);

/** Sugeridas para o segmento primeiro; dentro de cada parte, a ordem da lista. */
export function fontesParaSegmento(seg: Segmento): { sugeridas: FonteTitulo[]; outras: FonteTitulo[] } {
  return {
    sugeridas: FONTES_TITULO.filter((f) => f.segmentos.includes(seg)),
    outras: FONTES_TITULO.filter((f) => !f.segmentos.includes(seg)),
  };
}

/** URL do Google Fonts para várias fontes, sem repetir família. */
export function urlFontes(fontes: { google: string }[]): string {
  const unicas = [...new Set(fontes.map((f) => f.google))];
  return `https://fonts.googleapis.com/css2?${unicas.map((g) => `family=${g}`).join('&')}&display=swap`;
}

/** Garante que as fontes estão carregadas na página (um <link> por conjunto, sem repetir). */
export function carregarFontes(fontes: { google: string }[]): void {
  if (typeof document === 'undefined' || fontes.length === 0) return;
  const url = urlFontes(fontes);
  if ([...document.querySelectorAll<HTMLLinkElement>('link[data-fontes]')].some((l) => l.dataset.fontes === url)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.dataset.fontes = url;
  document.head.appendChild(link);
}

/** Estilo inline para mostrar uma amostra na fonte (seletor do painel). */
export function estiloDaFonte(f: FonteTitulo | FonteTexto | undefined): Record<string, string | number> {
  if (!f) return {};
  const t = f as FonteTitulo;
  return {
    fontFamily: f.familia,
    fontWeight: t.peso ?? 400,
    fontStyle: t.italico ? 'italic' : 'normal',
    textTransform: t.caixaAlta ? 'uppercase' : 'none',
    fontStretch: t.largura ?? '100%',
  };
}

/** Variáveis CSS que fazem os títulos da página usarem a fonte escolhida. */
export function variaveisDaFonteTitulo(f: FonteTitulo | undefined): Record<string, string> {
  if (!f) return {};
  return {
    '--fonte-titulo': f.familia,
    '--titulo-peso': String(f.peso ?? 400),
    '--titulo-estilo': f.italico ? 'italic' : 'normal',
    '--titulo-caixa': f.caixaAlta ? 'uppercase' : 'none',
    '--titulo-largura': f.largura ?? '100%',
    '--titulo-altura': f.grupo === 'Manuscritas' ? '1.15' : '1.02',
    '--escala': String(f.escala ?? 1),
  };
}
