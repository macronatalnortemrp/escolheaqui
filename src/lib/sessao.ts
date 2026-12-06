// Sessão de login (admin e donos). O Supabase guarda a sessão no navegador.
import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';

export interface Sessao {
  carregando: boolean;
  usuario: User | null;
  ehAdmin: boolean;
}

async function verificarAdmin(): Promise<boolean> {
  // A regra de segurança só deixa o próprio admin enxergar a tabela de admins
  const { data } = await supabase.from('admins_plataforma').select('usuario_id').limit(1);
  return !!data && data.length > 0;
}

export function useSessao(): Sessao {
  const [sessao, setSessao] = useState<Sessao>({ carregando: true, usuario: null, ehAdmin: false });

  useEffect(() => {
    let vivo = true;
    const atualizar = async (usuario: User | null) => {
      const ehAdmin = usuario ? await verificarAdmin() : false;
      if (vivo) setSessao({ carregando: false, usuario, ehAdmin });
    };
    supabase.auth.getSession().then(({ data }) => atualizar(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => { void atualizar(s?.user ?? null); });
    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return sessao;
}

export async function sair() {
  await supabase.auth.signOut();
  window.location.assign('/entrar');
}

/** Para onde mandar depois do login */
export async function destinoAposLogin(): Promise<string> {
  return (await verificarAdmin()) ? '/plataforma' : '/painel';
}
