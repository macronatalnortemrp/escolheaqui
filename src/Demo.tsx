// Vitrine dos componentes nos 4 temas. Serve para conferir o visual enquanto as telas reais são construídas.
import { useState } from 'react';
import { Escolha } from './componentes/Escolha.tsx';
import { GrupoOpcoes } from './componentes/GrupoOpcoes.tsx';
import { Quantidade } from './componentes/Quantidade.tsx';
import { Talao, CartaoHorario } from './componentes/Talao.tsx';
import { brl } from './lib/formatar.ts';

const TEMAS = [
  { id: 'moda', nome: 'Moda', titulo: 'Leve como o fim de tarde' },
  { id: 'comida', nome: 'Comida', titulo: 'Chapa Quente' },
  { id: 'barbearia', nome: 'Barbearia', titulo: 'Corte marcado, sem fila' },
  { id: 'beleza', nome: 'Beleza', titulo: 'Unhas feitas no seu tempo' },
] as const;

const PONTOS = [
  { id: 'mal', nome: 'Mal passado', preco_extra_centavos: 0 },
  { id: 'ao', nome: 'Ao ponto', preco_extra_centavos: 0 },
  { id: 'bem', nome: 'Bem passado', preco_extra_centavos: 0 },
];
const ADICIONAIS = [
  { id: 'bacon', nome: 'Bacon', preco_extra_centavos: 400 },
  { id: 'cheddar', nome: 'Cheddar extra', preco_extra_centavos: 300 },
];

function Amostra({ tema, titulo }: { tema: string; titulo: string }) {
  const [tam, setTam] = useState('M');
  const [ponto, setPonto] = useState<string[]>(['ao']);
  const [extras, setExtras] = useState<string[]>(['bacon']);
  const [qtd, setQtd] = useState(1);
  const agenda = tema === 'barbearia' || tema === 'beleza';

  return (
    <section data-tema={tema} style={{ padding: '28px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <h2 className="titulo" style={{ fontSize: 44 }}>{titulo}</h2>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {['P', 'M', 'G', 'GG'].map((t) => (
          <Escolha key={t} selecionado={tam === t} desabilitado={t === 'GG'} rotulo={t === 'GG' ? 'GG, esgotado' : undefined} aoEscolher={() => setTam(t)}>
            {t}
          </Escolha>
        ))}
      </div>
      {!agenda && (
        <>
          <GrupoOpcoes nome="Ponto da carne" min={1} max={1} opcoes={PONTOS} escolhidas={ponto} aoMudar={setPonto} />
          <GrupoOpcoes nome="Adicionais" min={0} max={2} opcoes={ADICIONAIS} escolhidas={extras} aoMudar={setExtras} />
          <Quantidade valor={qtd} aoMudar={setQtd} />
          <Talao
            titulo={tema === 'comida' ? 'Comanda' : 'Pedido'}
            numero={43}
            negocio={tema === 'comida' ? 'Chapa Quente' : 'Bella Moda'}
            linhas={[{ texto: `${qtd}× Smash da Chapa`, valor: brl(3200 * qtd).replace('R$ ', ''), detalhes: ['ao ponto, + bacon'] }]}
            total={brl(3200 * qtd)}
          />
        </>
      )}
      {agenda && (
        <CartaoHorario
          dataTexto="sábado, 28/11"
          horaInicio="14:30"
          horaFim="15:20"
          titulo="Agendamento"
          numero={117}
          negocio={tema === 'beleza' ? 'Studio Íris' : 'Barbearia Cais'}
          linhas={[{ texto: 'Corte', valor: '35,00' }, { texto: 'Barba', valor: '25,00' }]}
          totalRotulo="Total no local"
          total="R$ 60,00"
        />
      )}
    </section>
  );
}

export function Demo() {
  return (
    <main>
      {TEMAS.map((t) => (
        <Amostra key={t.id} tema={t.id} titulo={t.titulo} />
      ))}
    </main>
  );
}
