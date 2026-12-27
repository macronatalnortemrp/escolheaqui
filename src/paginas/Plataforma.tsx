// /plataforma: painel do administrador (você). Lista os negócios, cria negócio novo e gera convites.
// Negócio desativado (cliente que saiu) some da lista principal e fica no filtro Desativados, com todos os dados.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';
import { sair, useSessao } from '../lib/sessao.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';
import { paraSlug, telefoneBonito } from '../lib/formatar.ts';
import { DIAS_DE_TESTE, dataBr, maisUmMes, situacaoDoPlano, type Situacao, type Status } from '../lib/plano.ts';
import { erroAmigavel, whatsappParaSalvar } from '../lib/painel.ts';
import { ImportarLoja, type LojaImportada } from './ImportarLoja.tsx';

interface LinhaNegocio {
  id: string;
  nome: string;
  slug: string;
  segmento_id: string;
  status: Status;
  vence_em: string | null;
  origem: 'convite' | 'site';
  criado_em: string;
  whatsapp: string;
  desativado_em: string | null;
}

interface Segmento {
  id: string;
  nome: string;
}

interface ConviteGerado {
  negocio: string;
  whatsapp: string;
  token: string;
  /** Loja importada: já dá para ver a página e entrar no painel. */
  pronta?: { id: string; slug: string };
}

// Situações da caixa de seleção. Desativar e reativar têm botão próprio.
const STATUS = { teste: 'Teste grátis', ativo: 'Ativo', suspenso: 'Suspenso' } as const;

type Filtro = 'em-uso' | 'acabando' | 'pausados' | 'desativados';
const VAZIO: Record<Filtro, string> = {
  'em-uso': 'Nenhum negócio em uso.',
  acabando: 'Nenhum teste acabando nos próximos 10 dias.',
  pausados: 'Nenhuma página pausada.',
  desativados: 'Nenhum negócio desativado. Quem sair fica aqui, com todos os dados, para voltar quando quiser.',
};
const ETIQUETA: Record<Situacao['tipo'], string> = { teste: '', acabando: 'pendente', pausada: 'cancelado', ativo: 'concluido', cortesia: 'concluido', vencido: 'pendente', desativado: 'cancelado' };

/** Data do plano em uma frase. */
function prazo(n: LinhaNegocio, tipo: Situacao['tipo']): string {
  if (!n.vence_em) return tipo === 'cortesia' ? 'Grátis, sem vencimento' : '';
  const data = dataBr(n.vence_em);
  if (tipo === 'pausada') return n.status === 'teste' ? `Teste acabou em ${data}` : '';
  if (tipo === 'vencido') return `Venceu em ${data}, a página segue no ar`;
  return tipo === 'ativo' ? `Pago até ${data}` : `Teste até ${data}`;
}

/** Primeira mensagem para o dono, conforme o momento dele. */
function recado(n: LinhaNegocio, tipo: Situacao['tipo']): string {
  if (tipo === 'acabando') return `Olá! Aqui é do Escolhe Aqui. O teste grátis de ${n.nome} está acabando. Quer continuar com a sua página no ar?`;
  if (tipo === 'pausada') return `Olá! Aqui é do Escolhe Aqui. A página de ${n.nome} está pausada, com tudo guardado. Quer voltar ao ar?`;
  return `Olá! Aqui é do Escolhe Aqui. Como está indo a página de ${n.nome}? Posso ajudar em alguma coisa?`;
}

function CartaoConvite({ convite, aoFechar }: { convite: ConviteGerado; aoFechar: () => void }) {
  const link = `${window.location.origin}/convite/${convite.token}`;
  const [copiado, setCopiado] = useState(false);
  const texto = `Olá! Seu acesso ao Escolhe Aqui está pronto. Toque no link para criar sua senha e entrar no painel de ${convite.negocio}:\n${link}\n\nO link vale por 7 dias.`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <section className="pp-cartao pp-convite" aria-label="Convite gerado">
      {convite.pronta && (
        <>
          <h2 className="pp-subtitulo">{convite.negocio} está montada</h2>
          <div className="pp-acoes">
            <a className="botao" href={`/${convite.pronta.slug}`} target="_blank" rel="noopener">Ver a página</a>
            <a className="botao secundario" href={`/painel?negocio=${convite.pronta.id}`}>Entrar como dono</a>
          </div>
        </>
      )}
      <h2 className="pp-subtitulo">Convite de {convite.negocio}</h2>
      <p className="aviso-suave">Mande este link para o dono. Ele cria a senha e já entra no painel. Vale por 7 dias e só pode ser usado uma vez.</p>
      <code className="pp-link">{link}</code>
      <div className="pp-acoes">
        <button type="button" className="botao secundario" onClick={copiar}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
        <a className="botao whatsapp" href={linkWhatsApp(convite.whatsapp, texto)} target="_blank" rel="noopener">Mandar no WhatsApp do dono</a>
      </div>
      <button type="button" className="pp-link-botao" onClick={aoFechar}>Fechar</button>
    </section>
  );
}

interface LinkSenha { negocio: string; whatsapp: string; email: string; link: string }

// Dono que esqueceu a senha: o link abre a tela de senha nova. Vale por pouco tempo e só uma vez.
function CartaoSenha({ dados, aoFechar }: { dados: LinkSenha; aoFechar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Olá! Aqui está o link para criar uma senha nova no Escolhe Aqui (${dados.negocio}). Toque nele, escolha a senha e você já entra no painel:\n${dados.link}\n\nO link vale por 1 hora e só funciona uma vez. Seu e-mail de acesso é ${dados.email}.`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(dados.link); setCopiado(true); } catch { setCopiado(false); }
  };
  return (
    <section className="pp-cartao pp-convite" aria-label="Link de senha nova">
      <h2 className="pp-subtitulo">Senha nova para {dados.negocio}</h2>
      <p className="aviso-suave">Mande este link para o dono ({dados.email}). Vale por 1 hora e só funciona uma vez.</p>
      <code className="pp-link">{dados.link}</code>
      <div className="pp-acoes">
        <button type="button" className="botao secundario" onClick={copiar}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
        <a className="botao whatsapp" href={linkWhatsApp(dados.whatsapp, texto)} target="_blank" rel="noopener">Mandar no WhatsApp do dono</a>
      </div>
      <button type="button" className="pp-link-botao" onClick={aoFechar}>Fechar</button>
    </section>
  );
}

// Seu WhatsApp de suporte: é para onde vai o botão "Pedir troca do link" no painel dos donos.
function Suporte() {
  const [whats, setWhats] = useState('');
  const [estado, setEstado] = useState<'' | 'salvo' | 'erro' | 'invalido'>('');
  useEffect(() => {
    void supabase.from('plataforma_config').select('whatsapp_suporte').maybeSingle().then(({ data }) => {
      const w = (data as { whatsapp_suporte: string | null } | null)?.whatsapp_suporte;
      if (w) setWhats(telefoneBonito(w));
    });
  }, []);
  async function salvar(e: FormEvent) {
    e.preventDefault();
    const numero = whatsappParaSalvar(whats);
    if (!numero) return setEstado('invalido');
    const { error } = await supabase.from('plataforma_config').update({ whatsapp_suporte: numero }).eq('id', true);
    setEstado(error ? 'erro' : 'salvo');
  }
  return (
    <form className="pp-cartao" onSubmit={salvar}>
      <h2 className="pp-subtitulo">Seu WhatsApp de suporte</h2>
      <p className="aviso-suave">Os donos usam este número para pedir troca de link e tirar dúvidas.</p>
      <div className="pp-linha-form">
        <label className="campo">WhatsApp
          <input value={whats} onChange={(e) => { setWhats(e.target.value); setEstado(''); }} inputMode="tel" placeholder="84 99999-0000" required />
        </label>
        <button type="submit" className="botao secundario">Salvar</button>
      </div>
      {estado === 'salvo' && <p className="pp-ok" role="status">Número salvo.</p>}
      {estado === 'invalido' && <p className="erro" role="alert">WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.</p>}
      {estado === 'erro' && <p className="erro" role="alert">Não foi possível salvar. Tente de novo.</p>}
    </form>
  );
}

export function Plataforma() {
  const sessao = useSessao();
  const [negocios, setNegocios] = useState<LinhaNegocio[] | null>(null);
  const [segmentos, setSegmentos] = useState<Segmento[]>([]);
  const [convite, setConvite] = useState<ConviteGerado | null>(null);
  const [nome, setNome] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditado, setSlugEditado] = useState(false);
  const [whats, setWhats] = useState('');
  const [segmento, setSegmento] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('em-uso');
  const [desativando, setDesativando] = useState<string | null>(null);
  const [linkSenha, setLinkSenha] = useState<LinkSenha | null>(null);
  const [gerandoSenha, setGerandoSenha] = useState<string | null>(null);

  async function gerarLinkSenha(n: LinhaNegocio) {
    setErro(''); setGerandoSenha(n.id);
    const { data, error } = await supabase.functions.invoke('senha', {
      body: { negocio_id: n.id, voltar_para: `${window.location.origin}/nova-senha` },
    });
    setGerandoSenha(null);
    const r = data as { ok: boolean; erro?: string; email?: string; link?: string } | null;
    if (error || !r?.ok || !r.link || !r.email) {
      return setErro(r?.erro === 'SEM_DONO' ? `${n.nome} ainda não tem dono cadastrado. Mande um convite.` : 'Não foi possível gerar o link de senha nova. Tente de novo.');
    }
    setLinkSenha({ negocio: n.nome, whatsapp: n.whatsapp, email: r.email, link: r.link });
    window.scrollTo(0, 0);
  }

  const carregar = useCallback(async () => {
    const [n, s] = await Promise.all([
      supabase.from('negocios').select('id, nome, slug, segmento_id, status, vence_em, origem, criado_em, whatsapp, desativado_em').order('criado_em', { ascending: false }),
      supabase.from('segmentos').select('id, nome').order('nome'),
    ]);
    setNegocios((n.data ?? []) as LinhaNegocio[]);
    setSegmentos((s.data ?? []) as Segmento[]);
  }, []);

  useEffect(() => {
    if (sessao.carregando) return;
    if (!sessao.usuario) window.location.assign('/entrar?voltar=/plataforma');
    else if (sessao.ehAdmin) void carregar();
  }, [sessao, carregar]);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (!segmento) return setErro('Escolha o segmento.');
    setSalvando(true);
    const { data, error } = await supabase.rpc('criar_negocio', {
      p_nome: nome.trim(), p_slug: slug, p_whatsapp: whats, p_segmento: segmento,
    });
    setSalvando(false);
    if (error) return setErro(erroAmigavel(error.message));
    const r = data as { negocio_id: string; convite: string };
    const digitos = whats.replace(/\D/g, '');
    setConvite({ negocio: nome.trim(), whatsapp: digitos.startsWith('55') ? digitos : `55${digitos}`, token: r.convite });
    setNome(''); setSlug(''); setSlugEditado(false); setWhats(''); setSegmento('');
    void carregar();
  }

  function lojaImportada(l: LojaImportada) {
    setConvite({ negocio: l.nome, whatsapp: l.whatsapp, token: l.convite, pronta: { id: l.id, slug: l.slug } });
    window.scrollTo(0, 0);
    void carregar();
  }

  async function novoConvite(n: LinhaNegocio) {
    const { data, error } = await supabase.from('convites').insert({ negocio_id: n.id }).select('token').single();
    if (error || !data) return setErro('Não foi possível gerar o convite.');
    setConvite({ negocio: n.nome, whatsapp: n.whatsapp, token: (data as { token: string }).token });
    window.scrollTo(0, 0);
  }

  async function mudarStatus(n: LinhaNegocio, status: LinhaNegocio['status']) {
    const { error } = await supabase.from('negocios').update({ status }).eq('id', n.id);
    if (error) return setErro('Não foi possível mudar a situação. Tente de novo.');
    setDesativando(null);
    void carregar();
  }

  // Recebeu o pagamento: põe no ar por mais um mês. Quem já paga ganha o mês a partir do vencimento atual.
  async function receberMes(n: LinhaNegocio) {
    setErro('');
    const { error } = await supabase.from('negocios')
      .update({ status: 'ativo', vence_em: maisUmMes(n.status === 'ativo' ? n.vence_em : null) }).eq('id', n.id);
    if (error) return setErro('Não foi possível ativar o plano. Tente de novo.');
    void carregar();
  }

  const desativados = (negocios ?? []).filter((n) => n.status === 'desativado');
  const emUso = (negocios ?? []).filter((n) => n.status !== 'desativado');
  const doTipo = (t: Situacao['tipo']) => emUso.filter((n) => situacaoDoPlano(n).tipo === t);
  const grupos: Record<Filtro, LinhaNegocio[]> = { 'em-uso': emUso, acabando: doTipo('acabando'), pausados: doTipo('pausada'), desativados };
  const lista = grupos[filtro];

  if (sessao.carregando || !sessao.usuario) return <div className="pp pp-centro"><p className="aviso-suave">Carregando…</p></div>;
  if (!sessao.ehAdmin) {
    return (
      <div className="pp pp-centro">
        <div className="pp-cartao">
          <h1 className="titulo pp-titulo">Área do administrador</h1>
          <p className="aviso-suave">A sua conta não é administradora da plataforma.</p>
          <a className="botao" href="/painel">Ir para o meu painel</a>
        </div>
      </div>
    );
  }

  return (
    <div className="pp">
      <header className="pp-topo">
        <span className="pp-marca">Escolhe Aqui · Plataforma</span>
        <button type="button" className="pp-link-botao" onClick={sair}>Sair</button>
      </header>
      <main className="pp-conteudo">
        {convite && <CartaoConvite convite={convite} aoFechar={() => setConvite(null)} />}
        {linkSenha && <CartaoSenha dados={linkSenha} aoFechar={() => setLinkSenha(null)} />}

        <form className="pp-cartao" onSubmit={criar}>
          <h2 className="pp-subtitulo">Novo negócio</h2>
          <label className="campo">Nome do negócio
            <input value={nome} onChange={(e) => { setNome(e.target.value); if (!slugEditado) setSlug(paraSlug(e.target.value)); }} required />
          </label>
          <label className="campo">Link da página
            <span className="pp-prefixo"><span>{window.location.host}/</span>
              <input value={slug} onChange={(e) => { setSlug(paraSlug(e.target.value)); setSlugEditado(true); }} required minLength={3} />
            </span>
          </label>
          <div className="duas">
            <label className="campo">WhatsApp do dono
              <input value={whats} onChange={(e) => setWhats(e.target.value)} inputMode="tel" placeholder="84 99999-0000" required />
            </label>
            <label className="campo">Segmento
              <select value={segmento} onChange={(e) => setSegmento(e.target.value)} required>
                <option value="">Escolha</option>
                {segmentos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
          </div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Criando…' : 'Criar negócio e gerar convite'}</button>
          <p className="aviso-suave">O negócio começa em teste grátis por {DIAS_DE_TESTE} dias, já com os serviços modelo do segmento.</p>
        </form>

        <ImportarLoja aoCriar={lojaImportada} />

        <section className="pp-cartao">
          <h2 className="pp-subtitulo">Negócios</h2>
          <div className="pp-segmentado" role="group" aria-label="Quais negócios">
            {([['em-uso', 'Em uso'], ['acabando', 'Acabando'], ['pausados', 'Pausados'], ['desativados', 'Desativados']] as [Filtro, string][]).map(([id, rotulo]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{rotulo} ({grupos[id].length})</button>
            ))}
          </div>
          {negocios === null && <p className="aviso-suave">Carregando…</p>}
          {negocios !== null && lista.length === 0 && (
            <p className="vazio">{VAZIO[filtro]}</p>
          )}
          <ul className="pp-lista">
            {lista.map((n) => n.status === 'desativado' ? (
              <li key={n.id} className="pp-item pp-desativado">
                <div className="pp-item-topo">
                  <span className="pp-item-nome">{n.nome}<small>/{n.slug} · {segmentos.find((s) => s.id === n.segmento_id)?.nome ?? n.segmento_id} · {telefoneBonito(n.whatsapp)}</small></span>
                  <span className="pp-chip cancelado">Desativado</span>
                </div>
                <span className="aviso-suave">{n.desativado_em ? `Desativado em ${dataBr(n.desativado_em)}. ` : ''}A página está fora do ar; os dados continuam guardados.</span>
                <div className="pp-acoes">
                  <button type="button" className="botao" onClick={() => mudarStatus(n, 'ativo')}>Reativar</button>
                  <a className="pp-acao" href={`/painel?negocio=${n.id}`}>Entrar como dono</a>
                </div>
              </li>
            ) : (
              <li key={n.id} className="pp-item">
                <div className="pp-item-topo">
                  <span className="pp-item-nome">{n.nome}<small>/{n.slug} · {segmentos.find((s) => s.id === n.segmento_id)?.nome ?? n.segmento_id} · {telefoneBonito(n.whatsapp)}</small></span>
                  <span className={`pp-chip ${ETIQUETA[situacaoDoPlano(n).tipo]}`}>{situacaoDoPlano(n).texto}</span>
                </div>
                <span className="aviso-suave">
                  {n.origem === 'site' && <b className="pp-do-site">Veio do site</b>}
                  {[`Criado em ${dataBr(n.criado_em)}`, prazo(n, situacaoDoPlano(n).tipo)].filter(Boolean).join('. ')}
                </span>
                <div className="pp-acoes">
                  {situacaoDoPlano(n).tipo !== 'cortesia' && (
                    <button type="button" className={`pp-acao${n.status === 'ativo' ? '' : ' forte'}`} onClick={() => receberMes(n)}>{n.status === 'ativo' ? 'Recebi mais 1 mês' : 'Ativar plano'}</button>
                  )}
                  <a className="pp-acao" href={linkWhatsApp(n.whatsapp, recado(n, situacaoDoPlano(n).tipo))} target="_blank" rel="noopener">Chamar no WhatsApp</a>
                  <a className="pp-acao" href={`/painel?negocio=${n.id}`}>Entrar como dono</a>
                </div>
                <details className="pp-mais">
                  <summary>Mais opções</summary>
                  <div className="pp-acoes">
                    <a className="pp-acao" href={`/${n.slug}`} target="_blank" rel="noopener">Ver página</a>
                    <button type="button" className="pp-acao" onClick={() => novoConvite(n)}>Novo convite</button>
                    <button type="button" className="pp-acao" onClick={() => gerarLinkSenha(n)} disabled={gerandoSenha === n.id}>{gerandoSenha === n.id ? 'Gerando…' : 'Senha nova'}</button>
                    <label className="pp-status">
                      <span className="sr">Situação de {n.nome}</span>
                      <select value={n.status} onChange={(e) => mudarStatus(n, e.target.value as LinhaNegocio['status'])}>
                        {Object.entries(STATUS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                      </select>
                    </label>
                    {desativando !== n.id && <button type="button" className="pp-link-botao" onClick={() => setDesativando(n.id)}>Desativar</button>}
                  </div>
                </details>
                {desativando === n.id && (
                  <div className="pp-alerta">
                    <p>Desativar tira a página de {n.nome} do ar e esconde o negócio desta lista. Nada é apagado: produtos, serviços, agenda,
                      pedidos e a conta do dono ficam guardados em Desativados, e Reativar devolve tudo como estava.</p>
                    <div className="pp-acoes">
                      <button type="button" className="botao perigo" onClick={() => mudarStatus(n, 'desativado')}>Sim, desativar</button>
                      <button type="button" className="pp-link-botao" onClick={() => setDesativando(null)}>Não</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <Suporte />
      </main>
    </div>
  );
}
