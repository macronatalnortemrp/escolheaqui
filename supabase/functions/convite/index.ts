// Função "convite": o dono abre o link do convite, cria a conta e já fica ligado ao negócio.
// Roda no servidor do Supabase com a chave de serviço (nunca vai para o navegador).
//
// POST { acao: 'info', token }                          -> { ok, negocio }
// POST { acao: 'criar', token, nome, email, senha }     -> { ok, negocio_id } ou { ok: false, erro }
//
// Erros possíveis: CONVITE_INVALIDO, DADOS_INVALIDOS, SENHA_CURTA, EMAIL_JA_CADASTRADO, ERRO_INTERNO
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function resposta(corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), { headers: { ...CORS, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resposta({ ok: false, erro: 'METODO' });

  let dados: { acao?: string; token?: string; nome?: string; email?: string; senha?: string };
  try {
    dados = await req.json();
  } catch {
    return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = String(dados.token ?? '').trim();
  if (!/^[a-f0-9]{32,80}$/.test(token)) return resposta({ ok: false, erro: 'CONVITE_INVALIDO' });

  const { data: convite } = await admin
    .from('convites')
    .select('id, negocio_id, usado_em, expira_em, negocios(nome, slug)')
    .eq('token', token)
    .maybeSingle();

  const valido = convite && !convite.usado_em && new Date(convite.expira_em) > new Date();
  if (!valido) return resposta({ ok: false, erro: 'CONVITE_INVALIDO' });

  const negocio = convite.negocios as unknown as { nome: string; slug: string };
  if (dados.acao === 'info') return resposta({ ok: true, negocio });

  if (dados.acao !== 'criar') return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });

  const email = String(dados.email ?? '').trim().toLowerCase();
  const senha = String(dados.senha ?? '');
  const nome = String(dados.nome ?? '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || nome.length < 2) return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });
  if (senha.length < 8) return resposta({ ok: false, erro: 'SENHA_CURTA' });

  // Conta já confirmada: o dono não precisa clicar em e-mail de confirmação
  const { data: criado, error } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome },
  });
  if (error || !criado?.user) {
    const jaExiste = /already|registered|exists/i.test(error?.message ?? '');
    return resposta({ ok: false, erro: jaExiste ? 'EMAIL_JA_CADASTRADO' : 'ERRO_INTERNO' });
  }

  const { error: erroMembro } = await admin
    .from('membros')
    .insert({ negocio_id: convite.negocio_id, usuario_id: criado.user.id, papel: 'dono' });
  if (erroMembro) return resposta({ ok: false, erro: 'ERRO_INTERNO' });

  await admin.from('convites').update({ usado_em: new Date().toISOString() }).eq('id', convite.id);
  return resposta({ ok: true, negocio_id: convite.negocio_id });
});
