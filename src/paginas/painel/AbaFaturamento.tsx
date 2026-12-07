// Faturamento: quanto entrou no período, quanto ainda vai entrar e como o negócio está indo.
// Conta como realizado todo horário que já passou (menos cancelados e faltas) e os atendimentos avulsos.
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl } from '../../lib/formatar.ts';
import { hojeNoFuso } from '../../lib/datas.ts';
import {
  NOMES_PERIODO, NOME_DIA_ISO, calcularPeriodo, rotuloDoPonto, somarDias, variacao, type Periodo, type TipoPeriodo,
} from '../../lib/periodos.ts';
import { GraficoFaturamento } from '../../componentes/GraficoFaturamento.tsx';
import type { PropsTela } from './tipos.ts';

interface Resumo {
  faturado: number; faturado_anterior: number; atendimentos: number; atendimentos_anterior: number;
  a_receber: number; horarios_a_receber: number; faltas: number; cancelados: number; avulsos: number;
  clientes: number; clientes_voltaram: number;
}
interface Dados {
  resumo: Resumo;
  serie: { i: number; inicio: string; atual: number; anterior: number; atendimentos: number }[];
  servicos: { nome: string; quantidade: number; valor: number }[];
  dias_semana: { dia: number; atendimentos: number; valor: number }[];
  horas: { hora: number; atendimentos: number }[];
  profissionais: { nome: string; atendimentos: number; valor: number }[];
}

export const ANTERIOR: Record<TipoPeriodo, string> = { hoje: 'ontem', semana: 'os 7 dias antes', mes: 'o mês passado', ano: 'o ano passado', periodo: 'o período anterior' };

export function Barras({ itens }: { itens: { nome: string; valor: number; texto: string }[] }) {
  const max = Math.max(...itens.map((i) => i.valor), 1);
  return (
    <ul className="pp-barras">
      {itens.map((i) => (
        <li key={i.nome}>
          <span className="nome">{i.nome}</span>
          <span className="trilho"><span style={{ width: `${Math.max(2, (i.valor / max) * 100)}%` }} /></span>
          <span className="valor">{i.texto}</span>
        </li>
      ))}
    </ul>
  );
}

export function AbaFaturamento({ negocio }: PropsTela) {
  const hoje = hojeNoFuso(negocio.fuso);
  const [tipo, setTipo] = useState<TipoPeriodo>('mes');
  const [escolhido, setEscolhido] = useState({ inicio: somarDias(hoje, -29), fim: hoje });
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const periodo: Periodo = calcularPeriodo(tipo, negocio.fuso, escolhido);

  useEffect(() => {
    let vale = true;
    setDados(null); setErro('');
    void supabase.rpc('faturamento', { p_negocio: negocio.id, p_inicio: periodo.inicio, p_fim: periodo.fim, p_agrupar: periodo.agrupar })
      .then(({ data, error }) => {
        if (!vale) return;
        if (error || !data) setErro('Não foi possível carregar o faturamento. Tente de novo.');
        else setDados(data as Dados);
      });
    return () => { vale = false; };
  }, [negocio.id, periodo.inicio, periodo.fim, periodo.agrupar]);

  const r = dados?.resumo;
  const v = r ? variacao(r.faturado, r.faturado_anterior) : null;
  const ticket = r && r.atendimentos ? r.faturado / r.atendimentos : 0;
  let pontos = (dados?.serie ?? []).map((p) => ({
    rotulo: rotuloDoPonto(periodo.agrupar, p.inicio, periodo.agrupar === 'hora' ? p.i : 0),
    atual: p.atual, anterior: p.anterior, atendimentos: p.atendimentos,
  }));
  if (periodo.agrupar === 'hora') {
    // Mostra só a faixa do dia com movimento (ou o horário comercial)
    const comDado = (dados?.serie ?? []).filter((p) => p.atual || p.anterior).map((p) => p.i);
    const ini = Math.min(8, ...comDado), fim = Math.max(19, ...comDado);
    pontos = pontos.slice(ini, fim + 1);
  }
  const vazio = r && r.atendimentos === 0 && r.horarios_a_receber === 0 && r.faltas === 0;

  return (
    <>
      <h1 className="titulo pp-titulo">Faturamento</h1>
      <div className="pp-segmentado" role="group" aria-label="Período">
        {(Object.keys(NOMES_PERIODO) as TipoPeriodo[]).map((t) => (
          <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)}>{NOMES_PERIODO[t]}</button>
        ))}
      </div>
      {tipo === 'periodo' && (
        <div className="duas">
          <label className="campo">De<input type="date" value={escolhido.inicio} max={escolhido.fim} onChange={(e) => e.target.value && setEscolhido((x) => ({ ...x, inicio: e.target.value }))} /></label>
          <label className="campo">Até<input type="date" value={escolhido.fim} min={escolhido.inicio} onChange={(e) => e.target.value && setEscolhido((x) => ({ ...x, fim: e.target.value }))} /></label>
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!dados && !erro && <p className="aviso-suave">Somando…</p>}

      {r && (
        <>
          <div className="pp-numeros">
            <div className="pp-numero principal">
              <span>Faturado</span>
              <strong>{brl(r.faturado)}</strong>
              <small className={v === null ? '' : v >= 0 ? 'sobe' : 'desce'}>
                {v === null ? `Sem base para comparar com ${ANTERIOR[tipo]}` : `${v >= 0 ? '+' : ''}${v}% que ${ANTERIOR[tipo]}`}
              </small>
            </div>
            <div className="pp-numero">
              <span>A receber</span>
              <strong>{brl(r.a_receber)}</strong>
              <small>{r.horarios_a_receber === 1 ? '1 horário marcado' : `${r.horarios_a_receber} horários marcados`}</small>
            </div>
            <div className="pp-numero">
              <span>Atendimentos</span>
              <strong>{r.atendimentos}</strong>
              <small>{r.atendimentos ? `ticket médio ${brl(ticket)}` : 'nenhum ainda'}</small>
            </div>
            <div className="pp-numero">
              <span>Clientes que voltaram</span>
              <strong>{r.clientes_voltaram}</strong>
              <small>de {r.clientes} {r.clientes === 1 ? 'cliente' : 'clientes'}</small>
            </div>
            <div className="pp-numero">
              <span>Faltas</span>
              <strong>{r.faltas}</strong>
              <small>{r.cancelados === 1 ? '1 cancelamento' : `${r.cancelados} cancelamentos`}</small>
            </div>
            {r.avulsos > 0 && (
              <div className="pp-numero">
                <span>Avulsos</span>
                <strong>{r.avulsos}</strong>
                <small>atendimentos sem agendar</small>
              </div>
            )}
          </div>

          {vazio ? (
            <p className="vazio">Ainda não há atendimentos neste período. Quando os horários passarem, eles entram aqui sozinhos.</p>
          ) : (
            <>
              <section className="pp-cartao">
                <h2 className="pp-subtitulo">{periodo.agrupar === 'hora' ? 'Faturamento por horário' : periodo.agrupar === 'mes' ? 'Faturamento por mês' : periodo.agrupar === 'semana' ? 'Faturamento por semana' : 'Faturamento por dia'}</h2>
                <GraficoFaturamento pontos={pontos} comparar={periodo.agrupar !== 'hora' || r.faturado_anterior > 0} />
              </section>

              {dados!.servicos.length > 0 && (
                <section className="pp-cartao">
                  <h2 className="pp-subtitulo">Serviços que mais faturaram</h2>
                  <Barras itens={dados!.servicos.map((s) => ({ nome: s.nome, valor: s.valor, texto: `${brl(s.valor)} · ${s.quantidade}×` }))} />
                </section>
              )}

              <div className="pp-lado-a-lado">
                {dados!.dias_semana.length > 0 && (
                  <section className="pp-cartao">
                    <h2 className="pp-subtitulo">Dias mais cheios</h2>
                    <Barras itens={[...dados!.dias_semana].sort((a, b) => b.atendimentos - a.atendimentos)
                      .map((d) => ({ nome: NOME_DIA_ISO[d.dia], valor: d.atendimentos, texto: String(d.atendimentos) }))} />
                  </section>
                )}
                {dados!.horas.length > 0 && (
                  <section className="pp-cartao">
                    <h2 className="pp-subtitulo">Horários mais procurados</h2>
                    <Barras itens={[...dados!.horas].sort((a, b) => b.atendimentos - a.atendimentos).slice(0, 6)
                      .map((h) => ({ nome: `${h.hora}h`, valor: h.atendimentos, texto: String(h.atendimentos) }))} />
                  </section>
                )}
              </div>

              {dados!.profissionais.length > 1 && (
                <section className="pp-cartao">
                  <h2 className="pp-subtitulo">Por profissional</h2>
                  <Barras itens={dados!.profissionais.map((p) => ({ nome: p.nome, valor: p.valor, texto: `${brl(p.valor)} · ${p.atendimentos}` }))} />
                </section>
              )}
            </>
          )}
          <p className="aviso-suave">Conta todo horário que já passou, menos os cancelados e os marcados como "Cliente faltou", e os atendimentos avulsos. Para corrigir um valor, use "Ajustar valor" na agenda.</p>
        </>
      )}
    </>
  );
}
