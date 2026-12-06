// Formatação de dinheiro, telefone e datas para o português do Brasil.

/** 12345 centavos -> "R$ 123,45" */
export function brl(centavos: number): string {
  const valor = (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `R$ ${valor}`;
}

/** Só os dígitos: "(84) 99999-0000" -> "84999990000" */
export function soDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}

/** Número para o wa.me, sempre com 55 na frente: "(84) 99999-0000" -> "5584999990000" */
export function whatsappInternacional(texto: string): string {
  const d = soDigitos(texto).replace(/^0+/, '');
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`;
}

/** "84999990000" -> "(84) 99999-0000" */
export function telefoneBonito(texto: string): string {
  const d = soDigitos(texto).replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return texto;
}

/** Data por extenso curta no fuso do negócio: "sábado, 28/11" */
export function dataCurta(data: Date, fuso: string): string {
  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: fuso }).format(data);
  const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: fuso }).format(data);
  return `${semana.replace('-feira', '')}, ${dia}`;
}

/** Hora no fuso do negócio: "14:30" */
export function hora(data: Date, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: fuso }).format(data);
}

/** 42 -> "0042" */
export function numeroPedido(n: number): string {
  return String(n).padStart(4, '0');
}

/** "Studio Íris & Cia" -> "studio-iris-cia": o endereço do negócio */
export function paraSlug(texto: string): string {
  return texto
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40).replace(/-+$/g, '');
}

