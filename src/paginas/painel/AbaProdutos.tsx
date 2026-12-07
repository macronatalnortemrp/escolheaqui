// Produtos (loja) ou Cardápio (lanchonete): categorias e a lista de itens, com ordem, liga/desliga e o editor.
// Produto desligado some da página, mas continua nos pedidos antigos (o pedido guarda uma cópia do item).
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl } from '../../lib/formatar.ts';
import type { NegocioPainel } from './tipos.ts';
import { EditorProduto } from './EditorProduto.tsx';

export interface CategoriaPainel { id: string; nome: string; ordem: number }

interface ItemLista {
  id: string;
  nome: string;
  categoria_id: string | null;
  preco_centavos: number;
  preco_promo_centavos: number | null;
  ativo: boolean;
  ordem: number;
  fotos: { url: string; ordem: number }[];
  variacoes: { estoque: number | null; ativo: boolean }[];
}

const Seta = ({ para }: { para: 'cima' | 'baixo' }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d={para === 'cima' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
  </svg>
);

function Categorias({ negocio, categorias, aoMudar }: { negocio: NegocioPainel; categorias: CategoriaPainel[]; aoMudar: () => void }) {
  const [nova, setNova] = useState('');
  const [nomes, setNomes] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [apagando, setApagando] = useState<string | null>(null);

  async function criar() {
    if (!nova.trim()) return;
    setErro('');
    const ordem = Math.max(0, ...categorias.map((c) => c.ordem)) + 1;
    const { error } = await supabase.from('categorias').insert({ negocio_id: negocio.id, nome: nova.trim(), ordem });
    if (error) return setErro('Não foi possível criar a categoria. Tente de novo.');
    setNova(''); aoMudar();
  }
  async function renomear(c: CategoriaPainel) {
    const nome = nomes[c.id]?.trim();
    if (!nome || nome === c.nome) return setNomes((n) => ({ ...n, [c.id]: c.nome }));
    const { error } = await supabase.from('categorias').update({ nome }).eq('id', c.id);
    if (error) return setErro('Não foi possível renomear. Tente de novo.');
    aoMudar();
  }
  async function mover(i: number, d: -1 | 1) {
    const a = categorias[i], b = categorias[i + d];
    if (!a || !b) return;
    // Reescreve a ordem de todas para não depender de números repetidos
    const nova = [...categorias];
    nova[i] = b; nova[i + d] = a;
    await Promise.all(nova.map((c, k) => supabase.from('categorias').update({ ordem: k }).eq('id', c.id)));
    aoMudar();
  }
  async function apagar(c: CategoriaPainel) {
    const { error } = await supabase.from('categorias').delete().eq('id', c.id);
    if (error) return setErro('Não foi possível apagar. Tente de novo.');
    setApagando(null); aoMudar();
  }

  return (
    <section className="pp-cartao">
      <h2 className="pp-subtitulo">Categorias</h2>
      <p className="aviso-suave">Elas viram as seções da sua página, nesta ordem.</p>
      <ul className="pp-categorias">
        {categorias.map((c, i) => (
          <li key={c.id}>
            <input aria-label="Nome da categoria" value={nomes[c.id] ?? c.nome} maxLength={40}
              onChange={(e) => setNomes((n) => ({ ...n, [c.id]: e.target.value }))} onBlur={() => renomear(c)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
            <button type="button" className="pp-acao pp-icone" aria-label={`Subir ${c.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}><Seta para="cima" /></button>
            <button type="button" className="pp-acao pp-icone" aria-label={`Descer ${c.nome}`} disabled={i === categorias.length - 1} onClick={() => mover(i, 1)}><Seta para="baixo" /></button>
            {apagando === c.id
              ? <button type="button" className="pp-acao pp-perigo" onClick={() => apagar(c)}>Apagar mesmo</button>
              : <button type="button" className="pp-link-botao" onClick={() => setApagando(c.id)}>Apagar</button>}
          </li>
        ))}
      </ul>
      {apagando && <p className="aviso-suave">Os itens dessa categoria não são apagados: vão para "Outros".</p>}
      <div className="pp-linha-form">
        <label className="campo">Nova categoria
          <input value={nova} onChange={(e) => setNova(e.target.value)} maxLength={40} placeholder="Ex.: Lanches, Vestidos, Bebidas"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void criar(); } }} />
        </label>
        <button type="button" className="botao secundario" onClick={criar} disabled={!nova.trim()}>Criar</button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </section>
  );
}

export function AbaProdutos({ negocio }: { negocio: NegocioPainel }) {
  const comida = negocio.tema === 'comida';
  const [categorias, setCategorias] = useState<CategoriaPainel[]>([]);
  const [itens, setItens] = useState<ItemLista[] | null>(null);
  const [editando, setEditando] = useState<string | 'novo' | null>(null);
  const [verCategorias, setVerCategorias] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const [c, i] = await Promise.all([
      supabase.from('categorias').select('id, nome, ordem').eq('negocio_id', negocio.id).order('ordem').order('nome'),
      supabase.from('itens').select('id, nome, categoria_id, preco_centavos, preco_promo_centavos, ativo, ordem, fotos(url, ordem), variacoes(estoque, ativo)')
        .eq('negocio_id', negocio.id).eq('tipo', 'produto').order('ordem').order('nome'),
    ]);
    if (c.error || i.error) return setErro('Não foi possível carregar. Confira a internet e tente de novo.');
    setCategorias((c.data ?? []) as CategoriaPainel[]);
    setItens((i.data ?? []) as unknown as ItemLista[]);
  }, [negocio.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function alternar(i: ItemLista) {
    setErro('');
    const { error } = await supabase.from('itens').update({ ativo: !i.ativo }).eq('id', i.id);
    if (error) return setErro('Não foi possível atualizar. Tente de novo.');
    setItens((l) => l?.map((x) => (x.id === i.id ? { ...x, ativo: !x.ativo } : x)) ?? null);
  }
  async function mover(lista: ItemLista[], k: number, d: -1 | 1) {
    const nova = [...lista];
    [nova[k], nova[k + d]] = [nova[k + d], nova[k]];
    await Promise.all(nova.map((x, n) => supabase.from('itens').update({ ordem: n }).eq('id', x.id)));
    void carregar();
  }

  if (editando) {
    return (
      <EditorProduto
        negocio={negocio}
        id={editando === 'novo' ? null : editando}
        categorias={categorias}
        ordemNova={Math.max(0, ...(itens ?? []).map((i) => i.ordem)) + 1}
        aoFechar={() => { setEditando(null); void carregar(); window.scrollTo(0, 0); }}
      />
    );
  }

  const secoes = [
    ...categorias.map((c) => ({ id: c.id, nome: c.nome, itens: (itens ?? []).filter((i) => i.categoria_id === c.id) })),
    { id: 'sem', nome: 'Outros', itens: (itens ?? []).filter((i) => !i.categoria_id || !categorias.some((c) => c.id === i.categoria_id)) },
  ].filter((s) => s.itens.length);
  const ligados = (itens ?? []).filter((i) => i.ativo).length;

  return (
    <>
      <h1 className="titulo pp-titulo">{comida ? 'Cardápio' : 'Produtos'}</h1>
      <p className="aviso-suave">{ligados === 1 ? '1 item aparece' : `${ligados} itens aparecem`} na sua página. Item desligado some da página, mas continua nos pedidos antigos.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pp-acoes">
        <button type="button" className="botao" onClick={() => setEditando('novo')}>{comida ? 'Novo item' : 'Novo produto'}</button>
        <button type="button" className="botao secundario" aria-expanded={verCategorias} onClick={() => setVerCategorias(!verCategorias)}>
          {verCategorias ? 'Fechar categorias' : `Categorias (${categorias.length})`}
        </button>
      </div>
      {verCategorias && <Categorias negocio={negocio} categorias={categorias} aoMudar={carregar} />}

      {itens === null && <p className="aviso-suave">Carregando…</p>}
      {itens?.length === 0 && <p className="vazio">Nenhum item ainda. Toque em {comida ? '"Novo item"' : '"Novo produto"'} para cadastrar o primeiro.</p>}

      {secoes.map((s) => (
        <section key={s.id} className="pp-secao-produtos">
          <h2 className="pp-subtitulo">{s.nome} <small className="aviso-suave">{s.itens.length}</small></h2>
          <ul className="pp-lista">
            {s.itens.map((i, k) => {
              const capa = [...i.fotos].sort((a, b) => a.ordem - b.ordem)[0]?.url;
              const vars = i.variacoes.filter((v) => v.ativo);
              const controlado = vars.filter((v) => v.estoque !== null);
              const pecas = controlado.reduce((t, v) => t + (v.estoque ?? 0), 0);
              const esgotado = vars.length > 0 && controlado.length === vars.length && pecas === 0;
              return (
                <li key={i.id} className={`pp-item pp-produto${i.ativo ? '' : ' desligado'}`}>
                  <div className="pp-item-topo">
                    {capa ? <img className="pp-miniatura" src={capa} alt="" /> : <span className="pp-miniatura vazia" aria-hidden="true">{i.nome.slice(0, 1)}</span>}
                    <span className="pp-item-nome">{i.nome}
                      <small>
                        {vars.length > 0 && `${vars.length} ${vars.length === 1 ? 'opção' : 'opções'}`}
                        {controlado.length > 0 && ` · ${pecas} em estoque`}
                        {esgotado && ' · esgotado'}
                        {i.fotos.length === 0 && `${vars.length ? ' · ' : ''}sem foto`}
                      </small>
                    </span>
                    <span className="pp-preco">
                      {i.preco_promo_centavos !== null && <span className="pp-riscado">{brl(i.preco_centavos)}</span>}
                      <strong>{brl(i.preco_promo_centavos ?? i.preco_centavos)}</strong>
                    </span>
                  </div>
                  <div className="pp-acoes">
                    <button type="button" className="pp-acao" onClick={() => setEditando(i.id)}>Editar</button>
                    <label className="pp-interruptor">
                      <input type="checkbox" checked={i.ativo} onChange={() => alternar(i)} />
                      <span>{i.ativo ? 'Aparece' : 'Desligado'}</span>
                    </label>
                    <span className="pp-mover">
                      <button type="button" className="pp-acao pp-icone" aria-label={`Subir ${i.nome}`} disabled={k === 0} onClick={() => mover(s.itens, k, -1)}><Seta para="cima" /></button>
                      <button type="button" className="pp-acao pp-icone" aria-label={`Descer ${i.nome}`} disabled={k === s.itens.length - 1} onClick={() => mover(s.itens, k, 1)}><Seta para="baixo" /></button>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
