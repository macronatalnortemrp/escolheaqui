// O cartão fidelidade no aparelho do cliente: o link do WhatsApp traz o token, que fica guardado para as próximas visitas.
import { useCallback, useEffect, useRef, useState } from 'react';
import { buscarCartao } from './api.ts';
import { tokenDoEndereco, type Cartao, type Premio } from './fidelidade.ts';

const lerToken = (chave: string) => { try { return localStorage.getItem(chave); } catch { return null; } };
const guardarToken = (chave: string, t: string | null) => {
  try { if (t) localStorage.setItem(chave, t); else localStorage.removeItem(chave); } catch { /* modo anônimo: vale só nesta visita */ }
};

export interface EstadoCartao {
  cartao: Cartao | null;
  situacao: 'nenhum' | 'carregando' | 'pronto' | 'erro';
  /** A página foi aberta pelo link do cartão. */
  veioDoLink: boolean;
  /** O prêmio que vence primeiro. */
  premio: Premio | null;
  usando: boolean;
  setUsando: (v: boolean) => void;
  recarregar: () => void;
  /** Campos do prêmio para mandar junto com a reserva ou o pedido. */
  paraEnviar: () => { cartao?: string; premio_id?: string };
}

export function useCartao(slug: string, aoAbrirLink: () => void): EstadoCartao {
  const chave = `ea:cartao:${slug}`;
  const [doLink] = useState(() => tokenDoEndereco(window.location.hash));
  const [token, setToken] = useState(() => doLink ?? lerToken(chave));
  const [cartao, setCartao] = useState<Cartao | null>(null);
  const [situacao, setSituacao] = useState<EstadoCartao['situacao']>(token ? 'carregando' : 'nenhum');
  const [usando, setUsando] = useState(true);
  const abrir = useRef(aoAbrirLink);
  abrir.current = aoAbrirLink;

  const recarregar = useCallback(() => {
    if (!token) return;
    buscarCartao(slug, token).then((c) => {
      setCartao(c);
      setSituacao(c ? 'pronto' : 'nenhum');
      // Só guarda o que existe, e esquece o que deixou de existir
      if (c || lerToken(chave) === token) guardarToken(chave, c ? token : null);
    }).catch(() => setSituacao((s) => (s === 'pronto' ? s : 'erro')));
  }, [slug, token, chave]);
  useEffect(() => { recarregar(); }, [recarregar]);

  // Tira o token do endereço, para não ir junto se a pessoa compartilhar a página; e aceita o link com a página já aberta
  useEffect(() => {
    const limpar = () => window.history.replaceState(window.history.state, '', window.location.pathname);
    if (tokenDoEndereco(window.location.hash)) limpar();
    const aoMudar = () => {
      const t = tokenDoEndereco(window.location.hash);
      if (!t) return;
      limpar();
      setCartao(null); setSituacao('carregando'); setToken(t);
      abrir.current();
    };
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);

  const premio = cartao?.premios[0] ?? null;
  return {
    cartao, situacao, veioDoLink: Boolean(doLink), premio, usando, setUsando, recarregar,
    paraEnviar: () => (premio && usando && token ? { cartao: token, premio_id: premio.id } : {}),
  };
}
