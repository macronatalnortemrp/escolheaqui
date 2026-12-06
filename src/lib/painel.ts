// Regras que as telas de edição (painel do dono e plataforma) compartilham.
import { whatsappInternacional } from './formatar.ts';

/** Traduz o erro do banco numa frase que o dono entende e sabe corrigir. */
export function erroAmigavel(msg: string): string {
  if (/CAMPO_SO_ADMIN/.test(msg)) return 'Link, situação e vencimento só mudam pelo administrador da plataforma.';
  if (/slug_key|duplicate key.*slug/i.test(msg)) return 'Esse link já está em uso. Escolha outro.';
  if (/slug/i.test(msg)) return 'Link inválido ou reservado. Use só letras, números e hífen (mínimo 3).';
  if (/whatsapp/i.test(msg)) return 'WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.';
  if (/nome/i.test(msg)) return 'O nome precisa ter entre 2 e 60 letras.';
  if (/inicio|fim|intervalo/i.test(msg)) return 'Confira os horários: o fim precisa ser depois do início, e o intervalo dentro do expediente.';
  return 'Não foi possível salvar. Tente de novo.';
}

/** "84 99999-0000" -> "5584999990000", ou null se não parecer um celular/fixo brasileiro com DDD. */
export function whatsappParaSalvar(texto: string): string | null {
  const n = whatsappInternacional(texto);
  return /^55\d{10,11}$/.test(n) ? n : null;
}

/** Preço digitado -> centavos. Aceita "89", "89,9", "89,90", "1.234,50" e "89.90". Vazio ou inválido -> null. */
export function paraCentavos(texto: string): number | null {
  let t = texto.replace(/[R$\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** 8990 -> "89,90" para preencher o campo de preço. */
export function centavosParaCampo(centavos: number): string {
  return (centavos / 100).toFixed(2).replace('.', ',');
}

export interface DiaExpediente {
  trabalha: boolean;
  inicio: string;
  fim: string;
  intervalo: boolean;
  intervaloInicio: string;
  intervaloFim: string;
}

/** Confere um dia de trabalho antes de salvar. Devolve a frase do problema ou null. */
export function problemaNoDia(d: DiaExpediente): string | null {
  if (!d.trabalha) return null;
  if (!d.inicio || !d.fim) return 'preencha início e fim';
  if (d.inicio >= d.fim) return 'o fim precisa ser depois do início';
  if (d.intervalo) {
    if (!d.intervaloInicio || !d.intervaloFim) return 'preencha o intervalo';
    if (d.intervaloInicio >= d.intervaloFim) return 'o intervalo termina antes de começar';
    if (d.intervaloInicio < d.inicio || d.intervaloFim > d.fim) return 'o intervalo precisa ficar dentro do expediente';
  }
  return null;
}
