// /entrar: login do admin da plataforma e dos donos de negócio, com "Esqueci minha senha".
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';
import { destinoAposLogin } from '../lib/sessao.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';

function Esqueci({ emailInicial, aoVoltar }: { emailInicial: string; aoVoltar: () => void }) {
  const [email, setEmail] = useState(emailInicial);
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [suporte, setSuporte] = useState<string | null>(null);

  useEffect(() => {
    void supabase.rpc('whatsapp_suporte').then(({ data }) => setSuporte(typeof data === 'string' && data ? data : null));
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/nova-senha`,
    });
    setEnviando(false);
    // Por segurança, a resposta é a mesma para e-mail cadastrado ou não; só o limite de envios aparece como erro.
    if (error && /rate|limit|seconds/i.test(error.message)) return setErro('Muitos pedidos seguidos. Espere alguns minutos e tente de novo.');
    setEnviado(true);
  }

  const textoSuporte = `Olá! Esqueci a senha do painel do Escolhe Aqui. Meu e-mail de acesso é ${email.trim() || '(seu e-mail)'}. Pode me mandar um link para criar uma senha nova?`;

  return (
    <form className="pp-cartao" onSubmit={enviar}>
      <span className="pp-marca">Escolhe Aqui</span>
      <h1 className="titulo pp-titulo">Esqueci minha senha</h1>
      {enviado ? (
        <p className="pp-nota-ok" role="status">Se esse e-mail tem acesso, chega em instantes um link para criar uma senha nova. Confira também a caixa de spam.</p>
      ) : (
        <>
          <p className="aviso-suave">Digite o e-mail que você usa para entrar. Mandamos um link para criar uma senha nova.</p>
          <label className="campo">E-mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Enviando…' : 'Mandar link'}</button>
        </>
      )}
      {suporte && (
        <div className="pp-esqueci-suporte">
          <p className="aviso-suave">{enviado ? 'O e-mail não chegou?' : 'Prefere resolver pelo WhatsApp?'} O suporte manda o link por lá.</p>
          <a className="botao whatsapp" href={linkWhatsApp(suporte, textoSuporte)} target="_blank" rel="noopener">Falar com o suporte</a>
        </div>
      )}
      <button type="button" className="pp-link-botao" onClick={aoVoltar}>Voltar para entrar</button>
    </form>
  );
}

export function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);
  const [esqueci, setEsqueci] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setEntrando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
    if (error) {
      setEntrando(false);
      setErro('E-mail ou senha incorretos.');
      return;
    }
    const voltar = new URLSearchParams(window.location.search).get('voltar');
    window.location.assign(voltar && voltar.startsWith('/') ? voltar : await destinoAposLogin());
  }

  if (esqueci) return <div className="pp pp-centro"><Esqueci emailInicial={email} aoVoltar={() => setEsqueci(false)} /></div>;

  return (
    <div className="pp pp-centro">
      <form className="pp-cartao" onSubmit={entrar}>
        <span className="pp-marca">Escolhe Aqui</span>
        <h1 className="titulo pp-titulo">Entrar</h1>
        <label className="campo">E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="campo">Senha
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit" className="botao" disabled={entrando}>{entrando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="pp-link-botao" onClick={() => { setErro(''); setEsqueci(true); }}>Esqueci minha senha</button>
        <p className="aviso-suave">Ainda não tem acesso? Peça o link de convite para quem cadastrou o seu negócio.</p>
      </form>
    </div>
  );
}
