// Função "cadastro": a pessoa cria a própria página pelo site, sem convite.
// Cria a conta já confirmada e o negócio em teste grátis. Roda com a chave de serviço (nunca vai para o navegador).
//
// POST { nome, slug, whatsapp, tema, email, senha, identidade, site }
//   -> { ok: true, negocio_id, slug }  ou  { ok: false, erro }
//
// "site" é uma isca: o campo fica escondido na tela, e só robô preenche.
// Erros possíveis: DADOS_INVALIDOS, SENHA_CURTA, LINK_EM_USO, WHATSAPP_JA_USADO, EMAIL_JA_CADASTRADO,
// MUITOS_CADASTROS, ERRO_INTERNO
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function resposta(corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), { headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Endereço de internet embaralhado: serve para contar cadastros, sem guardar o endereço. */
async function origemDe(req: Request, segredo: string): Promise<string> {
  const ip = req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(segredo + ip)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const CORES = ['cor_fundo', 'cor_cartao', 'cor_texto', 'cor_destaque', 'cor_detalhe'];

/** Só passa o que a tabela identidades aceita; o que vier torto fica de fora e vale o padrão do tema. */
function limparIdentidade(v: unknown): Record<string, unknown> {
  const de = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const saida: Record<string, unknown> = {};
  for (const c of CORES) if (typeof de[c] === 'string' && /^#[0-9A-F]{6}$/.test(de[c] as string)) saida[c] = de[c];
  if (typeof de.fonte_titulo === 'string' && /^[a-z0-9-]{2,40}$/.test(de.fonte_titulo)) saida.fonte_titulo = de.fonte_titulo;
  if (typeof de.frase === 'string') saida.frase = de.frase.trim().slice(0, 60);
  const info = (de.capa_layout as { info?: { x?: unknown; y?: unknown } } | null)?.info;
  if (typeof info?.x === 'number' && typeof info?.y === 'number') saida.capa_layout = { info: { x: info.x, y: info.y } };
  return saida;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resposta({ ok: false, erro: 'METODO' });

  let d: Record<string, unknown>;
  try {
    d = await req.json();
  } catch {
    return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });
  }
  if (!d || typeof d !== 'object' || d.site) return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });

  const nome = String(d.nome ?? '').trim();
  const slug = String(d.slug ?? '');
  const whatsapp = String(d.whatsapp ?? '');
  const tema = String(d.tema ?? '');
  const email = String(d.email ?? '').trim().toLowerCase();
  const senha = String(d.senha ?? '');
  if (nome.length < 2 || nome.length > 60 || !/^55\d{10,11}$/.test(whatsapp) || !['moda', 'comida', 'barbearia', 'beleza'].includes(tema)
    || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return resposta({ ok: false, erro: 'DADOS_INVALIDOS' });
  if (senha.length < 8) return resposta({ ok: false, erro: 'SENHA_CURTA' });

  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, chave, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: problema, error: erroConferir } = await admin.rpc('conferir_cadastro', {
    p_slug: slug, p_whatsapp: whatsapp, p_origem: await origemDe(req, chave),
  });
  if (erroConferir) return resposta({ ok: false, erro: 'ERRO_INTERNO' });
  if (problema) return resposta({ ok: false, erro: problema });

  const { data: criado, error } = await admin.auth.admin.createUser({
    email, password: senha, email_confirm: true, user_metadata: { nome },
  });
  if (error || !criado?.user) {
    const jaExiste = /already|registered|exists/i.test(error?.message ?? '');
    return resposta({ ok: false, erro: jaExiste ? 'EMAIL_JA_CADASTRADO' : 'ERRO_INTERNO' });
  }

  const { data: negocio, error: erroNegocio } = await admin.rpc('cadastrar_pelo_site', {
    p_usuario: criado.user.id,
    p_dados: { nome, slug, whatsapp, tema, identidade: limparIdentidade(d.identidade) },
  });
  if (erroNegocio) {
    // Sem negócio a conta não serve para nada: desfaz, para a pessoa poder tentar de novo com o mesmo e-mail
    await admin.auth.admin.deleteUser(criado.user.id);
    return resposta({ ok: false, erro: /slug/i.test(erroNegocio.message) ? 'LINK_EM_USO' : 'ERRO_INTERNO' });
  }
  return resposta({ ok: true, ...(negocio as Record<string, unknown>) });
});
