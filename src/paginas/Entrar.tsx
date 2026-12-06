// /entrar: login do admin da plataforma e dos donos de negócio.
import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';
import { destinoAposLogin } from '../lib/sessao.ts';

export function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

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
        <p className="aviso-suave">Ainda não tem acesso? Peça o link de convite para quem cadastrou o seu negócio.</p>
      </form>
    </div>
  );
}
