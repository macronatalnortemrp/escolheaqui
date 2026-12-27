// Toque curto quando chega pedido novo, com a tela Pedidos aberta. Sem arquivo de som: dois tons gerados na hora.
// Enquanto está ligado, pede ao aparelho para não apagar a tela (tablet na cozinha).
import { useCallback, useEffect, useRef, useState } from 'react';

const CHAVE = 'ea:som-pedidos';
const ler = () => { try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; } };

export function useAvisoSonoro(ids: string[] | null) {
  const [ligado, setLigado] = useState(ler);
  const audio = useRef<AudioContext | null>(null);
  const vistos = useRef<Set<string> | null>(null);

  const preparar = useCallback(() => {
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* navegador sem som */ }
  }, []);
  const tocar = useCallback(() => {
    const a = audio.current;
    if (!a || a.state !== 'running') return;
    [880, 1175].forEach((hz, i) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.22;
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g).connect(a.destination);
      o.start(t); o.stop(t + 0.42);
    });
  }, []);

  // O navegador só libera som depois de um toque: com o aviso já ligado, o primeiro toque na tela resolve
  useEffect(() => {
    if (!ligado) return;
    document.addEventListener('pointerdown', preparar);
    return () => document.removeEventListener('pointerdown', preparar);
  }, [ligado, preparar]);
  useEffect(() => () => { void audio.current?.close(); audio.current = null; }, []);

  useEffect(() => {
    if (!ids) return;
    const novo = vistos.current !== null && ids.some((id) => !vistos.current!.has(id));
    vistos.current = new Set([...(vistos.current ?? []), ...ids]);
    if (novo && ligado) tocar();
  }, [ids, ligado, tocar]);

  useEffect(() => {
    if (!ligado || !('wakeLock' in navigator)) return;
    let trava: WakeLockSentinel | null = null, vale = true;
    const pedir = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((t) => { if (vale) trava = t; else void t.release(); }).catch(() => { /* bateria fraca: segue sem */ });
    };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => { vale = false; document.removeEventListener('visibilitychange', pedir); void trava?.release(); };
  }, [ligado]);

  return {
    ligado,
    alternar: () => {
      const v = !ligado;
      setLigado(v);
      try { localStorage.setItem(CHAVE, v ? '1' : '0'); } catch { /* vale só nesta visita */ }
      if (v) { preparar(); setTimeout(tocar, 150); }
    },
  };
}
