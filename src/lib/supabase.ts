import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !chave) {
  throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local (veja .env.example)');
}

export const supabase = createClient(url, chave);

/** Mensagens amigáveis para os erros que as funções do banco devolvem */
export const ERROS: Record<string, string> = {
  HORARIO_INDISPONIVEL: 'Esse horário acabou de ser ocupado. Escolha outro, por favor.',
  SEM_ESTOQUE: 'Essa peça acabou nesse tamanho. Escolha outro, por favor.',
  OPCAO_OBRIGATORIA: 'Falta escolher uma opção obrigatória.',
  NOME_OBRIGATORIO: 'Digite seu nome.',
  TELEFONE_INVALIDO: 'Digite seu WhatsApp com DDD.',
  ENDERECO_OBRIGATORIO: 'Digite o endereço.',
  NEGOCIO_INDISPONIVEL: 'Esta página está fora do ar no momento.',
};

export function mensagemDeErro(erro: { message?: string } | null): string {
  const codigo = Object.keys(ERROS).find((c) => erro?.message?.includes(c));
  return codigo ? ERROS[codigo] : 'Não foi possível concluir. Tente de novo em instantes.';
}
