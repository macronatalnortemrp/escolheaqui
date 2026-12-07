// Editor de um produto ou item do cardápio: dados e preço, fotos, variações (cor, tamanho, estoque)
// e opções (ponto da carne, adicionais). Fotos, variações e opções aparecem depois que o item é criado.
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl } from '../../lib/formatar.ts';
import { reduzirImagem } from '../../lib/imagem.ts';
import { centavosParaCampo, erroAmigavel, paraCentavos } from '../../lib/painel.ts';
import { gerarGrade, ordenarTamanhos } from '../../lib/sacola.ts';
import type { NegocioPainel } from './tipos.ts';
import type { CategoriaPainel } from './AbaProdutos.tsx';

const MAX_FOTOS = 8;
const novoId = () => crypto.randomUUID();
const caminhoDaUrl = (url: string) => decodeURIComponent(url.split('/object/public/midia/')[1] ?? '');

const Xis = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;

// ------------------------------------------------------------------ fotos
interface Foto { id: string; url: string; ordem: number }

function SecaoFotos({ negocio, itemId }: { negocio: NegocioPainel; itemId: string }) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [enviando, setEnviando] = useState(0);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('fotos').select('id, url, ordem').eq('item_id', itemId).order('ordem');
    setFotos((data ?? []) as Foto[]);
  }, [itemId]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function subir(e: ChangeEvent<HTMLInputElement>) {
    const arquivos = [...(e.target.files ?? [])].slice(0, MAX_FOTOS - fotos.length);
    e.target.value = '';
    if (!arquivos.length) return;
    setErro('');
    setEnviando(arquivos.length);
    let ordem = Math.max(-1, ...fotos.map((f) => f.ordem)) + 1;
    for (const [k, arquivo] of arquivos.entries()) {
      try {
        const blob = await reduzirImagem(arquivo, 1200, 0.82);
        const caminho = `${negocio.id}/produtos/${itemId}-${Date.now()}-${k}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const { error } = await supabase.storage.from('midia').upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
        if (error) throw error;
        const url = supabase.storage.from('midia').getPublicUrl(caminho).data.publicUrl;
        const ins = await supabase.from('fotos').insert({ negocio_id: negocio.id, item_id: itemId, url, ordem: ordem++ });
        if (ins.error) { void supabase.storage.from('midia').remove([caminho]); throw ins.error; }
      } catch (falha) {
        const msg = falha instanceof Error ? falha.message : '';
        setErro(/IMAGEM|NAO_E/.test(msg) ? 'Não consegui abrir uma das imagens. Use fotos JPG ou PNG.' : 'Não foi possível enviar uma das fotos. Confira a internet e tente de novo.');
      }
      setEnviando((n) => n - 1);
    }
    void carregar();
  }

  async function mover(k: number, d: -1 | 1) {
    const nova = [...fotos];
    [nova[k], nova[k + d]] = [nova[k + d], nova[k]];
    setFotos(nova);
    await Promise.all(nova.map((f, n) => supabase.from('fotos').update({ ordem: n }).eq('id', f.id)));
  }

  async function apagar(f: Foto) {
    const { error } = await supabase.from('fotos').delete().eq('id', f.id);
    if (error) return setErro('Não foi possível apagar a foto. Tente de novo.');
    const caminho = caminhoDaUrl(f.url);
    if (caminho) void supabase.storage.from('midia').remove([caminho]);
    setFotos((l) => l.filter((x) => x.id !== f.id));
  }

  return (
    <section className="pp-cartao">
      <h2 className="pp-subtitulo">Fotos</h2>
      <p className="aviso-suave">A primeira é a capa. Até {MAX_FOTOS} fotos; elas são reduzidas no seu aparelho antes de subir.</p>
      <ul className="pp-fotos">
        {fotos.map((f, k) => (
          <li key={f.id}>
            <img src={f.url} alt={`Foto ${k + 1}`} />
            {k === 0 && <span className="pp-capa-selo">Capa</span>}
            <div className="pp-fotos-acoes">
              <button type="button" aria-label="Mover para a esquerda" disabled={k === 0} onClick={() => mover(k, -1)}>‹</button>
              <button type="button" aria-label="Apagar foto" onClick={() => apagar(f)}><Xis /></button>
              <button type="button" aria-label="Mover para a direita" disabled={k === fotos.length - 1} onClick={() => mover(k, 1)}>›</button>
            </div>
          </li>
        ))}
        {fotos.length < MAX_FOTOS && (
          <li>
            <label className="pp-enviar pp-enviar-foto">
              <input type="file" accept="image/*" multiple onChange={subir} disabled={enviando > 0} />
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              <span>{enviando ? `Enviando ${enviando}…` : 'Adicionar'}</span>
            </label>
          </li>
        )}
      </ul>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </section>
  );
}

// ------------------------------------------------------------------ variações
interface LinhaVariacao { id: string; cor: string; tamanho: string; estoque: string; extra: string; ativo: boolean }

function SecaoVariacoes({ negocio, itemId, comida }: { negocio: NegocioPainel; itemId: string; comida: boolean }) {
  const [linhas, setLinhas] = useState<LinhaVariacao[] | null>(null);
  const [apagadas, setApagadas] = useState<string[]>([]);
  const [cores, setCores] = useState('');
  const [tamanhos, setTamanhos] = useState('');
  const [qtd, setQtd] = useState('');
  const [aberta, setAberta] = useState(!comida);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('variacoes').select('id, cor, tamanho, estoque, preco_extra_centavos, ativo').eq('item_id', itemId);
    const l = ((data ?? []) as { id: string; cor: string | null; tamanho: string | null; estoque: number | null; preco_extra_centavos: number; ativo: boolean }[])
      .map((v) => ({ id: v.id, cor: v.cor ?? '', tamanho: v.tamanho ?? '', estoque: v.estoque === null ? '' : String(v.estoque), extra: v.preco_extra_centavos ? centavosParaCampo(v.preco_extra_centavos) : '', ativo: v.ativo }));
    const ordem = ordenarTamanhos([...new Set(l.map((x) => x.tamanho))]);
    l.sort((a, b) => a.cor.localeCompare(b.cor, 'pt-BR') || ordem.indexOf(a.tamanho) - ordem.indexOf(b.tamanho));
    setLinhas(l);
    setApagadas([]);
    if (l.length) setAberta(true);
  }, [itemId]);
  useEffect(() => { void carregar(); }, [carregar]);

  const mudar = (id: string, parte: Partial<LinhaVariacao>) => { setOk(''); setLinhas((l) => l!.map((x) => (x.id === id ? { ...x, ...parte } : x))); };

  function montarGrade() {
    setErro(''); setOk('');
    const grade = gerarGrade(cores, tamanhos);
    if (!grade.length) return setErro('Digite as cores, os tamanhos ou os dois, separados por vírgula.');
    if (qtd.trim() && !/^\d+$/.test(qtd.trim())) return setErro('Quantidade inválida: use um número inteiro, ou deixe vazio para não controlar estoque.');
    const existe = (c: string | null, t: string | null) => linhas!.some((x) => x.cor.toLowerCase() === (c ?? '').toLowerCase() && x.tamanho.toLowerCase() === (t ?? '').toLowerCase());
    const novas = grade.filter((g) => !existe(g.cor, g.tamanho))
      .map((g) => ({ id: novoId(), cor: g.cor ?? '', tamanho: g.tamanho ?? '', estoque: qtd.trim(), extra: '', ativo: true }));
    if (!novas.length) return setErro('Essas combinações já existem.');
    setLinhas((l) => [...l!, ...novas]);
    setCores(''); setTamanhos('');
  }

  async function salvar() {
    setErro(''); setOk('');
    const vistas = new Set<string>();
    const rows = [];
    for (const l of linhas!) {
      if (!l.cor.trim() && !l.tamanho.trim()) return setErro('Toda variação precisa de cor, tamanho ou os dois.');
      const chave = `${l.cor.trim().toLowerCase()}|${l.tamanho.trim().toLowerCase()}`;
      if (vistas.has(chave)) return setErro(`A variação ${[l.cor, l.tamanho].filter(Boolean).join(' ')} aparece duas vezes.`);
      vistas.add(chave);
      if (l.estoque.trim() && !/^\d+$/.test(l.estoque.trim())) return setErro(`Estoque inválido em ${[l.cor, l.tamanho].filter(Boolean).join(' ')}: use um número inteiro ou deixe vazio.`);
      const extra = paraCentavos(l.extra || '0');
      if (extra === null) return setErro(`Acréscimo inválido em ${[l.cor, l.tamanho].filter(Boolean).join(' ')}. Exemplo: 10 ou 5,50.`);
      rows.push({ id: l.id, negocio_id: negocio.id, item_id: itemId, cor: l.cor.trim() || null, tamanho: l.tamanho.trim() || null,
        estoque: l.estoque.trim() ? Number(l.estoque) : null, preco_extra_centavos: extra, ativo: l.ativo });
    }
    setSalvando(true);
    const [del, up] = await Promise.all([
      apagadas.length ? supabase.from('variacoes').delete().in('id', apagadas) : Promise.resolve({ error: null }),
      rows.length ? supabase.from('variacoes').upsert(rows) : Promise.resolve({ error: null }),
    ]);
    setSalvando(false);
    if (del.error || up.error) return setErro('Não foi possível salvar as variações. Tente de novo.');
    setOk('Variações salvas.');
    void carregar();
  }

  if (!linhas) return null;
  // Lanchonete só usa tamanho: a coluna de cor some se nenhuma variação tiver cor
  const semCor = comida && linhas.every((l) => !l.cor.trim());
  if (!aberta) {
    return (
      <section className="pp-cartao pp-recolhido">
        <button type="button" className="pp-link-forte" onClick={() => setAberta(true)}>Este item tem tamanhos (P, M, G...)?</button>
        <p className="aviso-suave">Use para tamanhos com preço diferente, como pizza broto, média e grande.</p>
      </section>
    );
  }

  return (
    <section className="pp-cartao">
      <h2 className="pp-subtitulo">{comida ? 'Tamanhos' : 'Cores, tamanhos e estoque'}</h2>
      <p className="aviso-suave">Estoque vazio = sem controle (nunca esgota). Com número, cada pedido desconta e, no zero, a opção aparece esgotada. Cancelar o pedido devolve a peça.</p>
      <div className="pp-grade-form">
        {!comida && <label className="campo">Cores<input value={cores} onChange={(e) => setCores(e.target.value)} placeholder="Ex.: Preto, Off-white" /></label>}
        <label className="campo">Tamanhos<input value={tamanhos} onChange={(e) => setTamanhos(e.target.value)} placeholder={comida ? 'Ex.: Broto, Média, Grande' : 'Ex.: P, M, G, GG'} /></label>
        <label className="campo">{comida ? 'Estoque (opcional)' : 'Quantidade de cada'}<input value={qtd} onChange={(e) => setQtd(e.target.value)} inputMode="numeric" placeholder="Vazio = sem controle" /></label>
        <button type="button" className="botao secundario" onClick={montarGrade}>Adicionar combinações</button>
      </div>
      {linhas.length > 0 && (
        <ul className={semCor ? 'pp-variacoes sem-cor' : 'pp-variacoes'}>
          <li className="pp-variacoes-cabeca" aria-hidden="true">{!semCor && <span>Cor</span>}<span>Tamanho</span><span>Estoque</span><span>+ R$</span><span /></li>
          {linhas.map((l) => (
            <li key={l.id} className={l.ativo ? undefined : 'desligada'}>
              {semCor ? null : <input aria-label="Cor" value={l.cor} onChange={(e) => mudar(l.id, { cor: e.target.value })} maxLength={30} />}
              <input aria-label="Tamanho" value={l.tamanho} onChange={(e) => mudar(l.id, { tamanho: e.target.value })} maxLength={20} />
              <input aria-label={`Estoque de ${[l.cor, l.tamanho].filter(Boolean).join(' ')}`} value={l.estoque} onChange={(e) => mudar(l.id, { estoque: e.target.value })} inputMode="numeric" placeholder="∞" />
              <input aria-label={`Acréscimo de ${[l.cor, l.tamanho].filter(Boolean).join(' ')}`} value={l.extra} onChange={(e) => mudar(l.id, { extra: e.target.value })} inputMode="decimal" placeholder="0" />
              <button type="button" className="pp-acao pp-icone" aria-label={`Tirar ${[l.cor, l.tamanho].filter(Boolean).join(' ')}`}
                onClick={() => { setOk(''); setLinhas((x) => x!.filter((y) => y.id !== l.id)); setApagadas((a) => [...a, l.id]); }}><Xis /></button>
            </li>
          ))}
        </ul>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {ok && <p className="pp-ok" role="status">{ok}</p>}
      {(linhas.length > 0 || apagadas.length > 0) && (
        <button type="button" className="botao" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar variações'}</button>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ opções
interface LinhaOpcao { id: string; nome: string; extra: string; ativo: boolean }
interface LinhaGrupo { id: string; nome: string; obrigatorio: boolean; max: string; opcoes: LinhaOpcao[] }

const MODELOS_GRUPO: { nome: string; obrigatorio: boolean; max: number; opcoes: string[] }[] = [
  { nome: 'Ponto da carne', obrigatorio: true, max: 1, opcoes: ['Mal passado', 'Ao ponto', 'Bem passado'] },
  { nome: 'Adicionais', obrigatorio: false, max: 5, opcoes: [] },
  { nome: 'Bebida', obrigatorio: true, max: 1, opcoes: [] },
];

function SecaoOpcoes({ negocio, itemId, comida }: { negocio: NegocioPainel; itemId: string; comida: boolean }) {
  const [grupos, setGrupos] = useState<LinhaGrupo[] | null>(null);
  const [apagados, setApagados] = useState<{ grupos: string[]; opcoes: string[] }>({ grupos: [], opcoes: [] });
  const [aberta, setAberta] = useState(comida);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('grupos_opcoes')
      .select('id, nome, min, max, ordem, opcoes(id, nome, preco_extra_centavos, ativo, ordem)').eq('item_id', itemId).order('ordem');
    type G = { id: string; nome: string; min: number; max: number; opcoes: { id: string; nome: string; preco_extra_centavos: number; ativo: boolean; ordem: number }[] };
    const g = ((data ?? []) as G[]).map((x) => ({
      id: x.id, nome: x.nome, obrigatorio: x.min > 0, max: String(x.max),
      opcoes: [...x.opcoes].sort((a, b) => a.ordem - b.ordem).map((o) => ({ id: o.id, nome: o.nome, extra: o.preco_extra_centavos ? centavosParaCampo(o.preco_extra_centavos) : '', ativo: o.ativo })),
    }));
    setGrupos(g);
    setApagados({ grupos: [], opcoes: [] });
    if (g.length) setAberta(true);
  }, [itemId]);
  useEffect(() => { void carregar(); }, [carregar]);

  const mudarGrupo = (id: string, parte: Partial<LinhaGrupo>) => { setOk(''); setGrupos((l) => l!.map((g) => (g.id === id ? { ...g, ...parte } : g))); };
  const mudarOpcao = (g: LinhaGrupo, id: string, parte: Partial<LinhaOpcao>) => mudarGrupo(g.id, { opcoes: g.opcoes.map((o) => (o.id === id ? { ...o, ...parte } : o)) });
  const novoGrupo = (m?: (typeof MODELOS_GRUPO)[number]) => {
    setOk('');
    setGrupos((l) => [...l!, {
      id: novoId(), nome: m?.nome ?? '', obrigatorio: m?.obrigatorio ?? false, max: String(m?.max ?? 1),
      opcoes: (m?.opcoes.length ? m.opcoes : ['']).map((nome) => ({ id: novoId(), nome, extra: '', ativo: true })),
    }]);
  };

  async function salvar() {
    setErro(''); setOk('');
    const gRows = [], oRows = [];
    for (const [k, g] of grupos!.entries()) {
      if (!g.nome.trim()) return setErro('Dê um nome a cada grupo. Exemplo: Ponto da carne, Adicionais.');
      const opcoes = g.opcoes.filter((o) => o.nome.trim());
      if (!opcoes.length) return setErro(`O grupo ${g.nome.trim()} precisa de pelo menos uma opção.`);
      const max = Number(g.max);
      if (!Number.isInteger(max) || max < 1) return setErro(`No grupo ${g.nome.trim()}, "pode escolher até" precisa ser 1 ou mais.`);
      gRows.push({ id: g.id, negocio_id: negocio.id, item_id: itemId, nome: g.nome.trim(), obrigatorio: g.obrigatorio, min: g.obrigatorio ? 1 : 0, max, ordem: k });
      for (const [n, o] of opcoes.entries()) {
        const extra = paraCentavos(o.extra || '0');
        if (extra === null) return setErro(`Preço inválido em ${o.nome.trim()}. Exemplo: 4 ou 3,50.`);
        oRows.push({ id: o.id, negocio_id: negocio.id, grupo_id: g.id, nome: o.nome.trim(), preco_extra_centavos: extra, ativo: o.ativo, ordem: n });
      }
    }
    setSalvando(true);
    // Ordem: apaga o que saiu, grava os grupos e depois as opções (que dependem dos grupos)
    const vazias = grupos!.flatMap((g) => g.opcoes.filter((o) => !o.nome.trim()).map((o) => o.id));
    const opcoesFora = [...apagados.opcoes, ...vazias];
    const r1 = opcoesFora.length ? await supabase.from('opcoes').delete().in('id', opcoesFora) : { error: null };
    const r2 = apagados.grupos.length ? await supabase.from('grupos_opcoes').delete().in('id', apagados.grupos) : { error: null };
    const r3 = gRows.length ? await supabase.from('grupos_opcoes').upsert(gRows) : { error: null };
    const r4 = !r3.error && oRows.length ? await supabase.from('opcoes').upsert(oRows) : { error: r3.error };
    setSalvando(false);
    if (r1.error || r2.error || r3.error || r4.error) return setErro('Não foi possível salvar as opções. Tente de novo.');
    setOk('Opções salvas.');
    void carregar();
  }

  if (!grupos) return null;
  if (!aberta) {
    return (
      <section className="pp-cartao pp-recolhido">
        <button type="button" className="pp-link-forte" onClick={() => setAberta(true)}>Este produto tem opções para escolher?</button>
        <p className="aviso-suave">Por exemplo: embalagem para presente, bordado com nome, acessório extra.</p>
      </section>
    );
  }

  return (
    <section className="pp-cartao">
      <h2 className="pp-subtitulo">{comida ? 'Opções e adicionais' : 'Opções'}</h2>
      <p className="aviso-suave">Grupos de escolha que aparecem no item, como "Ponto da carne" (obrigatório, escolhe 1) ou "Adicionais" (opcional, até 5, com preço).</p>
      {grupos.map((g) => (
        <fieldset key={g.id} className="pp-grupo-opcoes">
          <div className="pp-linha-form">
            <label className="campo">Nome do grupo<input value={g.nome} onChange={(e) => mudarGrupo(g.id, { nome: e.target.value })} maxLength={40} placeholder="Ex.: Adicionais" /></label>
            <label className="campo pp-campo-curto">Escolhe até<input value={g.max} onChange={(e) => mudarGrupo(g.id, { max: e.target.value.replace(/\D/g, '') })} inputMode="numeric" /></label>
          </div>
          <label className="pp-interruptor">
            <input type="checkbox" checked={g.obrigatorio} onChange={(e) => mudarGrupo(g.id, { obrigatorio: e.target.checked })} />
            <span>{g.obrigatorio ? 'Obrigatório: o cliente precisa escolher' : 'Opcional'}</span>
          </label>
          <ul className="pp-opcoes">
            {g.opcoes.map((o) => (
              <li key={o.id}>
                <input aria-label="Nome da opção" value={o.nome} onChange={(e) => mudarOpcao(g, o.id, { nome: e.target.value })} maxLength={40} placeholder="Ex.: Bacon" />
                <span className="pp-prefixo"><span>+ R$</span><input aria-label={`Preço de ${o.nome || 'opção'}`} value={o.extra} onChange={(e) => mudarOpcao(g, o.id, { extra: e.target.value })} inputMode="decimal" placeholder="0" /></span>
                <button type="button" className="pp-acao pp-icone" aria-label={`Tirar ${o.nome || 'opção'}`}
                  onClick={() => { mudarGrupo(g.id, { opcoes: g.opcoes.filter((x) => x.id !== o.id) }); setApagados((a) => ({ ...a, opcoes: [...a.opcoes, o.id] })); }}><Xis /></button>
              </li>
            ))}
          </ul>
          <div className="pp-acoes">
            <button type="button" className="pp-acao" onClick={() => mudarGrupo(g.id, { opcoes: [...g.opcoes, { id: novoId(), nome: '', extra: '', ativo: true }] })}>Adicionar opção</button>
            <button type="button" className="pp-link-botao" onClick={() => { setOk(''); setGrupos((l) => l!.filter((x) => x.id !== g.id)); setApagados((a) => ({ grupos: [...a.grupos, g.id], opcoes: [...a.opcoes, ...g.opcoes.map((o) => o.id)] })); }}>Apagar grupo</button>
          </div>
        </fieldset>
      ))}
      <div className="pp-acoes">
        {comida && grupos.length === 0
          ? MODELOS_GRUPO.map((m) => <button key={m.nome} type="button" className="pp-acao" onClick={() => novoGrupo(m)}>+ {m.nome}</button>)
          : null}
        <button type="button" className="pp-acao" onClick={() => novoGrupo()}>+ Novo grupo</button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {ok && <p className="pp-ok" role="status">{ok}</p>}
      {(grupos.length > 0 || apagados.grupos.length > 0) && (
        <button type="button" className="botao" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar opções'}</button>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ editor
export function EditorProduto({ negocio, id, categorias, ordemNova, aoFechar }: {
  negocio: NegocioPainel;
  id: string | null;
  categorias: CategoriaPainel[];
  ordemNova: number;
  aoFechar: () => void;
}) {
  const comida = negocio.tema === 'comida';
  const [itemId, setItemId] = useState(id);
  const [carregado, setCarregado] = useState(!id);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState(categorias[0]?.id ?? '');
  const [preco, setPreco] = useState('');
  const [promo, setPromo] = useState('');
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [apagando, setApagando] = useState(false);

  useEffect(() => {
    if (!id) return;
    void supabase.from('itens').select('nome, descricao, categoria_id, preco_centavos, preco_promo_centavos').eq('id', id).single().then(({ data }) => {
      if (!data) return setErro('Item não encontrado. Volte para a lista.');
      const d = data as { nome: string; descricao: string | null; categoria_id: string | null; preco_centavos: number; preco_promo_centavos: number | null };
      setNome(d.nome); setDescricao(d.descricao ?? ''); setCategoria(d.categoria_id ?? '');
      setPreco(centavosParaCampo(d.preco_centavos)); setPromo(d.preco_promo_centavos === null ? '' : centavosParaCampo(d.preco_promo_centavos));
      setCarregado(true);
    });
  }, [id]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setOk('');
    const centavos = paraCentavos(preco);
    if (!nome.trim()) return setErro('Dê um nome ao item.');
    if (centavos === null) return setErro('Preço inválido. Exemplo: 35 ou 35,90.');
    const promoCentavos = promo.trim() ? paraCentavos(promo) : null;
    if (promo.trim() && promoCentavos === null) return setErro('Preço promocional inválido. Exemplo: 29,90, ou deixe vazio.');
    if (promoCentavos !== null && promoCentavos >= centavos) return setErro('O preço promocional precisa ser menor que o preço normal.');
    const dados = { nome: nome.trim(), descricao: descricao.trim() || null, categoria_id: categoria || null, preco_centavos: centavos, preco_promo_centavos: promoCentavos };
    setSalvando(true);
    if (itemId) {
      const { error } = await supabase.from('itens').update(dados).eq('id', itemId);
      setSalvando(false);
      if (error) return setErro(erroAmigavel(error.message));
      setOk('Item salvo.');
    } else {
      const { data, error } = await supabase.from('itens').insert({ ...dados, negocio_id: negocio.id, tipo: 'produto', ordem: ordemNova }).select('id').single();
      setSalvando(false);
      if (error || !data) return setErro(erroAmigavel(error?.message ?? ''));
      setItemId((data as { id: string }).id);
      setOk(comida ? 'Item criado. Agora adicione foto e opções, se tiver.' : 'Produto criado. Agora adicione as fotos e as variações.');
    }
  }

  async function apagar() {
    if (!itemId) return;
    const { data: fotos } = await supabase.from('fotos').select('url').eq('item_id', itemId);
    const { error } = await supabase.from('itens').delete().eq('id', itemId);
    if (error) return setErro('Não foi possível apagar. Tente desligar o item em vez de apagar.');
    const caminhos = ((fotos ?? []) as { url: string }[]).map((f) => caminhoDaUrl(f.url)).filter(Boolean);
    if (caminhos.length) void supabase.storage.from('midia').remove(caminhos);
    aoFechar();
  }

  if (!carregado) return erro ? <p className="erro" role="alert">{erro}</p> : <p className="aviso-suave">Carregando…</p>;
  const precoFinal = paraCentavos(promo) ?? paraCentavos(preco);

  return (
    <>
      <button type="button" className="pp-link-forte pp-voltar-lista" onClick={aoFechar}>‹ Voltar para {comida ? 'o cardápio' : 'os produtos'}</button>
      <h1 className="titulo pp-titulo">{itemId ? nome || 'Item' : comida ? 'Novo item' : 'Novo produto'}</h1>
      <form className="pp-cartao" onSubmit={salvar} onChange={() => setOk('')}>
        <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={60} placeholder={comida ? 'Ex.: X-Bacon artesanal' : 'Ex.: Vestido midi de linho'} /></label>
        <label className="campo">Descrição
          <textarea className="pp-texto" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={400}
            placeholder={comida ? 'Pão brioche, blend 160 g, cheddar, bacon crocante' : 'Tecido, caimento, medidas, como lavar'} />
        </label>
        <label className="campo">Categoria
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Sem categoria (Outros)</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <div className="duas">
          <label className="campo">Preço
            <span className="pp-prefixo"><span>R$</span><input value={preco} onChange={(e) => setPreco(e.target.value)} inputMode="decimal" placeholder="0,00" required /></span>
          </label>
          <label className="campo">Promoção (opcional)
            <span className="pp-prefixo"><span>R$</span><input value={promo} onChange={(e) => setPromo(e.target.value)} inputMode="decimal" placeholder="—" /></span>
          </label>
        </div>
        {promo.trim() && precoFinal !== null && <p className="aviso-suave">Na página: <s>{brl(paraCentavos(preco) ?? 0)}</s> por {brl(precoFinal)}.</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {ok && <p className="pp-ok" role="status">{ok}</p>}
        <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : itemId ? 'Salvar' : comida ? 'Criar item' : 'Criar produto'}</button>
      </form>

      {itemId ? (
        <>
          <SecaoFotos negocio={negocio} itemId={itemId} />
          {comida
            ? <><SecaoOpcoes negocio={negocio} itemId={itemId} comida /><SecaoVariacoes negocio={negocio} itemId={itemId} comida /></>
            : <><SecaoVariacoes negocio={negocio} itemId={itemId} comida={false} /><SecaoOpcoes negocio={negocio} itemId={itemId} comida={false} /></>}
          <div className="pp-acoes">
            <button type="button" className="botao secundario" onClick={aoFechar}>Pronto, voltar para a lista</button>
          </div>
          {apagando ? (
            <section className="pp-cartao">
              <p className="aviso-suave">Apagar tira o item e as fotos para sempre. Os pedidos antigos continuam com o nome e o preço. Se for só por um tempo, prefira desligar.</p>
              <div className="pp-acoes">
                <button type="button" className="botao perigo" onClick={apagar}>Apagar para sempre</button>
                <button type="button" className="pp-link-botao" onClick={() => setApagando(false)}>Não apagar</button>
              </div>
            </section>
          ) : (
            <button type="button" className="pp-link-botao pp-sair" onClick={() => setApagando(true)}>Apagar este item</button>
          )}
        </>
      ) : (
        <p className="aviso-suave">Depois de criar, você adiciona fotos, {comida ? 'opções e adicionais' : 'cores, tamanhos e estoque'}.</p>
      )}
    </>
  );
}
