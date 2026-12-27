// Telas dentro de uma aba do painel (ex.: lista → comanda → fechar conta), ligadas ao botão "voltar" do celular.
// A tela fica no histórico do navegador: precisa caber em JSON.
import { useEffect, useState } from 'react';

interface Estado<T> { aba: string; tela: T; n: number }

export function useTelas<T>(aba: string, inicial: T) {
  const guardado = () => { const e = window.history.state as Estado<T> | null; return e?.aba === aba ? e : null; };
  const [tela, setTela] = useState<T>(() => guardado()?.tela ?? inicial);
  useEffect(() => {
    const aoVoltar = () => { setTela(guardado()?.tela ?? inicial); window.scrollTo(0, 0); };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);
  const n = () => guardado()?.n ?? 0;
  return {
    tela,
    ir: (t: T) => { window.history.pushState({ aba, tela: t, n: n() + 1 } satisfies Estado<T>, ''); setTela(t); window.scrollTo(0, 0); },
    voltar: () => { if (n()) window.history.back(); else setTela(inicial); },
    aoInicio: () => { if (n()) window.history.go(-n()); else setTela(inicial); },
  };
}
