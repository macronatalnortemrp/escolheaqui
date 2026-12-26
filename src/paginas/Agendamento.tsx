// Página pública de agendamento: escolheaqui.com.br/<slug> (barbearia, manicure, salão...)
// Fluxo: serviços → profissional, dia e horário → seus dados → reservado (e envio no WhatsApp).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { buscarDiasFechados, buscarHorarios, reservar, type DadosAgenda, type Horario } from '../lib/api.ts';
import { profissionaisQueFazem } from '../lib/equipe.ts';
import { proximosDias } from '../lib/datas.ts';
import { brl, dataCurta, hora, soDigitos } from '../lib/formatar.ts';
import { linkWhatsApp, mensagemAgendamento, type AgendamentoCriado } from '../lib/whatsapp.ts';
import { mensagemDeErro } from '../lib/supabase.ts';
import { Escolha } from '../componentes/Escolha.tsx';
import { BarraFlutuante } from '../componentes/BarraFlutuante.tsx';
import { CartaoHorario } from '../componentes/Talao.tsx';
import { Capa } from '../componentes/Capa.tsx';
import { FotoAmpliada } from '../componentes/FotoAmpliada.tsx';
import { TelaCartao, FaixaFidelidade, PremioNaConta } from '../componentes/Fidelidade.tsx';
import { descontoDoPremio, unidadeDo } from '../lib/fidelidade.ts';
import { useCartao } from '../lib/useCartao.ts';
import { textosDoNegocio } from '../lib/segmentos.ts';

type Etapa = 'cartao' | 'servicos' | 'horario' | 'dados' | 'reservado';

const CORES_ESMALTE: [string, string][] = [
  ['Nude', '#D8B4A0'], ['Rosa clarinho', '#F2C6CF'], ['Vermelho', '#B0182E'],
  ['Vinho', '#5E1A2C'], ['Branco', '#F7F5F2'], ['Preto', '#1D1A1C'],
];

const Voltar = ({ aoClicar }: { aoClicar: () => void }) => (
  <button type="button" className="voltar" aria-label="Voltar" onClick={aoClicar}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>
);

export function Agendamento({ dados }: { dados: DadosAgenda }) {
  const { negocio, servicos, diasAbertos } = dados;
  const atendeEmCasa = negocio.recursos.domicilio === true;
  const taxaCasa = Number(negocio.recursos.taxa_domicilio_centavos ?? 0);
  const pedeCor = negocio.recursos.cor_esmalte === true;

  const unidade = unidadeDo(negocio);
  const cartao = useCartao(negocio.slug, () => setEtapa('cartao'));
  const [etapa, setEtapa] = useState<Etapa>(cartao.veioDoLink ? 'cartao' : 'servicos');
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [local, setLocal] = useState<'estabelecimento' | 'domicilio'>('estabelecimento');
  const [prof, setProf] = useState<string | null>(null); // null = qualquer um
  const dias = useMemo(() => proximosDias(negocio.fuso, 14), [negocio.fuso]);
  const [dia, setDia] = useState(() => dias.find((d) => diasAbertos.includes(d.semana))?.iso ?? dias[0].iso);
  const [fechados, setFechados] = useState<string[]>([]);
  const [horarios, setHorarios] = useState<Horario[] | null>(null);
  const [escolhido, setEscolhido] = useState<Horario | null>(null);
  const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  const [endereco, setEndereco] = useState('');
  const [obs, setObs] = useState('');
  const [cor, setCor] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [reserva, setReserva] = useState<AgendamentoCriado | null>(null);
  const [ampliada, setAmpliada] = useState<string | null>(null); // id do serviço com a foto aberta
  const fecharFoto = useCallback(() => setAmpliada(null), []);

  const selecionados = servicos.filter((s) => escolhidos.includes(s.id));
  const minutos = selecionados.reduce((t, s) => t + s.duracao_min, 0);
  const taxa = local === 'domicilio' ? taxaCasa : 0;
  const soServicos = selecionados.reduce((t, s) => t + s.preco_centavos, 0);
  const desconto = cartao.premio && cartao.usando ? descontoDoPremio(cartao.premio, soServicos) : 0;
  const total = soServicos - desconto + taxa;
  const qualquer = negocio.tema === 'beleza' ? 'Qualquer uma' : 'Qualquer um';
  // Só aparece quem faz todos os serviços escolhidos
  const profissionais = useMemo(() => profissionaisQueFazem(dados.profissionais, dados.ligacoes, escolhidos),
    [dados.profissionais, dados.ligacoes, escolhidos]);
  const ninguemFaz = escolhidos.length > 0 && profissionais.length === 0;
  const aberto = (d: { iso: string; semana: number }) => diasAbertos.includes(d.semana) && !fechados.includes(d.iso);

  useEffect(() => { if (prof && !profissionais.some((p) => p.id === prof)) setProf(null); }, [prof, profissionais]);

  // Folgas e feriados do negócio todo: o dia aparece fechado
  useEffect(() => {
    let vale = true;
    void buscarDiasFechados(negocio.id, dias[0].iso, dias[dias.length - 1].iso).then((f) => {
      if (!vale) return;
      setFechados(f);
      setDia((atual) => (f.includes(atual) ? dias.find((d) => diasAbertos.includes(d.semana) && !f.includes(d.iso))?.iso ?? atual : atual));
    });
    return () => { vale = false; };
  }, [negocio.id, dias, diasAbertos]);

  // Busca os horários livres no banco sempre que muda dia, profissional ou serviços
  useEffect(() => {
    if (etapa !== 'horario' || escolhidos.length === 0) return;
    let vale = true;
    setHorarios(null);
    setEscolhido(null);
    buscarHorarios(negocio.id, dia, escolhidos, prof)
      .then((h) => vale && setHorarios(h))
      .catch(() => vale && setHorarios([]));
    return () => { vale = false; };
  }, [etapa, dia, prof, escolhidos, negocio.id]);

  // Some com o aviso de erro assim que a pessoa corrige os dados
  useEffect(() => { if (etapa === 'dados') setErro(''); }, [nome, tel, endereco, etapa]);

  const ir = (e: Etapa) => { setErro(''); setEtapa(e); window.scrollTo(0, 0); };

  const alternarServico = (id: string) =>
    setEscolhidos((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  async function confirmar() {
    if (nome.trim().length < 2) return setErro('Digite seu nome.');
    if (soDigitos(tel).length < 10) return setErro('Digite seu WhatsApp com DDD.');
    if (local === 'domicilio' && endereco.trim().length < 6) return setErro('Digite o endereço do atendimento.');
    if (!escolhido) return ir('horario');
    setEnviando(true);
    setErro('');
    try {
      const r = await reservar(negocio.slug, {
        servicos: escolhidos,
        profissional_id: prof,
        inicio: escolhido.slot_inicio,
        local,
        endereco: local === 'domicilio' ? endereco : undefined,
        cor_esmalte: cor ?? undefined,
        observacao: obs || undefined,
        cliente_nome: nome,
        cliente_tel: tel,
        ...cartao.paraEnviar(),
      });
      cartao.recarregar();
      setReserva(r);
      ir('reservado');
    } catch (e) {
      const msg = mensagemDeErro(e as { message?: string });
      setErro(msg);
      cartao.recarregar();
      if (msg.includes('ocupado')) setEtapa('horario');
    } finally {
      setEnviando(false);
    }
  }

  // ------------------------------------------------------------------ telas
  if (etapa === 'cartao') {
    return <TelaCartao estado={cartao} programa={dados.programa} unidade={unidade} fuso={negocio.fuso}
      acao="Marcar horário" aoSair={() => ir('servicos')} />;
  }

  if (etapa === 'servicos') {
    return (
      <div className="pagina">
        <Capa nome={negocio.nome} identidade={dados.identidade} endereco={negocio.endereco} tituloPadrao={textosDoNegocio(negocio.tema, true).frase} />
        <div className="conteudo">
          <FaixaFidelidade programa={dados.programa} cartao={cartao.cartao} unidade={unidade} aoAbrir={() => ir('cartao')} />
          {atendeEmCasa && (
            <div className="alternar" role="group" aria-label="Onde">
              <button type="button" aria-pressed={local === 'estabelecimento'} onClick={() => setLocal('estabelecimento')}>No local</button>
              <button type="button" aria-pressed={local === 'domicilio'} onClick={() => setLocal('domicilio')}>Em casa, + {brl(taxaCasa)}</button>
            </div>
          )}
          <h2 className="titulo secao-titulo">Escolha o serviço</h2>
          <div className="servicos">
            {servicos.length === 0 && <p className="vazio">Os serviços estão sendo cadastrados. Volte daqui a pouco.</p>}
            {servicos.map((s) => {
              const botao = (
                <button key={s.id} type="button" className="servico" aria-pressed={escolhidos.includes(s.id)} onClick={() => alternarServico(s.id)}>
                  <span className="servico-nome">{s.nome}<small>{s.duracao_min} min</small></span>
                  <strong>{brl(s.preco_centavos)}</strong>
                </button>
              );
              if (!s.foto) return botao;
              // Com foto: a miniatura fica por cima do cartão (botão próprio, para não aninhar botões)
              return (
                <div key={s.id} className="servico-com-foto">
                  {botao}
                  <button type="button" className="servico-mini" aria-label={`Ver foto de ${s.nome}`} onClick={() => setAmpliada(s.id)}>
                    <img src={s.foto} alt="" loading="lazy" />
                    <span aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg></span>
                  </button>
                </div>
              );
            })}
          </div>
          {ninguemFaz && <p className="erro" role="alert">Ninguém da equipe faz todos esses serviços juntos. Agende um de cada vez.</p>}
          {!ninguemFaz && profissionais.length === 1 && <p className="aviso-suave">Atendimento com {profissionais[0].nome}.</p>}
        </div>
        {(() => {
          const s = servicos.find((x) => x.id === ampliada);
          return s?.foto ? <FotoAmpliada url={s.foto} titulo={s.nome} detalhe={`${s.duracao_min} min · ${brl(s.preco_centavos)}`} aoFechar={fecharFoto} /> : null;
        })()}
        <BarraFlutuante
          rotulo={escolhidos.length ? `${minutos} min` : 'Escolha um serviço'}
          valor={brl(total)}
          acao="Escolher horário"
          desabilitado={!escolhidos.length || ninguemFaz}
          aoClicar={() => ir('horario')}
        />
      </div>
    );
  }

  if (etapa === 'horario') {
    return (
      <div className="pagina">
        <div className="topo"><Voltar aoClicar={() => ir('servicos')} /><span className="resumo-chip">{selecionados.map((s) => s.nome).join(' + ')}, {minutos} min</span></div>
        <div className="conteudo">
          <h1 className="titulo pagina-titulo">{profissionais.length > 1 ? 'Com quem e quando?' : 'Quando?'}</h1>
          {erro && <p className="erro" role="alert">{erro}</p>}
          {profissionais.length === 1 && <p className="aviso-suave">Atendimento com {profissionais[0].nome}.</p>}
          {profissionais.length > 1 && (
            <div className="faixa" role="group" aria-label="Profissional">
              <Escolha selecionado={prof === null} aoEscolher={() => setProf(null)}>{qualquer}</Escolha>
              {profissionais.map((p) => (
                <Escolha key={p.id} selecionado={prof === p.id} aoEscolher={() => setProf(p.id)}>{p.nome}</Escolha>
              ))}
            </div>
          )}
          <div className="faixa" role="group" aria-label="Dia">
            {dias.map((d) => {
              const fechado = !aberto(d);
              return (
                <button key={d.iso} type="button" className="dia" aria-pressed={dia === d.iso} disabled={fechado}
                  aria-label={fechado ? `${d.rotulo} ${d.numero}, fechado` : undefined} onClick={() => setDia(d.iso)}>
                  <span>{d.rotulo}</span><strong>{d.numero}</strong>
                </button>
              );
            })}
          </div>
          <div className="bloco">
            <span className="rotulo">Horários livres</span>
            {horarios === null && <p className="aviso-suave">Buscando horários…</p>}
            {horarios?.length === 0 && <p className="vazio">Nenhum horário livre neste dia. Tente outro dia{profissionais.length > 1 ? ' ou outra pessoa' : ''}.</p>}
            {!!horarios?.length && (
              <div className="horarios">
                {horarios.map((h) => (
                  <button key={h.slot_inicio} type="button" className="horario" aria-pressed={escolhido?.slot_inicio === h.slot_inicio} onClick={() => setEscolhido(h)}>
                    {hora(new Date(h.slot_inicio), negocio.fuso)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <BarraFlutuante
          rotulo={escolhido ? `${dataCurta(new Date(escolhido.slot_inicio), negocio.fuso)} com ${escolhido.slot_profissional_nome}` : 'Escolha um horário'}
          valor={escolhido ? `${hora(new Date(escolhido.slot_inicio), negocio.fuso)} às ${hora(new Date(escolhido.slot_fim), negocio.fuso)}` : ''}
          acao="Continuar"
          desabilitado={!escolhido}
          aoClicar={() => ir('dados')}
        />
      </div>
    );
  }

  if (etapa === 'dados' && escolhido) {
    const inicio = new Date(escolhido.slot_inicio);
    return (
      <div className="pagina">
        <div className="topo"><Voltar aoClicar={() => ir('horario')} /></div>
        <form className="conteudo" onSubmit={(e) => { e.preventDefault(); confirmar(); }}>
          <h1 className="titulo pagina-titulo">Confira seu horário</h1>
          <CartaoHorario
            dataTexto={dataCurta(inicio, negocio.fuso)}
            horaInicio={hora(inicio, negocio.fuso)}
            horaFim={hora(new Date(escolhido.slot_fim), negocio.fuso)}
            titulo="Agendamento"
            negocio={`com ${escolhido.slot_profissional_nome}`}
            linhas={[
              ...selecionados.map((s) => ({ texto: s.nome, valor: brl(s.preco_centavos).replace('R$ ', '') })),
              ...(taxa ? [{ texto: 'Atendimento em casa', valor: brl(taxa).replace('R$ ', '') }] : []),
              ...(desconto ? [{ texto: 'Prêmio da fidelidade', valor: `−${brl(desconto).replace('R$ ', '')}` }] : []),
            ]}
            totalRotulo="Total no local"
            total={brl(total)}
          />
          {cartao.premio && <PremioNaConta premio={cartao.premio} usando={cartao.usando} fuso={negocio.fuso} aoMudar={(v) => { setErro(''); cartao.setUsando(v); }} />}
          {local === 'domicilio' && (
            <label className="campo">Endereço do atendimento
              <input value={endereco} onChange={(e) => setEndereco(e.target.value)} autoComplete="street-address" placeholder="Rua, número, apartamento, bairro" />
            </label>
          )}
          <div className="duas">
            <label className="campo">Seu nome<input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" /></label>
            <label className="campo">WhatsApp<input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(84) 99999-0000" /></label>
          </div>
          {pedeCor && (
            <fieldset className="grupo">
              <legend className="rotulo">Já sabe a cor? (opcional)</legend>
              <div className="cores">
                {CORES_ESMALTE.map(([n, h]) => (
                  <button key={n} type="button" className="cor" aria-label={n} aria-pressed={cor === n} onClick={() => setCor(cor === n ? null : n)}>
                    <span style={{ background: h }} />
                  </button>
                ))}
              </div>
              {cor && <span className="aviso-suave">Escolhida: {cor}</span>}
            </fieldset>
          )}
          <label className="campo">Algum pedido? (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} /></label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Reservando…' : 'Reservar horário'}</button>
          <p className="aviso-suave centro">O horário fica guardado assim que você reservar.</p>
        </form>
      </div>
    );
  }

  if (etapa === 'reservado' && reserva) {
    const texto = mensagemAgendamento(reserva, { nome, telefone: tel, endereco, observacao: obs, corEsmalte: cor ?? undefined });
    const inicio = new Date(reserva.inicio);
    return (
      <div className="pagina reservado">
        <div className="conteudo">
          <h1 className="titulo pagina-titulo">Horário reservado</h1>
          <p className="texto-claro">Falta um passo: envie a confirmação para {negocio.nome} no WhatsApp.</p>
          <div className="papel-inclinado">
            <CartaoHorario
              dataTexto={dataCurta(inicio, negocio.fuso)}
              horaInicio={hora(inicio, negocio.fuso)}
              horaFim={hora(new Date(reserva.fim), negocio.fuso)}
              titulo="Agendamento"
              numero={reserva.numero}
              negocio={`com ${reserva.profissional}`}
              linhas={[
                ...reserva.servicos.map((s) => ({ texto: s.nome, valor: brl(s.preco_centavos).replace('R$ ', '') })),
                ...(reserva.taxa_deslocamento_centavos
                  ? [{ texto: 'Atendimento em casa', valor: brl(reserva.taxa_deslocamento_centavos).replace('R$ ', '') }]
                  : []),
                ...(reserva.desconto_centavos ? [{ texto: 'Prêmio da fidelidade', valor: `−${brl(reserva.desconto_centavos).replace('R$ ', '')}` }] : []),
              ]}
              totalRotulo="Total no local"
              total={brl(reserva.valor_centavos)}
            />
          </div>
          <a className="botao whatsapp" href={linkWhatsApp(negocio.whatsapp, texto)} target="_blank" rel="noopener">
            Enviar confirmação no WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return null;
}
