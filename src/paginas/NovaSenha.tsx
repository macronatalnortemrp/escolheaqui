// /nova-senha: aberta pelo link do e-mail "Esqueci minha senha" ou pelo link que o admin manda no WhatsApp.
// O Supabase lê o link (#access_token...&type=recovery) e abre uma sessão temporária; aqui o dono escolhe a senha nova.
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';
import { destinoAposLogin } from '../lib/sessao.ts';

export function NovaSenha() {
  // O link vencido ou já usado volta com #error=...
  const vencido = /error/.test(window.location.hash);
  const [pronto, setPronto] = useState<'esperando' | 'sim' | 'nao'>(vencido ? 'nao' : 'esperando');
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (vencido) return;
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'PASSWORD_RECOVERY' || (sessao && evento === 'SIGNED_IN')) setPronto('sim');
    });
    void supabase.auth.getSession().then(({ data: d }) => { if (d.session) setPronto('sim'); });
    // Sem sessão depois de alguns segundos: o link não serve mais
    const t = window.setTimeout(() => setPronto((p) => (p === 'esperando' ? 'nao' : p)), 6000);
    return () => { data.subscription.unsubscribe(); window.clearTimeout(t); };
  }, [vencido]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (senha.length < 8) return setErro('A senha precisa ter pelo menos 8 caracteres.');
    if (senha !== repetir) return setErro('As duas senhas estão diferentes. Digite de novo.');
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) {
      setSalvando(false);
      return setErro(/different|same/i.test(error.message) ? 'Escolha uma senha diferente da antiga.' : 'Não foi possível trocar a senha. Peça um link novo.');
    }
    window.location.replace(await destinoAposLogin());
  }

  return (
    <div className="pp pp-centro">
      <form className="pp-cartao" onSubmit={salvar}>
        <span className="pp-marca">Escolhe Aqui</span>
        <h1 className="titulo pp-titulo">Senha nova</h1>
        {pronto === 'esperando' && <p className="aviso-suave">Conferindo o link…</p>}
        {pronto === 'nao' && (
          <>
            <p className="erro" role="alert">Este link venceu ou já foi usado. Peça um link novo.</p>
            <a className="botao" href="/entrar">Pedir outro link</a>
          </>
        )}
        {pronto === 'sim' && (
          <>
            <label className="campo">Senha nova
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" minLength={8} required />
            </label>
            <label className="campo">Repita a senha
              <input type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} autoComplete="new-password" minLength={8} required />
            </label>
            {erro && <p className="erro" role="alert">{erro}</p>}
            <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar e entrar'}</button>
          </>
        )}
      </form>
    </div>
  );
}
