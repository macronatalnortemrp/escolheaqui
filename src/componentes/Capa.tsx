// Capa da página pública. Também aparece como prévia no painel, na tela Aparência.
import type { CSSProperties } from 'react';
import type { Identidade } from '../lib/identidade.ts';

export function Capa({ nome, identidade, endereco, tituloPadrao, previa = false }: {
  nome: string;
  identidade: Identidade | null;
  endereco?: string | null;
  tituloPadrao: string;
  previa?: boolean;
}) {
  const id = identidade;
  const comFoto = Boolean(id?.capa_url);
  const estilo = {
    ...(comFoto ? { backgroundImage: `url("${id!.capa_url}")` } : {}),
    '--escurecer': String((id?.escurecer ?? 45) / 100),
  } as CSSProperties;
  const Titulo = previa ? 'p' : 'h1';
  return (
    <section className={`capa${comFoto ? ' com-foto' : ''}${previa ? ' previa' : ''}`} style={estilo}>
      {id?.logo_url
        ? <img className="capa-logo" src={id.logo_url} alt={`Logo de ${nome}`} />
        : <span className="capa-nome">{nome}</span>}
      <div className="capa-textos">
        {id?.logo_url && <span className="capa-nome-pequeno">{nome}</span>}
        <Titulo className="titulo capa-titulo">{id?.frase || tituloPadrao}</Titulo>
        {id?.subtitulo && <p className="capa-sub">{id.subtitulo}</p>}
        {endereco && <p className="capa-sub">{endereco}</p>}
      </div>
    </section>
  );
}
