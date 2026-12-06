// Dias do calendário no fuso do negócio (não no fuso do celular do cliente).

export interface Dia {
  iso: string;      // "2026-12-08"
  semana: number;   // 0 = domingo
  numero: number;   // 8
  rotulo: string;   // "Hoje", "Amanhã" ou "Ter"
}

const CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Data de hoje (AAAA-MM-DD) no fuso informado */
export function hojeNoFuso(fuso: string, agora = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
  return p; // en-CA formata como AAAA-MM-DD
}

/** Os próximos `quantos` dias a partir de hoje, no fuso do negócio */
export function proximosDias(fuso: string, quantos: number, agora = new Date()): Dia[] {
  const [a, m, d] = hojeNoFuso(fuso, agora).split('-').map(Number);
  return Array.from({ length: quantos }, (_, i) => {
    const data = new Date(Date.UTC(a, m - 1, d + i));
    const semana = data.getUTCDay();
    return {
      iso: data.toISOString().slice(0, 10),
      semana,
      numero: data.getUTCDate(),
      rotulo: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : CURTO[semana],
    };
  });
}

/** '["2026-12-08 12:00:00+00","2026-12-08 12:40:00+00")' -> [Date, Date] */
export function lerPeriodo(periodo: string): [Date, Date] {
  const partes = periodo.replace(/[[\]()"]/g, '').split(',');
  const paraIso = (t: string) => t.trim().replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
  return [new Date(paraIso(partes[0])), new Date(paraIso(partes[1]))];
}


/** Dias de `antes` dias atrás até `depois` dias à frente, com "Ontem", "Hoje" e "Amanhã" */
export function diasAoRedor(fuso: string, antes: number, depois: number, agora = new Date()): Dia[] {
  const [a, m, d] = hojeNoFuso(fuso, agora).split('-').map(Number);
  return Array.from({ length: antes + depois + 1 }, (_, k) => {
    const i = k - antes;
    const data = new Date(Date.UTC(a, m - 1, d + i));
    const semana = data.getUTCDay();
    return {
      iso: data.toISOString().slice(0, 10),
      semana,
      numero: data.getUTCDate(),
      rotulo: i === -1 ? 'Ontem' : i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : CURTO[semana],
    };
  });
}
