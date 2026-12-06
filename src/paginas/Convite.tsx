// /convite/<token>: o dono cria a conta pelo link que recebeu e cai direto no painel.
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';

interface Resposta {
  ok: boolean;
  erro?: string;
  negocio?: { nome: string; slug: string };
}

const ERROS: Record<string, string> = {
  CONVITE_INVALIDO: 'Este convite não vale mais. Peça um link novo.',
  DADOS_INVALIDOS: 'Confira o nome e o e-mail.',
  SENHA_CURTA: 'A senha precisa ter pelo menos 8 caracteres.',
  ERRO_INTERNO: 'Não foi possível criar a conta agora. Tente de novo em instantes.',
};

async function chamar(corpo: Record<string, string>): Promise<Resposta> {
  const { data, error } = await supabase.functions.invoke('convite', { body: corpo });
  if (error || !data) return { ok: false, erro: 'ERRO_INTERNO' };
  return data as Resposta;
}

export function Convite({ token }: { token: string }) {
  const [negocio, setNegocio] = useState<string | null>(null);
  const [estado, setEstado] = useState<'carregando' | 'invalido' | 'criar' | 'ja-tem-conta'>('carregando');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    chamar({ acao: 'info', token }).then((r) => {
      if (r.ok && r.negocio) {
        setNegocio(r.negocio.nome);
        setEstado('criar');
      } else setEstado('invalido');
    });
  }, [token]);

  async function criarConta(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (senha.length < 8) return setErro(ERROS.SENHA_CURTA);
    setEnviando(true);
    const r = await chamar({ acao: 'criar', token, nome, email, senha });
    if (!r.ok) {
      setEnviando(false);
      if (r.erro === 'EMAIL_JA_CADASTRADO') {
        setSenha('');
        return setEstado('ja-tem-conta');
      }
      return setErro(ERROS[r.erro ?? ''] ?? ERROS.ERRO_INTERNO);
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
    if (error) return window.location.assign('/entrar');
    window.location.assign('/painel');
  }

  // Quem já tem conta (por exemplo, dono de dois negócios) entra com a senha e aceita o convite
  async function entrarEAceitar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
    if (error) {
      setEnviando(false);
      return setErro('Senha incorreta.');
    }
    const { error: erroAceite } = await supabase.rpc('aceitar_convite', { p_token: token });
    if (erroAceite) {
      setEnviando(false);
      return setErro(ERROS.CONVITE_INVALIDO);
    }
    window.location.assign('/painel');
  }

  if (estado === 'carregando') return <div className="pp pp-centro"><p className="aviso-suave">Abrindo convite…</p></div>;

  if (estado === 'invalido') {
    return (
      <div className="pp pp-centro">
        <div className="pp-cartao">
          <span className="pp-marca">Escolhe Aqui</span>
          <h1 className="titulo pp-titulo">Convite inválido</h1>
          <p className="aviso-suave">Este link já foi usado ou venceu (ele vale 7 dias). Peça um novo para quem cadastrou o seu negócio.</p>
          <a className="botao" href="/entrar">Já tenho conta</a>
        </div>
      </div>
    );
  }

  if (estado === 'ja-tem-conta') {
    return (
      <div className="pp pp-centro">
        <form className="pp-cartao" onSubmit={entrarEAceitar}>
          <span className="pp-marca">Escolhe Aqui</span>
          <h1 className="titulo pp-titulo">Você já tem conta</h1>
          <p className="aviso-suave">O e-mail {email} já está cadastrado. Digite a sua senha para ligar {negocio} à sua conta.</p>
          <label className="campo">Senha
            <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
          </label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar e aceitar o convite'}</button>
        </form>
      </div>
    );
  }

  return (
    <div className="pp pp-centro">
      <form className="pp-cartao" onSubmit={criarConta}>
        <span className="pp-marca">Escolhe Aqui</span>
        <h1 className="titulo pp-titulo">Bem-vindo, {negocio}</h1>
        <p className="aviso-suave">Crie o seu acesso para ver a agenda e os pedidos do seu negócio.</p>
        <label className="campo">Seu nome
          <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
        </label>
        <label className="campo">E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="campo">Crie uma senha (mínimo 8 caracteres)
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" minLength={8} required />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Criando…' : 'Criar meu acesso'}</button>
      </form>
    </div>
  );
}
