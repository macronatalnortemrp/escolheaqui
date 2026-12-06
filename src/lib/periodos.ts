// Períodos da aba Faturamento: hoje, últimos 7 dias, este mês, este ano ou um período escolhido.
import { hojeNoFuso } from './datas.ts';

export type TipoPeriodo = 'hoje' | 'semana' | 'mes' | 'ano' | 'periodo';
export type Agrupar = 'hora' | 'dia' | 'semana' | 'mes';

export interface Periodo { inicio: string; fim: string; agrupar: Agrupar }

export const NOMES_PERIODO: Record<TipoPeriodo, string> = {
  hoje: 'Hoje', semana: '7 dias', mes: 'Este mês', ano: 'Este ano', periodo: 'Escolher',
};

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-12-06" + n dias */
export function somarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

export function diasEntre(inicio: string, fim: string): number {
  return Math.round((Date.parse(fim) - Date.parse(inicio)) / 86400000) + 1;
}

/** Agrupamento que deixa o gráfico legível para o tamanho do período */
export function agruparPara(inicio: string, fim: string): Agrupar {
  const dias = diasEntre(inicio, fim);
  if (dias <= 1) return 'hora';
  if (dias <= 45) return 'dia';
  if (dias <= 120) return 'semana';
  return 'mes';
}

export function calcularPeriodo(tipo: TipoPeriodo, fuso: string, escolhido?: { inicio: string; fim: string }, agora = new Date()): Periodo {
  const hoje = hojeNoFuso(fuso, agora);
  const [a, m] = hoje.split('-').map(Number);
  switch (tipo) {
    case 'hoje': return { inicio: hoje, fim: hoje, agrupar: 'hora' };
    case 'semana': return { inicio: somarDias(hoje, -6), fim: hoje, agrupar: 'dia' };
    case 'mes': {
      const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); // último dia do mês
      return { inicio: `${a}-${String(m).padStart(2, '0')}-01`, fim, agrupar: 'dia' };
    }
    case 'ano': return { inicio: `${a}-01-01`, fim: `${a}-12-31`, agrupar: 'mes' };
    default: {
      let { inicio, fim } = escolhido ?? { inicio: somarDias(hoje, -29), fim: hoje };
      if (fim < inicio) [inicio, fim] = [fim, inicio];
      if (diasEntre(inicio, fim) > 400) inicio = somarDias(fim, -399);
      return { inicio, fim, agrupar: agruparPara(inicio, fim) };
    }
  }
}

/** Rótulo de cada ponto do gráfico */
export function rotuloDoPonto(agrupar: Agrupar, inicio: string, i: number): string {
  if (agrupar === 'hora') return `${i}h`;
  if (agrupar === 'mes') {
    const [, m] = inicio.split('-').map(Number);
    return MES[(m - 1 + i) % 12];
  }
  const [, mm, dd] = inicio.split('-');
  return `${Number(dd)}/${Number(mm)}`;
}

/** Variação percentual em relação ao período anterior; null quando não há base para comparar */
export function variacao(atual: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

export const NOME_DIA_ISO = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
