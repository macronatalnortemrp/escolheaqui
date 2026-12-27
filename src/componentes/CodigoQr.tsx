import { useEffect, useState } from 'react';
import { matrizDoQr, type MatrizQr } from '../lib/qr.ts';

/** QR code em SVG: nítido em qualquer tamanho e na impressão. O tamanho vem do CSS de quem usa. */
export function CodigoQr({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [m, setM] = useState<MatrizQr | null>(null);
  useEffect(() => {
    let vale = true;
    void matrizDoQr(texto).then((x) => { if (vale) setM(x); });
    return () => { vale = false; };
  }, [texto]);
  return (
    <svg className="codigo-qr" role="img" aria-label={rotulo} viewBox={`0 0 ${m?.n ?? 25} ${m?.n ?? 25}`} shapeRendering="crispEdges" data-pronto={m ? '' : undefined}>
      {m && <path d={m.d} fill="#000000" />}
    </svg>
  );
}
