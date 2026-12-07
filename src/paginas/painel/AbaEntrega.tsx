// Entrega e pagamento (negócios de pedidos): retirada, entrega com taxa por bairro, tempo estimado,
// formas de pagamento e os dados do Pix que montam o "copia e cola" do cliente.
import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { lerEntrega } from '../../lib/sacola.ts';
import { centavosParaCampo, paraCentavos } from '../../lib/painel.ts';
import { CAMPOS_NEGOCIO, type NegocioPainel, type PropsTela } from './tipos.ts';

type Forma = 'pix' | 'cartao' | 'dinheiro';
const FORMAS: { id: Forma; nome: string }[] = [{ id: 'pix', nome: 'Pix' }, { id: 'cartao', nome: 'Cartão (maquininha)' }, { id: 'dinheiro', nome: 'Dinheiro' }];

export function AbaEntrega({ negocio, aoSalvar }: PropsTela) {
  const inicial = lerEntrega(negocio.entrega);
  const [retirada, setRetirada] = useState(inicial.retirada);
  const [entrega, setEntrega] = useState(inicial.entrega);
  const [tempo, setTempo] = useState(inicial.tempo ?? '');
  const [taxaPadrao, setTaxaPadrao] = useState(centavosParaCampo(inicial.taxa_padrao_centavos));
  const [bairros, setBairros] = useState(inicial.taxas.map((t) => ({ bairro: t.bairro, taxa: centavosParaCampo(t.taxa_centavos) })));
  const [formas, setFormas] = useState<Forma[]>(negocio.formas_pagamento);
  const [pixChave, setPixChave] = useState(negocio.pix_chave ?? '');
  const [pixNome, setPixNome] = useState(negocio.pix_nome ?? negocio.nome);
  const [pixCidade, setPixCidade] = useState(negocio.pix_cidade ?? '');
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const alternarForma = (f: Forma) => setFormas((l) => (l.includes(f) ? l.filter((x) => x !== f) : FORMAS.map((x) => x.id).filter((x) => x === f || l.includes(x))));
  const mudarBairro = (i: number, parte: Partial<{ bairro: string; taxa: string }>) => setBairros((l) => l.map((b, j) => (j === i ? { ...b, ...parte } : b)));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setSalvo(false);
    if (!retirada && !entrega) return setErro('Ligue a retirada, a entrega ou as duas: o cliente precisa de um jeito de receber.');
    if (!formas.length) return setErro('Escolha pelo menos uma forma de pagamento.');
    const padrao = paraCentavos(taxaPadrao || '0');
    if (padrao === null) return setErro('Taxa de entrega inválida. Exemplo: 5 ou 7,50.');
    const taxas: { bairro: string; taxa_centavos: number }[] = [];
    for (const b of bairros) {
      if (!b.bairro.trim()) continue;
      const c = paraCentavos(b.taxa || '0');
      if (c === null) return setErro(`Taxa inválida no bairro ${b.bairro.trim()}. Exemplo: 5 ou 7,50.`);
      if (taxas.some((t) => t.bairro.toLowerCase() === b.bairro.trim().toLowerCase())) return setErro(`O bairro ${b.bairro.trim()} aparece duas vezes. Deixe só um.`);
      taxas.push({ bairro: b.bairro.trim(), taxa_centavos: c });
    }
    if (formas.includes('pix') && !pixChave.trim()) return setErro('Digite a chave Pix, ou desligue o Pix.');
    setSalvando(true);
    const { data, error } = await supabase.from('negocios').update({
      entrega: { retirada, entrega, taxa_padrao_centavos: padrao, taxas, ...(tempo.trim() ? { tempo: tempo.trim() } : {}) },
      formas_pagamento: formas,
      pix_chave: pixChave.trim() || null,
      pix_nome: pixNome.trim() || null,
      pix_cidade: pixCidade.trim() || null,
    }).eq('id', negocio.id).select(CAMPOS_NEGOCIO).single();
    setSalvando(false);
    if (error || !data) return setErro('Não foi possível salvar. Tente de novo.');
    aoSalvar(data as NegocioPainel);
    setBairros(taxas.map((t) => ({ bairro: t.bairro, taxa: centavosParaCampo(t.taxa_centavos) })));
    setSalvo(true);
  }

  return (
    <form className="pp-form-item" onSubmit={salvar} onChange={() => setSalvo(false)}>
      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Como o cliente recebe</h2>
        <label className="pp-interruptor">
          <input type="checkbox" checked={retirada} onChange={(e) => setRetirada(e.target.checked)} />
          <span>Retirada no local{negocio.endereco ? ` (${negocio.endereco})` : ''}</span>
        </label>
        <label className="pp-interruptor">
          <input type="checkbox" checked={entrega} onChange={(e) => setEntrega(e.target.checked)} />
          <span>Entrega</span>
        </label>
        {retirada && !negocio.endereco && <p className="pp-alerta">Cadastre o endereço em Ajustes, Meu negócio, para o cliente saber onde retirar.</p>}
      </section>

      {entrega && (
        <section className="pp-cartao">
          <h2 className="pp-subtitulo">Entrega</h2>
          <div className="duas">
            <label className="campo">Taxa de entrega
              <span className="pp-prefixo"><span>R$</span><input value={taxaPadrao} onChange={(e) => setTaxaPadrao(e.target.value)} inputMode="decimal" placeholder="0,00" /></span>
            </label>
            <label className="campo">Tempo estimado
              <input value={tempo} onChange={(e) => setTempo(e.target.value)} placeholder="Ex.: 40 a 60 min" maxLength={30} />
            </label>
          </div>
          <p className="aviso-suave">Taxa zero aparece como entrega grátis. Quer cobrar diferente por bairro? Adicione abaixo; os bairros fora da lista pagam a taxa de cima.</p>
          {bairros.length > 0 && (
            <ul className="pp-bairros">
              {bairros.map((b, i) => (
                <li key={i}>
                  <input aria-label="Bairro" value={b.bairro} onChange={(e) => mudarBairro(i, { bairro: e.target.value })} placeholder="Bairro" maxLength={40} />
                  <span className="pp-prefixo"><span>R$</span><input aria-label={`Taxa para ${b.bairro || 'o bairro'}`} value={b.taxa} onChange={(e) => mudarBairro(i, { taxa: e.target.value })} inputMode="decimal" placeholder="0,00" /></span>
                  <button type="button" className="pp-acao pp-icone" aria-label={`Tirar ${b.bairro || 'bairro'}`} onClick={() => setBairros((l) => l.filter((_, j) => j !== i))}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="pp-acao pp-esquerda-botao" onClick={() => setBairros((l) => [...l, { bairro: '', taxa: '' }])}>Adicionar bairro</button>
        </section>
      )}

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Formas de pagamento</h2>
        {FORMAS.map((f) => (
          <label key={f.id} className="pp-interruptor">
            <input type="checkbox" checked={formas.includes(f.id)} onChange={() => alternarForma(f.id)} />
            <span>{f.nome}</span>
          </label>
        ))}
        {formas.includes('pix') && (
          <>
            <label className="campo">Chave Pix
              <input value={pixChave} onChange={(e) => setPixChave(e.target.value)} placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória" maxLength={77} />
            </label>
            <div className="duas">
              <label className="campo">Nome de quem recebe
                <input value={pixNome} onChange={(e) => setPixNome(e.target.value)} maxLength={25} />
              </label>
              <label className="campo">Cidade
                <input value={pixCidade} onChange={(e) => setPixCidade(e.target.value)} placeholder="Ex.: Natal" maxLength={15} />
              </label>
            </div>
            <p className="aviso-suave">Com nome e cidade, o cliente recebe o Pix copia e cola já com o valor do pedido. Use o nome como está no banco (até 25 letras).</p>
          </>
        )}
      </section>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {salvo && <p className="pp-ok" role="status">Alterações salvas. Já estão valendo na sua página.</p>}
      <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar entrega e pagamento'}</button>
    </form>
  );
}
