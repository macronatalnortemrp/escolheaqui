import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Sem as variáveis, o site abre (a vitrine /demo funciona), mas qualquer acesso ao banco avisa o que falta.
export const supabase: SupabaseClient = url && chave
  ? createClient(url, chave)
  : (new Proxy({}, {
      get() {
        throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env.local (veja .env.example)');
      },
    }) as SupabaseClient);

/** Mensagens amigáveis para os erros que as funções do banco devolvem */
export const ERROS: Record<string, string> = {
  HORARIO_INDISPONIVEL: 'Esse horário acabou de ser ocupado. Escolha outro.',
  SEM_ESTOQUE: 'Uma das peças acabou nesse tamanho ou cor. Volte à sacola e escolha outra.',
  OPCAO_OBRIGATORIA: 'Falta escolher uma opção obrigatória. Volte ao produto e complete.',
  OPCAO_INVALIDA: 'Uma opção escolhida não existe mais. Tire o item da sacola e escolha de novo.',
  VARIACAO_INVALIDA: 'Uma cor ou tamanho não está mais disponível. Tire o item da sacola e escolha de novo.',
  ITEM_INDISPONIVEL: 'Um item da sacola saiu do cardápio. Tire-o da sacola e tente de novo.',
  QUANTIDADE_INVALIDA: 'A quantidade de cada item vai de 1 a 99.',
  PEDIDO_VAZIO: 'Sua sacola está vazia. Escolha pelo menos um item.',
  PAGAMENTO_INVALIDO: 'Escolha uma forma de pagamento.',
  ENTREGA_INDISPONIVEL: 'Este negócio não está fazendo entregas agora. Escolha retirar no local.',
  RETIRADA_INDISPONIVEL: 'Este negócio só faz entregas. Escolha entrega e digite o endereço.',
  NOME_OBRIGATORIO: 'Digite seu nome.',
  TELEFONE_INVALIDO: 'Digite seu WhatsApp com DDD.',
  ENDERECO_OBRIGATORIO: 'Digite o endereço.',
  PREMIO_OUTRO_TELEFONE: 'Este prêmio é de outro WhatsApp. Digite o mesmo número do seu cartão ou guarde o prêmio para depois.',
  PREMIO_INDISPONIVEL: 'Este prêmio já foi usado ou venceu. Confira o total novo e confirme de novo.',
  QR_INVALIDO: 'Este QR code não vale mais. Chame um atendente para fazer o pedido.',
  MUITOS_PEDIDOS: 'Chegaram pedidos demais de uma vez. Chame um atendente para fazer o seu.',
  NEGOCIO_INDISPONIVEL: 'Esta página está fora do ar no momento.',
};

export function mensagemDeErro(erro: { message?: string } | null): string {
  const codigo = Object.keys(ERROS).find((c) => erro?.message?.includes(c));
  return codigo ? ERROS[codigo] : 'Não foi possível concluir. Tente de novo em instantes.';
}
