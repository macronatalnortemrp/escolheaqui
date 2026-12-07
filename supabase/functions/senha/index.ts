// Função "senha": o admin da plataforma gera um link para o dono de um negócio criar uma senha nova.
// Não manda e-mail: o admin envia o link pelo WhatsApp. Roda com a chave de serviço (nunca vai para o navegador).
//
// POST { negocio_id, voltar_para }  (com o login do admin no cabeçalho Authorization)
//   -> { ok: true, email, link }  ou  { ok: false, erro }
//
// Erros possíveis: SO_ADMIN, SEM_DONO, DADOS_INVALIDOS, ERRO_INTERNO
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

  let dados: { negocio_id?: string; voltar_para?: string };
  try {
    dados = await req.json();
  } catch {
    return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });
  }
  const negocioId = String(dados.negocio_id ?? '');
  if (!/^[0-9a-f-]{36}$/.test(negocioId)) return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quem chama precisa ser admin da plataforma
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: quem } = await admin.auth.getUser(jwt);
  if (!quem?.user) return resposta({ ok: false, erro: 'SO_ADMIN' });
  const { data: ehAdmin } = await admin.from('admins_plataforma').select('usuario_id').eq('usuario_id', quem.user.id).maybeSingle();
  if (!ehAdmin) return resposta({ ok: false, erro: 'SO_ADMIN' });

  const { data: membro } = await admin.from('membros').select('usuario_id')
    .eq('negocio_id', negocioId).eq('papel', 'dono').limit(1).maybeSingle();
  if (!membro) return resposta({ ok: false, erro: 'SEM_DONO' });
  const { data: dono } = await admin.auth.admin.getUserById(membro.usuario_id);
  const email = dono?.user?.email;
  if (!email) return resposta({ ok: false, erro: 'SEM_DONO' });

  // O link leva para /nova-senha do próprio site (o endereço precisa estar liberado em Authentication > URL Configuration)
  const voltar = String(dados.voltar_para ?? '');
  const redirectTo = /^https:\/\/[a-z0-9.-]+(:\d+)?\/nova-senha$/.test(voltar) || /^http:\/\/localhost(:\d+)?\/nova-senha$/.test(voltar)
    ? voltar : undefined;
  const { data: gerado, error } = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo } });
  if (error || !gerado?.properties?.action_link) return resposta({ ok: false, erro: 'ERRO_INTERNO' });

  return resposta({ ok: true, email, link: gerado.properties.action_link });
});
