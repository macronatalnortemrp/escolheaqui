// /cadastro: a pessoa cria a própria página, sem convite. Traz o que ela montou na landing (guardado no aparelho),
// cria a conta pela Edge Function "cadastro" e já entra no painel.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';
import { sair, useSessao } from '../lib/sessao.ts';
import { paraSlug } from '../lib/formatar.ts';
import { whatsappParaSalvar } from '../lib/painel.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';
import { carregarFontes } from '../lib/fontes.ts';
import { DIAS_DE_TESTE } from '../lib/plano.ts';
import { NEGOCIOS, TEMAS, WHATSAPP_VENDAS, type Tema } from '../landing/exemplos.ts';
import { LETRAS, variaveisDasEscolhas } from '../landing/personalizar.ts';
import { ESCOLHAS_INICIAIS, esquecerMontagem, identidadeDaMontagem, lerMontagem } from '../landing/montagem.ts';

const ERROS: Record<string, string> = {
  DADOS_INVALIDOS: 'Confira o nome, o WhatsApp e o e-mail.',
  SENHA_CURTA: 'A senha precisa ter pelo menos 8 caracteres.',
  LINK_EM_USO: 'Esse link já está em uso. Escolha outro.',
  WHATSAPP_JA_USADO: 'Este WhatsApp já tem uma página no Escolhe Aqui. Entre com a sua conta ou chame a gente no WhatsApp.',
  EMAIL_JA_CADASTRADO: 'Este e-mail já tem conta. Entre com ela ou use outro e-mail.',
  MUITOS_CADASTROS: 'Recebemos muitos cadastros agora. Tente de novo mais tarde ou chame a gente no WhatsApp.',
  ERRO_INTERNO: 'Não foi possível criar a página agora. Tente de novo em instantes.',
};
const DUVIDA = 'Olá! Estou criando minha página no Escolhe Aqui e tenho uma dúvida.';

export function Cadastro() {
  const sessao = useSessao();
  const montagem = useMemo(lerMontagem, []);
  const escolhas = montagem?.escolhas ?? ESCOLHAS_INICIAIS;
  const [tema, setTema] = useState<Tema | ''>(montagem?.tema ?? '');
  const [nome, setNome] = useState(escolhas.nome?.trim() ?? '');
  const [slug, setSlug] = useState(paraSlug(nome));
  const [slugEditado, setSlugEditado] = useState(false);
  const [livre, setLivre] = useState<boolean | null>(null);
  const [whats, setWhats] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [isca, setIsca] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    document.title = 'Criar minha página | Escolhe Aqui';
    if (escolhas.letra !== null) carregarFontes([LETRAS[escolhas.letra]]);
  }, [escolhas]);

  // Confere o link enquanto a pessoa digita. Se a internet falhar, quem decide é o servidor ao criar.
  useEffect(() => {
    setLivre(null);
    if (slug.length < 3) return;
    let vale = true;
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('link_livre', { p_slug: slug });
      if (vale && !error) setLivre(Boolean(data));
    }, 350);
    return () => { vale = false; clearTimeout(t); };
  }, [slug]);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (!tema) return setErro('Escolha o tipo de negócio.');
    const whatsapp = whatsappParaSalvar(whats);
    if (!whatsapp) return setErro('WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.');
    if (slug.length < 3) return setErro('O link precisa de pelo menos 3 letras.');
    if (livre === false) return setErro(ERROS.LINK_EM_USO);
    if (senha.length < 8) return setErro(ERROS.SENHA_CURTA);
    setEnviando(true);
    const acesso = { email: email.trim().toLowerCase(), password: senha };
    const { data, error } = await supabase.functions.invoke('cadastro', {
      body: { nome: nome.trim(), slug, whatsapp, tema, email: acesso.email, senha, identidade: identidadeDaMontagem(escolhas), site: isca },
    });
    const r = data as { ok: boolean; erro?: string } | null;
    if (error || !r?.ok) {
      setEnviando(false);
      if (r?.erro === 'LINK_EM_USO') setLivre(false);
      return setErro(ERROS[r?.erro ?? ''] ?? ERROS.ERRO_INTERNO);
    }
    esquecerMontagem();
    const { error: erroEntrar } = await supabase.auth.signInWithPassword(acesso);
    window.location.assign(erroEntrar ? '/entrar' : '/painel');
  }

  if (sessao.usuario && !enviando) {
    return (
      <div className="pp pp-centro">
        <div className="pp-cartao">
          <span className="pp-marca">Escolhe Aqui</span>
          <h1 className="titulo pp-titulo">Você já tem conta</h1>
          <p className="aviso-suave">Você entrou como {sessao.usuario.email}. Para criar outra página, saia e use outro e-mail.</p>
          <a className="botao" href={sessao.ehAdmin ? '/plataforma' : '/painel'}>Ir para o meu painel</a>
          <button type="button" className="pp-link-botao" onClick={sair}>Sair da conta</button>
        </div>
      </div>
    );
  }

  return (
    <div className="pp pp-centro">
      <form className="pp-cartao" onSubmit={criar}>
        <a className="pp-marca" href="/">Escolhe Aqui</a>
        <h1 className="titulo pp-titulo">{montagem ? 'Sua página está quase no ar' : 'Crie sua página'}</h1>
        {montagem && tema && (
          <div className="pp-mini" data-tema={tema} style={variaveisDasEscolhas(escolhas)} aria-hidden="true">
            <span className="titulo">{nome.trim() || NEGOCIOS[tema].nome}</span>
          </div>
        )}
        <label className="campo">Tipo de negócio
          <select value={tema} onChange={(e) => setTema(e.target.value as Tema)} required>
            <option value="">Escolha</option>
            {TEMAS.map((t) => <option key={t} value={t}>{NEGOCIOS[t].tipo}</option>)}
          </select>
        </label>
        <label className="campo">Nome do negócio
          <input value={nome} onChange={(e) => { setNome(e.target.value); if (!slugEditado) setSlug(paraSlug(e.target.value)); }}
            autoComplete="organization" minLength={2} maxLength={60} required />
        </label>
        <label className="campo">Link da sua página
          <span className="pp-prefixo"><span>{window.location.host}/</span>
            <input value={slug} onChange={(e) => { setSlug(paraSlug(e.target.value)); setSlugEditado(true); }}
              autoCapitalize="none" autoComplete="off" spellCheck={false} minLength={3} maxLength={40} required aria-describedby="link-livre" />
          </span>
        </label>
        <p id="link-livre" className={livre === false ? 'erro' : livre ? 'pp-ok' : 'aviso-suave'} role="status">
          {livre === false ? ERROS.LINK_EM_USO : livre ? 'Este link está livre.' : 'É o endereço que você manda para os clientes.'}
        </p>
        <label className="campo">WhatsApp que recebe {tema && !NEGOCIOS[tema].agenda ? 'os pedidos' : tema ? 'os agendamentos' : 'os clientes'}
          <input value={whats} onChange={(e) => setWhats(e.target.value)} type="tel" autoComplete="tel-national" placeholder="84 99999-0000" required />
        </label>
        <label className="campo">E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="campo">Crie uma senha (mínimo 8 caracteres)
          <input type={mostrar ? 'text' : 'password'} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" minLength={8} required />
        </label>
        <label className="pp-mostrar"><input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} />Mostrar a senha</label>
        <label className="sr" aria-hidden="true">Não preencha
          <input value={isca} onChange={(e) => setIsca(e.target.value)} name="site" tabIndex={-1} autoComplete="off" />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Criando…' : 'Criar minha página'}</button>
        <p className="aviso-suave centro">{DIAS_DE_TESTE} dias grátis, sem cartão. Já tem conta? <a href="/entrar">Entrar</a></p>
        <p className="aviso-suave centro"><a href={linkWhatsApp(WHATSAPP_VENDAS, DUVIDA)} target="_blank" rel="noopener">Tirar uma dúvida no WhatsApp</a></p>
      </form>
    </div>
  );
}
