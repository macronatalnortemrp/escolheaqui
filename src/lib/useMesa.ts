// A mesa no celular do cliente: o QR code traz o número e um código, que valem por algumas horas nesta aba.
// A conta aberta fica guardada no aparelho, para ele acompanhar mesmo se fechar a página e ler o QR code de novo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { buscarConta, buscarMesa, type ContaDaMesa, type MesaAberta } from './api.ts';
import { mesaDoEndereco, type MesaDoLink } from './mesa.ts';

const VALIDADE = 4 * 3600 * 1000;

function ler<T>(onde: () => Storage, chave: string): T | null {
  try { const t = onde().getItem(chave); return t ? (JSON.parse(t) as T) : null; } catch { return null; }
}
function gravar(onde: () => Storage, chave: string, valor: unknown) {
  try { if (valor) onde().setItem(chave, JSON.stringify(valor)); else onde().removeItem(chave); } catch { /* modo anônimo: vale só nesta visita */ }
}
const daAba = () => sessionStorage;
const doAparelho = () => localStorage;

export interface EstadoMesa {
  /** null = a página está no modo normal, de quem pede de casa. */
  aberta: MesaAberta | null;
  codigo: string;
  situacao: 'nenhuma' | 'carregando' | 'pronta' | 'invalida' | 'erro';
  /** A conta deste celular; null se ainda não pediu nada. */
  conta: ContaDaMesa | null;
  token: string | null;
  setToken: (t: string) => void;
  recarregarConta: () => Promise<void>;
  tentarDeNovo: () => void;
  sair: () => void;
}

export function useMesa(slug: string, vale: boolean, aoLerQr: () => void): EstadoMesa {
  const chaveMesa = `ea:mesa:${slug}`, chaveConta = `ea:comanda:${slug}`;
  const [link, setLink] = useState<MesaDoLink | null>(() => {
    if (!vale) return null;
    const doQr = mesaDoEndereco(window.location.hash);
    if (doQr) return doQr;
    const g = ler<MesaDoLink & { em: number }>(daAba, chaveMesa);
    return g && Date.now() - g.em < VALIDADE ? { mesa: g.mesa, codigo: g.codigo } : null;
  });
  const [aberta, setAberta] = useState<MesaAberta | null>(null);
  const [situacao, setSituacao] = useState<EstadoMesa['situacao']>(link ? 'carregando' : 'nenhuma');
  const [conta, setConta] = useState<ContaDaMesa | null>(null);
  const [token, setTokenEstado] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const lerQr = useRef(aoLerQr);
  lerQr.current = aoLerQr;

  const esquecerConta = useCallback(() => { gravar(doAparelho, chaveConta, null); setTokenEstado(null); setConta(null); }, [chaveConta]);
  const setToken = (t: string) => { if (link) gravar(doAparelho, chaveConta, { token: t, mesa: link.mesa }); setConta(null); setTokenEstado(t); };

  // Confere o QR code e recupera a conta que este celular já tinha aberta nesta mesa
  useEffect(() => {
    if (!link) return;
    let atual = true;
    setSituacao('carregando');
    (async () => {
      const m = await buscarMesa(slug, link.mesa, link.codigo);
      if (!atual) return;
      setAberta(m);
      setSituacao(m ? 'pronta' : 'invalida');
      gravar(daAba, chaveMesa, m && { ...link, em: Date.now() });
      if (!m) return;
      const g = ler<{ token: string; mesa: number }>(doAparelho, chaveConta);
      const c = g && g.mesa === link.mesa ? await buscarConta(slug, g.token) : null;
      if (!atual) return;
      // Conta de outra mesa ou de outro dia: começa uma nova
      if (c?.status === 'aberta') { setConta(c); setTokenEstado(g!.token); } else esquecerConta();
    })().catch(() => { if (atual) setSituacao((s) => (s === 'pronta' ? s : 'erro')); });
    return () => { atual = false; };
  }, [link, slug, chaveMesa, chaveConta, esquecerConta, tentativa]);

  // O código sai do endereço, para não ir junto se a pessoa compartilhar a página; e outro QR code vale com a página já aberta
  useEffect(() => {
    if (!vale) return;
    const limpar = () => window.history.replaceState(window.history.state, '', window.location.pathname);
    if (mesaDoEndereco(window.location.hash)) limpar();
    const aoMudar = () => {
      const novo = mesaDoEndereco(window.location.hash);
      if (!novo) return;
      limpar();
      setAberta(null); setConta(null); setTokenEstado(null); setLink(novo);
      lerQr.current();
    };
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, [vale]);

  const recarregarConta = useCallback(async () => {
    if (!token) return;
    try { setConta(await buscarConta(slug, token)); } catch { /* sem internet: a próxima tentativa atualiza */ }
  }, [slug, token]);
  useEffect(() => { void recarregarConta(); }, [recarregarConta]);

  return {
    aberta, codigo: link?.codigo ?? '', situacao, conta, token, setToken, recarregarConta,
    tentarDeNovo: () => setTentativa((n) => n + 1),
    sair: () => { gravar(daAba, chaveMesa, null); setAberta(null); setConta(null); setTokenEstado(null); setLink(null); setSituacao('nenhuma'); },
  };
}
