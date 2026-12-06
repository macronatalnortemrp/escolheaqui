// Capa da página pública. Também aparece como prévia no painel, na tela Aparência.
import { useEffect, type CSSProperties } from 'react';
import type { Aparencia } from '../lib/aparencia.ts';
import { ESCURECER_PADRAO } from '../lib/aparencia.ts';
import { acharFonte, carregarFontes, estiloDaFonte } from '../lib/fontes.ts';

export function Capa({ nome, aparencia, endereco, tituloPadrao, previa = false }: {
  nome: string;
  aparencia: Aparencia;
  endereco?: string | null;
  tituloPadrao: string;
  previa?: boolean;
}) {
  const fonte = acharFonte(aparencia.fonte);
  useEffect(() => { if (fonte) carregarFontes([fonte]); }, [fonte]);
  const comFoto = Boolean(aparencia.fundo_url);
  const estilo = {
    ...(comFoto ? { backgroundImage: `url("${aparencia.fundo_url}")` } : {}),
    '--escurecer': String((aparencia.escurecer ?? ESCURECER_PADRAO) / 100),
  } as CSSProperties;
  const Titulo = previa ? 'p' : 'h1';
  return (
    <section className={`capa${comFoto ? ' com-foto' : ''}${previa ? ' previa' : ''}`} style={estilo}>
      {aparencia.logo_url
        ? <img className="capa-logo" src={aparencia.logo_url} alt={`Logo de ${nome}`} />
        : <span className="capa-nome">{nome}</span>}
      <div className="capa-textos">
        {aparencia.logo_url && <span className="capa-nome-pequeno">{nome}</span>}
        <Titulo className="titulo capa-titulo" style={estiloDaFonte(fonte) as CSSProperties}>{aparencia.frase || tituloPadrao}</Titulo>
        {aparencia.subtitulo && <p className="capa-sub">{aparencia.subtitulo}</p>}
        {endereco && <p className="capa-sub">{endereco}</p>}
      </div>
    </section>
  );
}
