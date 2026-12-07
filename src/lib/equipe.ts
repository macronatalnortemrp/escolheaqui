// Quem faz o quê e quando não atende: serviços de cada profissional, folgas e feriados.
import { lerPeriodo } from './datas.ts';

export interface Ligacao { profissional_id: string; item_id: string }

/** Profissionais que fazem todos os serviços escolhidos. Quem não tem nenhuma ligação faz todos. */
export function profissionaisQueFazem<P extends { id: string }>(profs: P[], ligacoes: Ligacao[], servicos: string[]): P[] {
  return profs.filter((p) => {
    const dele = ligacoes.filter((l) => l.profissional_id === p.id).map((l) => l.item_id);
    return dele.length === 0 || servicos.every((s) => dele.includes(s));
  });
}

/** Ligações a gravar para um profissional: marcar todos os serviços = nenhuma linha (faz todos, inclusive os novos). */
export function ligacoesParaSalvar(marcados: string[], todos: string[]): string[] {
  const validos = marcados.filter((m) => todos.includes(m));
  return validos.length === todos.length ? [] : validos;
}

const DATA = (d: Date, fuso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, ...o }).format(d);

/** "Sex, 25/12", "24/12 a 26/12" ou "Seg, 8/12, das 14h às 18h" no fuso do negócio */
export function descreverBloqueio(periodo: string, fuso: string): string {
  const [ini, fim] = lerPeriodo(periodo);
  const hora = (d: Date) => {
    const t = DATA(d, fuso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return t.endsWith(':00') ? `${Number(t.slice(0, 2))}h` : t.replace(':', 'h');
  };
  const dia = (d: Date) => DATA(d, fuso, { day: '2-digit', month: '2-digit' }).split('/').map(Number).join('/');
  const semana = (d: Date) => DATA(d, fuso, { weekday: 'short' }).replace('.', '');
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const meiaNoite = (d: Date) => hora(d) === '0h';
  if (meiaNoite(ini) && meiaNoite(fim)) {
    const ultimo = new Date(fim.getTime() - 1);
    return dia(ini) === dia(ultimo) ? `${cap(semana(ini))}, ${dia(ini)}` : `${dia(ini)} a ${dia(ultimo)}`;
  }
  return `${cap(semana(ini))}, ${dia(ini)}, das ${hora(ini)} às ${hora(fim)}`;
}
