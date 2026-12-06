import { useId } from 'react';
import { brl } from '../lib/formatar.ts';

export interface Opcao {
  id: string;
  nome: string;
  preco_extra_centavos: number;
}

interface Props {
  nome: string;
  min: number;
  max: number;
  opcoes: Opcao[];
  escolhidas: string[];
  aoMudar: (ids: string[]) => void;
}

const Check = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

/**
 * Grupo de opções do item. max = 1 vira escolha única (rádio), max > 1 vira caixas de seleção.
 * Ex.: "Ponto da carne" (min 1, max 1) e "Adicionais" (min 0, max 3).
 */
export function GrupoOpcoes({ nome, min, max, opcoes, escolhidas, aoMudar }: Props) {
  const unica = max === 1;
  const grupoId = useId(); // nome único: dois itens na mesma tela não podem compartilhar o grupo de rádio
  const alternar = (id: string) => {
    if (unica) return aoMudar([id]);
    if (escolhidas.includes(id)) return aoMudar(escolhidas.filter((x) => x !== id));
    if (escolhidas.length < max) aoMudar([...escolhidas, id]);
  };
  return (
    <fieldset className="grupo">
      <legend>
        <span>{nome}</span>
        {min > 0 ? <span className="obrigatorio">obrigatório</span> : <span className="limite">até {max}</span>}
      </legend>
      {opcoes.map((o) => {
        const marcada = escolhidas.includes(o.id);
        const cheio = !unica && !marcada && escolhidas.length >= max;
        return (
          <label className="opcao" key={o.id}>
            <input
              type={unica ? 'radio' : 'checkbox'}
              name={grupoId}
              checked={marcada}
              disabled={cheio}
              onChange={() => alternar(o.id)}
            />
            <span className="marca"><Check /></span>
            <span className="nome">{o.nome}</span>
            {o.preco_extra_centavos > 0 && <span className="extra">+ {brl(o.preco_extra_centavos)}</span>}
          </label>
        );
      })}
    </fieldset>
  );
}
