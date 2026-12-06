// Cores da identidade de cada cliente: contraste, cor de texto automática sobre botões
// e as variáveis CSS que repintam a página inteira.

export type Papel = 'fundo' | 'cartao' | 'texto' | 'destaque' | 'detalhe';

export const PAPEIS: { papel: Papel; nome: string; ajuda: string }[] = [
  { papel: 'fundo', nome: 'Fundo da página', ajuda: 'A cor que fica atrás de tudo' },
  { papel: 'cartao', nome: 'Cartões', ajuda: 'Caixas dos serviços e produtos' },
  { papel: 'texto', nome: 'Texto', ajuda: 'Nomes, descrições e títulos' },
  { papel: 'destaque', nome: 'Botões e destaques', ajuda: 'Botão principal e item escolhido' },
  { papel: 'detalhe', nome: 'Detalhes', ajuda: 'Linhas, bordas e títulos das seções' },
];

export type Paleta = Record<Papel, string>;

/** "#a1b2c3", "a1b2c3" ou "#abc" -> "#A1B2C3"; inválido -> null */
export function normalizarHex(texto: string): string | null {
  let t = texto.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{3}$/.test(t)) t = t.split('').map((c) => c + c).join('');
  return /^[0-9A-F]{6}$/.test(t) ? `#${t}` : null;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

export function paraHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre duas cores (1 a 21). Texto normal pede 4,5; texto grande, 3. */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Branco ou quase-preto, o que ler melhor sobre a cor. */
export function textoSobre(fundo: string): string {
  return contraste(fundo, '#FFFFFF') >= contraste(fundo, '#1A1A1A') ? '#FFFFFF' : '#1A1A1A';
}

/** Mistura a cor a com b (t = quanto de b, 0 a 1). */
export function misturar(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return paraHex(...(x.map((v, i) => v + (y[i] - v) * t) as [number, number, number]));
}

export function comAlfa(hex: string, alfa: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}

/** Problemas de leitura para avisar antes de salvar. */
export function avisosDeContraste(p: Paleta): string[] {
  const avisos: string[] = [];
  if (contraste(p.texto, p.fundo) < 4.5) avisos.push('O texto fica difícil de ler sobre o fundo da página.');
  if (contraste(p.texto, p.cartao) < 4.5) avisos.push('O texto fica difícil de ler dentro dos cartões.');
  if (contraste(p.destaque, p.cartao) < 1.5 && contraste(p.destaque, p.fundo) < 1.5) avisos.push('Os botões quase somem: escolha um destaque mais forte.');
  return avisos;
}

/**
 * Variáveis CSS do tema a partir das 5 cores. Só as cores que o dono escolheu entram;
 * as outras continuam vindo do tema do segmento (por isso recebe a paleta completa já misturada).
 */
export function variaveisDaPaleta(p: Paleta): Record<string, string> {
  const sobreDestaque = textoSobre(p.destaque);
  // Título de seção na cor de detalhe só se der para ler (texto grande pede contraste 3)
  const tituloSecao = contraste(p.detalhe, p.fundo) >= 3 ? p.detalhe : p.texto;
  return {
    '--fundo': p.fundo,
    '--superficie': p.cartao,
    '--tinta': p.texto,
    '--suave': misturar(p.texto, p.fundo, 0.32),
    '--linha': misturar(p.detalhe, p.cartao, 0.55),
    '--acento': p.destaque,
    '--acento-texto': sobreDestaque,
    '--selecao': p.destaque,
    '--selecao-texto': sobreDestaque,
    '--realce': misturar(p.detalhe, p.cartao, 0.78),
    '--realce-texto': p.texto,
    '--capa': p.cartao,
    '--capa-texto': p.texto,
    '--papel': p.cartao,
    '--papel-tinta': p.texto,
    '--papel-linha': p.detalhe,
    '--detalhe': p.detalhe,
    '--titulo-secao': tituloSecao,
  };
}

/**
 * Sugere as 5 cores a partir dos pixels da logo (RGBA, como vem do canvas).
 * Separa claros, médios e escuros; o médio mais colorido vira o detalhe.
 */
export function paletaDaImagem(px: Uint8ClampedArray | number[]): Paleta {
  type Soma = { r: number; g: number; b: number; n: number };
  const nova = (): Soma => ({ r: 0, g: 0, b: 0, n: 0 });
  const claros = nova(), escuros = nova();
  const medios = new Map<string, Soma & { sat: number }>();
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 128) continue; // transparente
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const luz = (max + min) / 2;
    // Claro: fundo. Escuro: texto. O meio (sem os tons quase-brancos) disputa o detalhe.
    const alvo = luz > 200 ? claros : luz < 70 ? escuros : null;
    if (!alvo && luz > 185) continue;
    if (alvo) { alvo.r += r; alvo.g += g; alvo.b += b; alvo.n++; continue; }
    const chave = `${r >> 5},${g >> 5},${b >> 5}`;
    const m = medios.get(chave) ?? { ...nova(), sat: 0 };
    m.r += r; m.g += g; m.b += b; m.n++; m.sat += max - min;
    medios.set(chave, m);
  }
  const media = (s: Soma, padrao: string) => (s.n ? paraHex(s.r / s.n, s.g / s.n, s.b / s.n) : padrao);
  // Detalhe: o grupo médio que equilibra quantidade e cor (evita cinzas)
  let melhor: (Soma & { sat: number }) | null = null;
  for (const m of medios.values()) {
    const nota = (x: Soma & { sat: number }) => x.n * (x.sat / x.n) ** 2;
    if (!melhor || nota(m) > nota(melhor)) melhor = m;
  }
  const fundoBase = media(claros, '#FFFFFF');
  const texto = media(escuros, '#1A1A1A');
  const detalhe = melhor ? media(melhor, '#B08A4E') : misturar(texto, fundoBase, 0.5);
  const fundo = misturar(fundoBase, '#FFFFFF', 0.25);
  const cartao = misturar(fundoBase, '#FFFFFF', 0.8);
  // Destaque: o detalhe escurecido até ficar firme para botão
  let destaque = detalhe;
  for (let i = 0; i < 6 && contraste(destaque, cartao) < 4.5; i++) destaque = misturar(destaque, texto, 0.3);
  return { fundo, cartao, texto: contraste(texto, fundo) >= 4.5 ? texto : misturar(texto, '#000000', 0.5), destaque, detalhe };
}
