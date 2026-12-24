// Opções da seção "Personalize tudo do seu jeito". Usa as mesmas cores e fontes do painel (src/lib).
import type { Paleta } from '../lib/cores.ts';
import { variaveisDaPaleta } from '../lib/cores.ts';
import { acharFonteTitulo, variaveisDaFonteTitulo, type FonteTitulo } from '../lib/fontes.ts';

export const PALETAS: { nome: string; cores: Paleta }[] = [
  { nome: 'Azul e laranja', cores: { fundo: '#FFFFFF', cartao: '#E4EDFF', texto: '#10214F', destaque: '#E4571B', detalhe: '#7E9BE0' } },
  { nome: 'Verde e creme', cores: { fundo: '#FBF7EA', cartao: '#DDE9CF', texto: '#1D3A24', destaque: '#2E6B3E', detalhe: '#8FAE7C' } },
  { nome: 'Roxo e açaí', cores: { fundo: '#F6F0FB', cartao: '#E3D1F2', texto: '#33124A', destaque: '#6B2490', detalhe: '#B07FD0' } },
  { nome: 'Preto e dourado', cores: { fundo: '#141311', cartao: '#26231D', texto: '#F6EFDD', destaque: '#D9A93F', detalhe: '#8C7238' } },
  { nome: 'Rosa e vinho', cores: { fundo: '#FFF5F7', cartao: '#FBD5DE', texto: '#4F1026', destaque: '#A81E4A', detalhe: '#E08BA3' } },
];

export const LETRAS = ['lilita', 'big-shoulders', 'gloock', 'pacifico', 'montserrat', 'rye']
  .map(acharFonteTitulo).filter((f): f is FonteTitulo => Boolean(f));

export type Posicao = 'topo' | 'meio' | 'base';
export const POSICOES: { id: Posicao; nome: string }[] = [
  { id: 'topo', nome: 'Em cima' }, { id: 'meio', nome: 'No centro' }, { id: 'base', nome: 'Embaixo' },
];

export interface Escolhas { nome: string | null; frase: string | null; paleta: number | null; letra: number | null; posicao: Posicao }

export function variaveisDasEscolhas(e: Escolhas): Record<string, string> {
  return {
    ...(e.paleta === null ? {} : variaveisDaPaleta(PALETAS[e.paleta].cores)),
    ...(e.letra === null ? {} : variaveisDaFonteTitulo(LETRAS[e.letra])),
  };
}
