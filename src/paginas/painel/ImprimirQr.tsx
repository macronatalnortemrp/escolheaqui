// A arte dos QR codes: o número e o código na mesma peça, com as cores e a letra do nome da página do negócio.
// A folha é desenhada em milímetros (--mm): na impressão vale 1 mm de verdade; na prévia encolhe para caber na tela.
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CAMPOS_IDENTIDADE, carregarFontesDaIdentidade, estiloDaIdentidade, type Identidade } from '../../lib/identidade.ts';
import { linkDaMesa, type ConfigMesa, type MesaDoLink } from '../../lib/mesa.ts';
import { supabase } from '../../lib/supabase.ts';
import { CodigoQr } from '../../componentes/CodigoQr.tsx';
import type { NegocioPainel } from './tipos.ts';

type Formato = 'adesivo' | 'placa';
const POR_FOLHA: Record<Formato, number> = { adesivo: 8, placa: 4 };
const TEXTO: Record<Formato, string> = {
  adesivo: 'Adesivo de 8 x 6 cm, para o porta-guardanapo. Oito por folha A4.',
  placa: 'Plaquinha de 9 x 13 cm, para um suporte de mesa. Quatro por folha A4.',
};

function Folha({ pecas, formato, negocio }: { pecas: MesaDoLink[]; formato: Formato; negocio: NegocioPainel }) {
  return (
    <div className={`folha-qr ${formato}`}>
      {pecas.map((m, i) => (
        <div key={i} className="peca-qr">
          <span className="titulo peca-nome">{negocio.nome}</span>
          <div className="peca-meio">
            {m.mesa > 0 && <span className="titulo peca-numero">{m.mesa}</span>}
            <span className="peca-codigo"><CodigoQr texto={linkDaMesa(window.location.origin, negocio.slug, m)} rotulo={m.mesa ? `QR code do número ${m.mesa}` : 'QR code para pedir'} /></span>
          </div>
          <span className="peca-chamada">Aponte a câmera e peça daqui</span>
        </div>
      ))}
    </div>
  );
}

export function ImprimirQr({ negocio, mesa }: { negocio: NegocioPainel; mesa: ConfigMesa }) {
  const [codigos, setCodigos] = useState<MesaDoLink[] | null>(null);
  const [identidade, setIdentidade] = useState<Identidade | null>(null);
  const [formato, setFormato] = useState<Formato>('adesivo');
  const [erro, setErro] = useState('');

  useEffect(() => {
    void supabase.rpc('codigos_das_mesas', { p_negocio: negocio.id }).then(({ data, error }) => {
      if (error || !data) setErro('Não foi possível montar os QR codes. Volte e tente de novo.');
      else setCodigos(data as MesaDoLink[]);
    });
    void supabase.from('identidades').select(CAMPOS_IDENTIDADE).eq('negocio_id', negocio.id).maybeSingle().then(({ data }) => {
      setIdentidade(data as Identidade | null);
      carregarFontesDaIdentidade(data as Identidade | null);
    });
  }, [negocio.id]);

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (!codigos) return <p className="aviso-suave">Montando os QR codes…</p>;

  const n = POR_FOLHA[formato];
  // Só pelo nome: um QR code só, repetido na folha para espalhar pela loja
  const pecas = mesa.identificacao === 'nome' ? Array.from({ length: n }, () => codigos[0]) : codigos.filter((m) => m.mesa > 0);
  const folhas = Array.from({ length: Math.ceil(pecas.length / n) }, (_, i) => pecas.slice(i * n, (i + 1) * n));
  const estilo = { ...estiloDaIdentidade(identidade, negocio.tema), '--textura': 'none' } as CSSProperties;

  return (
    <>
      <div className="pp-segmentado" role="group" aria-label="Formato">
        <button type="button" aria-pressed={formato === 'adesivo'} onClick={() => setFormato('adesivo')}>Adesivo</button>
        <button type="button" aria-pressed={formato === 'placa'} onClick={() => setFormato('placa')}>Plaquinha de pé</button>
      </div>
      <p className="aviso-suave">{TEXTO[formato]}</p>
      <div className="previa-qr" data-tema={negocio.tema} style={estilo}><Folha pecas={folhas[0]} formato={formato} negocio={negocio} /></div>
      {folhas.length > 1 && <p className="aviso-suave">Esta é a primeira de {folhas.length} folhas. São {pecas.length} peças no total.</p>}
      <button type="button" className="botao" onClick={() => void document.fonts.ready.then(() => window.print())}>Imprimir ou salvar em PDF</button>
      <p className="aviso-suave">As cores e a letra do nome são as da sua página. O número e o QR code de cada peça andam sempre juntos. Na impressão, use folha A4 e tamanho 100%.</p>
      <p className="aviso-suave">Mudar o link da página faz os QR codes já impressos pararem de funcionar.</p>
      {createPortal(
        <div className="impressao-qr" data-tema={negocio.tema} style={estilo} aria-hidden="true">
          {folhas.map((f, i) => <Folha key={i} pecas={f} formato={formato} negocio={negocio} />)}
        </div>, document.body)}
    </>
  );
}
