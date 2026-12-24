// Peças do programa de fidelidade na página do cliente: a faixa com quanto falta, o cartão de carimbos e o prêmio na conta.
import { brl, dataCurta } from '../lib/formatar.ts';
import {
  frasePrograma, limitePremio, premioDoPrograma, textoFalta, tituloPremio,
  type Cartao, type Premio, type Programa, type Unidade,
} from '../lib/fidelidade.ts';
import type { EstadoCartao } from '../lib/useCartao.ts';


/** Traços de progresso (um por carimbo) */
export function Progresso({ feitos, meta }: { feitos: number; meta: number }) {
  return (
    <span className="progresso-fiel" role="img" aria-label={`${Math.min(feitos, meta)} de ${meta}`}>
      {Array.from({ length: meta }, (_, i) => <i key={i} className={i < feitos ? 'ok' : undefined} />)}
    </span>
  );
}

const validade = (p: Premio, fuso: string) =>
  `Vale até ${new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(p.vence_em))}`;

/** Na abertura da página: quanto falta, o prêmio pronto ou, para quem ainda não tem cartão, a regra */
export function FaixaFidelidade({ programa, cartao, unidade, aoAbrir }: {
  programa: Programa | null; cartao: Cartao | null; unidade: Unidade; aoAbrir: () => void;
}) {
  const premio = cartao?.premios[0];
  if (cartao && (premio || programa)) {
    return (
      <button type="button" className="faixa-fiel" onClick={aoAbrir}>
        <span className="faixa-fiel-texto">
          <strong>{premio ? tituloPremio(premio) : textoFalta(cartao.feitos, programa!.meta, unidade)}</strong>
          <span>{premio ? 'Seu prêmio está pronto para usar' : `para ganhar: ${tituloPremio(premioDoPrograma(programa!))}`}</span>
          {!premio && <Progresso feitos={cartao.feitos} meta={programa!.meta} />}
        </span>
        <span className="faixa-fiel-link">Ver cartão</span>
      </button>
    );
  }
  if (!programa) return null;
  return (
    <div className="faixa-fiel">
      <span className="faixa-fiel-texto">
        <strong>Cartão fidelidade</strong>
        <span>{frasePrograma(programa, unidade)}. Seu cartão chega pelo WhatsApp depois {unidade.feminino ? 'da primeira' : 'do primeiro'} {unidade.um}.</span>
      </span>
    </div>
  );
}

function comoConta(p: Programa, u: Unidade): string {
  if (u.um === 'visita') return p.servicos.length ? 'Conta depois que o atendimento é confirmado, nos serviços que participam.' : 'Conta depois que o atendimento é confirmado.';
  const minimo = p.minimo_centavos ? ` a partir de ${brl(p.minimo_centavos)}, sem a taxa de entrega` : '';
  return u.feminino ? `Contam as compras entregues${minimo}.` : `Contam os pedidos entregues${minimo}.`;
}

/** O cartão de carimbos, com os prêmios prontos e as últimas visitas */
export function CartaoFidelidade({ programa, cartao, unidade, fuso }: {
  programa: Programa | null; cartao: Cartao; unidade: Unidade; fuso: string;
}) {
  const regra = programa && premioDoPrograma(programa);
  return (
    <>
      {cartao.premios.map((p) => (
        <div key={p.id} className="premio-fiel">
          <strong>{tituloPremio(p)}</strong>
          <span>{[limitePremio(p), validade(p, fuso)].filter(Boolean).join('. ').replace(/^a/, 'A')}</span>
        </div>
      ))}
      {programa && regra && (
        <section className="cartao-fiel" aria-label="Cartão fidelidade">
          <div className="cartao-fiel-topo"><span>Cartão fidelidade</span><span>{cartao.nome}</span></div>
          <h1 className="titulo cartao-fiel-falta">{textoFalta(cartao.feitos, programa.meta, unidade)}</h1>
          <ol className="carimbos" aria-label={`${Math.min(cartao.feitos, programa.meta)} de ${programa.meta} carimbos`}>
            {Array.from({ length: programa.meta }, (_, i) => (
              <li key={i} className={i < cartao.feitos ? 'ok' : undefined}>
                {i < cartao.feitos
                  ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 13l5 5 9-11" /></svg>
                  : i + 1}
              </li>
            ))}
          </ol>
          <div className="cartao-fiel-premio">
            <strong>{tituloPremio(regra)}</strong>
            <span>{[`quando completar ${programa.meta} ${unidade.varios}`, limitePremio(regra)].filter(Boolean).join(', ')}</span>
          </div>
          <p>{comoConta(programa, unidade)}</p>
        </section>
      )}
      {cartao.historico.length > 0 && (
        <ul className="historico-fiel">
          {cartao.historico.map((h, i) => <li key={i}><span>{h.descricao}</span><span>{dataCurta(new Date(h.quando), fuso)}</span></li>)}
        </ul>
      )}
    </>
  );
}

/** Na conferência do horário ou do pedido: o prêmio já vem aplicado e pode ser guardado para depois */
export function PremioNaConta({ premio, usando, fuso, aoMudar }: { premio: Premio; usando: boolean; fuso: string; aoMudar: (usar: boolean) => void }) {
  return (
    <div className={`premio-fiel${usando ? '' : ' guardado'}`}>
      <strong>{tituloPremio(premio)}</strong>
      <span>{usando ? 'Desconto aplicado' : 'Guardado para depois'}. {validade(premio, fuso)}.</span>
      <button type="button" onClick={() => aoMudar(!usando)}>{usando ? 'Guardar para depois' : 'Usar agora'}</button>
    </div>
  );
}

/** A tela do cartão: abre pelo link do WhatsApp ou pela faixa da página */
export function TelaCartao({ estado, programa, unidade, fuso, acao, aoSair }: {
  estado: EstadoCartao; programa: Programa | null; unidade: Unidade; fuso: string; acao: string; aoSair: () => void;
}) {
  const { cartao, situacao } = estado;
  return (
    <div className="pagina">
      <div className="topo">
        <button type="button" className="voltar" aria-label="Voltar" onClick={aoSair}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
      </div>
      <div className="conteudo">
        {situacao === 'carregando' && <p className="aviso-suave">Abrindo seu cartão…</p>}
        {situacao === 'erro' && <p className="erro" role="alert">Não foi possível abrir o cartão. Confira a internet e abra o link de novo.</p>}
        {situacao === 'nenhum' && <p className="vazio">Este link de cartão não vale mais. Peça um novo pelo WhatsApp.</p>}
        {cartao && !programa && !cartao.premios.length && <p className="vazio">O programa de fidelidade está pausado. Seus carimbos ficam guardados.</p>}
        {cartao && <CartaoFidelidade programa={programa} cartao={cartao} unidade={unidade} fuso={fuso} />}
        <button type="button" className="botao" onClick={aoSair}>{acao}</button>
      </div>
    </div>
  );
}
