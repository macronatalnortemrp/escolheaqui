// Gráfico de barras do faturamento, com a linha tracejada do período anterior para comparar.
// SVG puro: leve, sem biblioteca, e funciona igual no celular e no computador.
import { useEffect, useRef, useState } from 'react';
import { brl } from '../lib/formatar.ts';

export interface Ponto { rotulo: string; atual: number; anterior: number; atendimentos: number }

const A = 230, ESQ = 58, BAIXO = 26, TOPO = 10;

function teto(v: number): number {
  if (v <= 0) return 10000; // R$ 100
  const base = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * base) return m * base;
  return 10 * base;
}

const curto = (c: number) => (c >= 100000 ? `R$ ${Math.round(c / 100000)} mil` : `R$ ${Math.round(c / 100)}`);

export function GraficoFaturamento({ pontos, comparar, unidade = ['atendimento', 'atendimentos'] }: { pontos: Ponto[]; comparar: boolean; unidade?: [string, string] }) {
  const [foco, setFoco] = useState<number | null>(null);
  // O desenho usa a largura real da tela, para os textos do eixo não encolherem no celular
  const caixa = useRef<HTMLElement | null>(null);
  const [L, setL] = useState(640);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setL(Math.max(280, Math.round(el.clientWidth)));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const max = teto(Math.max(...pontos.map((p) => Math.max(p.atual, comparar ? p.anterior : 0)), 0));
  const largura = (L - ESQ) / Math.max(pontos.length, 1);
  const y = (v: number) => TOPO + (A - TOPO - BAIXO) * (1 - v / max);
  const passoRotulo = Math.ceil(pontos.length / Math.max(3, Math.floor((L - ESQ) / 56)));
  const linha = pontos.map((p, i) => `${ESQ + largura * (i + 0.5)},${y(p.anterior)}`).join(' ');
  const escolhido = foco !== null ? pontos[foco] : null;

  return (
    <figure className="pp-grafico" ref={caixa}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Faturamento: ${pontos.map((p) => `${p.rotulo} ${brl(p.atual)}`).join(', ')}`}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={ESQ} x2={L} y1={y(max * f)} y2={y(max * f)} className="grade" />
            <text x={ESQ - 8} y={y(max * f) + 4} textAnchor="end" className="eixo">{curto(max * f)}</text>
          </g>
        ))}
        {pontos.map((p, i) => {
          const h = Math.max(p.atual > 0 ? 2 : 0, A - BAIXO - y(p.atual));
          const lb = Math.max(4, largura * 0.62);
          return (
            <g key={i} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} onClick={() => setFoco(foco === i ? null : i)}>
              <rect x={ESQ + largura * i} y={TOPO} width={largura} height={A - TOPO - BAIXO} className="alvo" />
              <rect x={ESQ + largura * i + (largura - lb) / 2} y={A - BAIXO - h} width={lb} height={h} rx={Math.min(4, lb / 3)}
                className={`g-barra${foco === i ? ' foco' : ''}`} />
              {i % passoRotulo === 0 && <text x={ESQ + largura * (i + 0.5)} y={A - 8} textAnchor="middle" className="eixo">{p.rotulo}</text>}
            </g>
          );
        })}
        {comparar && pontos.length > 1 && <polyline points={linha} className="anterior" />}
      </svg>
      <figcaption>
        {escolhido
          ? <><strong>{escolhido.rotulo}: {brl(escolhido.atual)}</strong> · {escolhido.atendimentos} {unidade[escolhido.atendimentos === 1 ? 0 : 1]}{comparar ? ` · antes: ${brl(escolhido.anterior)}` : ''}</>
          : <><span className="leg barra-leg" /> este período{comparar && <><span className="leg linha-leg" /> período anterior</>}</>}
      </figcaption>
    </figure>
  );
}
