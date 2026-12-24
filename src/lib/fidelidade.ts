// Programa de fidelidade: textos e contas que a página do cliente e o painel do dono compartilham.
// O desconto que vale é o do banco (migração 0013); aqui ele é calculado só para mostrar antes de confirmar.
import { brl, soDigitos } from './formatar.ts';

export type TipoPremio = 'gratis' | 'percentual' | 'valor';

/** A regra do negócio, como está na tabela `fidelidades`. */
export interface Programa {
  ativo: boolean;
  meta: number;
  servicos: string[];          // vazio = todos contam
  minimo_centavos: number;
  premio_tipo: TipoPremio;
  premio_item_id: string | null;
  premio_nome: string | null;
  premio_centavos: number | null;
  premio_percentual: number | null;
  premio_max_centavos: number | null;
  validade_dias: number;
}
export const CAMPOS_PROGRAMA = 'ativo, meta, servicos, minimo_centavos, premio_tipo, premio_item_id, premio_nome, premio_centavos, premio_percentual, premio_max_centavos, validade_dias';

/** Prêmio que o cliente já ganhou e ainda pode usar. */
export interface Premio {
  id: string;
  tipo: TipoPremio;
  nome: string | null;
  centavos: number | null;
  percentual: number | null;
  max_centavos: number | null;
  vence_em: string;
}

/** O que o link do cartão devolve (sem o telefone inteiro). */
export interface Cartao {
  nome: string;
  tel_final: string;
  feitos: number;
  premios: Premio[];
  historico: { descricao: string; quando: string }[];
}

/** Cartão visto pelo dono. */
export interface ClienteFiel {
  id: string;
  nome: string;
  tel: string;
  token: string;
  feitos: number;
  premios: Premio[];
}

/** Como se chama cada carimbo: visita (agenda), pedido (lanchonete) ou compra (loja). */
export interface Unidade { um: string; varios: string; feminino: boolean }
export function unidadeDo(n: { modulos: string[]; tema: string }): Unidade {
  if (n.modulos.includes('agendamento')) return { um: 'visita', varios: 'visitas', feminino: true };
  return n.tema === 'comida' ? { um: 'pedido', varios: 'pedidos', feminino: false } : { um: 'compra', varios: 'compras', feminino: true };
}

/** "Falta 1 visita", "Faltam 3 pedidos" */
export function textoFalta(feitos: number, meta: number, u: Unidade): string {
  const falta = Math.max(1, meta - feitos);
  return falta === 1 ? `Falta 1 ${u.um}` : `Faltam ${falta} ${u.varios}`;
}

type DadosPremio = Pick<Premio, 'tipo' | 'nome' | 'centavos' | 'percentual' | 'max_centavos'>;
export const premioDoPrograma = (p: Programa): DadosPremio => ({
  tipo: p.premio_tipo, nome: p.premio_nome, centavos: p.premio_centavos, percentual: p.premio_percentual, max_centavos: p.premio_max_centavos,
});

/** "Corte grátis", "15% de desconto", "R$ 20,00 de desconto" */
export function tituloPremio(p: DadosPremio): string {
  if (p.tipo === 'gratis') return `${p.nome ?? 'Item'} grátis`;
  return p.tipo === 'percentual' ? `${p.percentual}% de desconto` : `${brl(p.centavos ?? 0)} de desconto`;
}

/** O limite do prêmio, quando há: "até R$ 40,00" */
export function limitePremio(p: DadosPremio): string {
  const c = p.tipo === 'gratis' ? p.centavos : p.tipo === 'percentual' ? p.max_centavos : null;
  return c ? `até ${brl(c)}` : '';
}

/** "A cada 10 visitas, você ganha: Corte grátis" */
export const frasePrograma = (p: Programa, u: Unidade): string =>
  `A cada ${p.meta} ${u.varios}, você ganha: ${tituloPremio(premioDoPrograma(p))}`;

/** Quanto o prêmio tira de `base` (serviços ou produtos, sem taxa). Mesma conta de privado.desconto_do_premio. */
export function descontoDoPremio(p: DadosPremio, base: number): number {
  const v = p.tipo === 'percentual'
    ? Math.min(Math.round((base * (p.percentual ?? 0)) / 100), p.max_centavos ?? base)
    : p.centavos ?? 0;
  return Math.max(0, Math.min(base, v));
}

/** O mesmo número escrito de jeitos diferentes vira um só (DDD + número, sem 55 e com o 9). Igual a privado.tel_normal. */
export function telNormal(texto: string): string | null {
  let d = soDigitos(texto).replace(/^0+/, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length === 10 && /[6-9]/.test(d[2])) d = `${d.slice(0, 2)}9${d.slice(2)}`;
  return d.length === 10 || d.length === 11 ? d : null;
}

/** O token vai depois do #: não chega a servidores nem a registros de acesso. */
export const linkDoCartao = (origem: string, slug: string, token: string) => `${origem}/${slug}#cartao=${token}`;
export const tokenDoEndereco = (hash: string): string | null => /^#cartao=([a-z0-9]{8,64})$/i.exec(hash)?.[1] ?? null;

/** O trecho que entra no fim da mensagem de WhatsApp para o cliente. */
export function textoDoCartao(c: Pick<ClienteFiel, 'feitos' | 'premios' | 'token'>, p: Programa, u: Unidade, link: string): string {
  const premio = c.premios[0];
  return [
    premio ? `Você ganhou: ${tituloPremio(premio)}!` : `${textoFalta(c.feitos, p.meta, u)} para você ganhar: ${tituloPremio(premioDoPrograma(p))}.`,
    `Seu cartão fidelidade: ${link}`,
  ].join('\n');
}
