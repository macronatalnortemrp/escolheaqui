// Situação do plano de um negócio: teste grátis, fim do teste e plano pago.
// A regra que tira a página do ar está no banco (privado.situacao_no_ar); aqui é a mesma conta, para mostrar na tela.
import { hojeNoFuso } from './datas.ts';

export type Status = 'teste' | 'ativo' | 'suspenso' | 'desativado';

export const DIAS_DE_TESTE = 45;
export const PRECO_MENSAL = 'R$ 39,90';
const DIAS_DE_AVISO = 10;
/** O prazo vira à meia-noite deste fuso, como no banco. */
const FUSO_DO_PRAZO = 'America/Fortaleza';

export const hojeDoPlano = () => hojeNoFuso(FUSO_DO_PRAZO);

export interface Situacao {
  /** pausada = fora do ar (teste acabou ou o admin suspendeu); vencido = plano pago com a data passada, mas no ar;
   *  cortesia = ativo sem vencimento, para quem usa de graça. */
  tipo: 'teste' | 'acabando' | 'pausada' | 'ativo' | 'cortesia' | 'vencido' | 'desativado';
  /** Dias que faltam até o vencimento. Nulo = sem data. */
  dias: number | null;
  /** Resumo curto para a etiqueta. */
  texto: string;
}

export function situacaoDoPlano(n: { status: Status; vence_em: string | null }, hoje = hojeDoPlano()): Situacao {
  const dias = n.vence_em ? Math.round((Date.parse(n.vence_em) - Date.parse(hoje)) / 86_400_000) : null;
  if (n.status === 'desativado') return { tipo: 'desativado', dias, texto: 'Desativado' };
  if (n.status === 'suspenso') return { tipo: 'pausada', dias, texto: 'Pausada' };
  if (n.status === 'ativo') {
    if (dias === null) return { tipo: 'cortesia', dias, texto: 'Cortesia' };
    return dias < 0 ? { tipo: 'vencido', dias, texto: 'Pagamento vencido' } : { tipo: 'ativo', dias, texto: 'Plano ativo' };
  }
  if (dias === null) return { tipo: 'teste', dias, texto: 'Teste grátis' };
  if (dias < 0) return { tipo: 'pausada', dias, texto: 'Pausada' };
  return { tipo: dias <= DIAS_DE_AVISO ? 'acabando' : 'teste', dias, texto: faltam(dias) };
}

const faltam = (dias: number) => (dias === 0 ? 'Acaba hoje' : dias === 1 ? 'Falta 1 dia' : `Faltam ${dias} dias`);

export const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

/** Pago por mais um mês: conta do vencimento atual ou de hoje, o que for depois. 31/01 vira 28/02. */
export function maisUmMes(vence: string | null, hoje = hojeDoPlano()): string {
  const [a, m, d] = (vence && vence > hoje ? vence : hoje).split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(d, ultimoDia))).toISOString().slice(0, 10);
}
