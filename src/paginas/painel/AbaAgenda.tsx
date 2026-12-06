// Agenda do dia: confirmar, cancelar, avisar o cliente no WhatsApp.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { proximosDias, hojeNoFuso, lerPeriodo } from '../../lib/datas.ts';
import { brl, dataCurta, hora, telefoneBonito } from '../../lib/formatar.ts';
import { linkWhatsApp } from '../../lib/whatsapp.ts';
import type { NegocioPainel } from './tipos.ts';

interface Agendamento {
  id: string;
  numero: number;
  periodo: string;
  servicos: { nome: string }[];
  valor_centavos: number;
  local: 'estabelecimento' | 'domicilio';
  endereco: string | null;
  cor_esmalte: string | null;
  observacao: string | null;
  cliente_nome: string;
  cliente_tel: string;
  status: 'pendente' | 'confirmado' | 'concluido' | 'cancelado';
  profissionais: { nome: string } | null;
}

const STATUS = {
  pendente: 'Esperando confirmação',
  confirmado: 'Confirmado',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
} as const;

export function AbaAgenda({ negocio }: { negocio: NegocioPainel }) {
  const [agenda, setAgenda] = useState<Agendamento[] | null>(null);
  const [dia, setDia] = useState(() => hojeNoFuso(negocio.fuso));
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const dias = useMemo(() => proximosDias(negocio.fuso, 14), [negocio.fuso]);

  const carregar = useCallback(async () => {
    const inicio = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
    const fim = new Date(Date.now() + 16 * 24 * 3600 * 1000).toISOString();
    const { data, error } = await supabase
      .from('agendamentos')
      .select('id, numero, periodo, servicos, valor_centavos, local, endereco, cor_esmalte, observacao, cliente_nome, cliente_tel, status, profissionais(nome)')
      .eq('negocio_id', negocio.id)
      .neq('status', 'cancelado')
      .overlaps('periodo', `[${inicio},${fim})`)
      .order('periodo');
    if (error) return setErro('Não foi possível carregar a agenda.');
    setAgenda((data ?? []) as unknown as Agendamento[]);
  }, [negocio.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function mudarStatus(a: Agendamento, status: Agendamento['status']) {
    setErro('');
    const { error } = await supabase.from('agendamentos').update({ status }).eq('id', a.id);
    if (error) return setErro('Não foi possível atualizar. Tente de novo.');
    setCancelando(null);
    void carregar();
  }

  const noDia = (iso: string) => (agenda ?? []).filter((a) => hojeNoFuso(negocio.fuso, lerPeriodo(a.periodo)[0]) === iso);
  const doDia = noDia(dia);
  const pendentes = (agenda ?? []).filter((a) => a.status === 'pendente' && lerPeriodo(a.periodo)[1] > new Date()).length;

  return (
    <>
      <h1 className="titulo pp-titulo">Agenda</h1>
      {pendentes > 0 && (
        <p className="pp-alerta">{pendentes === 1 ? '1 horário esperando' : `${pendentes} horários esperando`} sua confirmação.</p>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="faixa" role="group" aria-label="Dia">
        {dias.map((d) => (
          <button key={d.iso} type="button" className="dia" aria-pressed={dia === d.iso} onClick={() => setDia(d.iso)}>
            <span>{d.rotulo}</span><strong>{d.numero}</strong>
            <small className="pp-contagem">{noDia(d.iso).length || ''}</small>
          </button>
        ))}
      </div>
      {agenda === null && <p className="aviso-suave">Carregando agenda…</p>}
      {agenda !== null && doDia.length === 0 && <p className="vazio">Nenhum agendamento neste dia.</p>}
      <ul className="pp-lista">
        {doDia.map((a) => {
          const [ini, fim] = lerPeriodo(a.periodo);
          const quando = `${dataCurta(ini, negocio.fuso)} às ${hora(ini, negocio.fuso)}`;
          const msg = a.status === 'pendente' || a.status === 'confirmado'
            ? `Olá, ${a.cliente_nome.split(' ')[0]}! Seu horário em ${negocio.nome} está confirmado: ${quando}. Até lá!`
            : `Olá, ${a.cliente_nome.split(' ')[0]}! Obrigado pela visita em ${negocio.nome}.`;
          return (
            <li key={a.id} className={`pp-item pp-ag ${a.status}`}>
              <div className="pp-item-topo">
                <span className="pp-hora">{hora(ini, negocio.fuso)}<small>até {hora(fim, negocio.fuso)}</small></span>
                <span className="pp-item-nome">{a.cliente_nome}
                  <small>{a.servicos.map((s) => s.nome).join(', ')}{a.profissionais ? ` · com ${a.profissionais.nome}` : ''}</small>
                </span>
                <span className={`pp-chip ${a.status}`}>{STATUS[a.status]}</span>
              </div>
              <dl className="pp-detalhes">
                <dt>WhatsApp</dt><dd>{telefoneBonito(a.cliente_tel)}</dd>
                <dt>Local</dt><dd>{a.local === 'domicilio' ? `Em casa: ${a.endereco ?? ''}` : 'No estabelecimento'}</dd>
                {a.cor_esmalte && <><dt>Esmalte</dt><dd>{a.cor_esmalte}</dd></>}
                {a.observacao && <><dt>Pedido</dt><dd>{a.observacao}</dd></>}
                <dt>Valor</dt><dd>{brl(a.valor_centavos)} · nº {a.numero}</dd>
              </dl>
              <div className="pp-acoes">
                {a.status === 'pendente' && (
                  <button type="button" className="botao" onClick={() => mudarStatus(a, 'confirmado')}>Confirmar</button>
                )}
                <a className="botao whatsapp" href={linkWhatsApp(a.cliente_tel, msg)} target="_blank" rel="noopener">Avisar no WhatsApp</a>
                {a.status !== 'concluido' && fim < new Date() && (
                  <button type="button" className="botao secundario" onClick={() => mudarStatus(a, 'concluido')}>Marcar como atendido</button>
                )}
                {cancelando === a.id ? (
                  <button type="button" className="botao perigo" onClick={() => mudarStatus(a, 'cancelado')}>Sim, cancelar e liberar o horário</button>
                ) : (
                  a.status !== 'concluido' && <button type="button" className="pp-link-botao" onClick={() => setCancelando(a.id)}>Cancelar</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
