// Pix para o cliente pagar pelo celular: copia e cola com o valor, ou só a chave se faltarem nome e cidade.
import { useState } from 'react';
import { brl } from '../lib/formatar.ts';
import { pixCopiaECola } from '../lib/pix.ts';

export interface DadosPixDoNegocio { pix_chave: string | null; pix_nome: string | null; pix_cidade: string | null }

/** O código com o valor, ou null se o dono não preencheu chave, nome e cidade. */
export const codigoPix = (n: DadosPixDoNegocio, valorCentavos: number, identificador: string) =>
  n.pix_chave && n.pix_nome && n.pix_cidade
    ? pixCopiaECola({ chave: n.pix_chave, nome: n.pix_nome, cidade: n.pix_cidade, valorCentavos, identificador })
    : null;

export function CaixaPix({ negocio, valor, identificador, rodape }: { negocio: DadosPixDoNegocio; valor: number; identificador: string; rodape: string }) {
  const [copiado, setCopiado] = useState(false);
  if (!negocio.pix_chave || valor <= 0) return null;
  const pix = codigoPix(negocio, valor, identificador);
  const copiar = async (t: string) => {
    try { await navigator.clipboard.writeText(t); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* o texto continua na tela para copiar à mão */ }
  };
  return (
    <section className="caixa-pix">
      <strong>Pague com Pix: {brl(valor)}</strong>
      {pix ? (
        <>
          <span>Copie o código e cole no app do seu banco, em Pix copia e cola.</span>
          <code>{pix}</code>
          <button type="button" className="botao secundario" onClick={() => copiar(pix)}>{copiado ? 'Código copiado' : 'Copiar código Pix'}</button>
        </>
      ) : (
        <>
          <span>Chave Pix:</span>
          <code>{negocio.pix_chave}</code>
          <button type="button" className="botao secundario" onClick={() => copiar(negocio.pix_chave!)}>{copiado ? 'Chave copiada' : 'Copiar chave Pix'}</button>
        </>
      )}
      <span>{rodape}</span>
    </section>
  );
}
