// O que o visitante montou na landing, guardado no aparelho até ele criar a conta em /cadastro.
import type { Paleta } from '../lib/cores.ts';
import type { LayoutCapa } from '../lib/capa.ts';
import { NEGOCIOS, type Tema } from './exemplos.ts';
import { LETRAS, PALETAS, POSICOES, type Escolhas, type Posicao } from './personalizar.ts';

export interface Montagem { tema: Tema; escolhas: Escolhas }

const CHAVE = 'ea:montagem';
export const ESCOLHAS_INICIAIS: Escolhas = { nome: null, frase: null, paleta: 0, letra: null, posicao: 'base' };

export function guardarMontagem(m: Montagem): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(m)); } catch { /* sem espaço ou bloqueado: o cadastro abre sem as escolhas */ }
}

export function lerMontagem(): Montagem | null {
  try { return conferirMontagem(JSON.parse(localStorage.getItem(CHAVE) ?? 'null')); } catch { return null; }
}

export function esquecerMontagem(): void {
  try { localStorage.removeItem(CHAVE); } catch { /* nada guardado */ }
}

/** Só aceita o que existe hoje: a lista de cores e letras pode ter mudado desde que foi guardado. */
export function conferirMontagem(v: unknown): Montagem | null {
  const m = v as Partial<Montagem> | null;
  if (!m || typeof m.tema !== 'string' || !Object.hasOwn(NEGOCIOS, m.tema)) return null;
  const e = (m.escolhas ?? {}) as Partial<Escolhas>;
  const texto = (t: unknown, max: number) => (typeof t === 'string' ? t.slice(0, max) : null);
  const indice = (i: unknown, lista: unknown[]) => (typeof i === 'number' && lista[i] ? i : null);
  return {
    tema: m.tema as Tema,
    escolhas: {
      nome: texto(e.nome, 60), frase: texto(e.frase, 60),
      paleta: indice(e.paleta, PALETAS), letra: indice(e.letra, LETRAS),
      posicao: POSICOES.some((p) => p.id === e.posicao) ? e.posicao as Posicao : 'base',
    },
  };
}

const LUGAR: Record<Posicao, LayoutCapa | null> = {
  topo: { info: { x: 0, y: 0 } }, meio: { info: { x: 50, y: 50 } }, base: null,
};

/** As escolhas da landing no formato da tabela identidades. */
export function identidadeDaMontagem(e: Escolhas) {
  const cores: Partial<Paleta> = e.paleta === null ? {} : PALETAS[e.paleta].cores;
  return {
    cor_fundo: cores.fundo ?? null, cor_cartao: cores.cartao ?? null, cor_texto: cores.texto ?? null,
    cor_destaque: cores.destaque ?? null, cor_detalhe: cores.detalhe ?? null,
    fonte_titulo: e.letra === null ? null : LETRAS[e.letra].id,
    frase: e.frase?.trim() || null,
    capa_layout: LUGAR[e.posicao],
  };
}
