// Cartão "Importar loja" da plataforma: escolhe o arquivo, confere o resumo, ajusta link e WhatsApp e cria.
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { criarLoja } from '../lib/criarLoja.ts';
import { paraSlug, telefoneBonito } from '../lib/formatar.ts';
import { lerArquivoDaLoja, resumoDaLoja, type LojaPronta } from '../lib/importar.ts';
import { whatsappParaSalvar } from '../lib/painel.ts';

export interface LojaImportada { id: string; nome: string; slug: string; whatsapp: string; convite: string }

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function ImportarLoja({ aoCriar }: { aoCriar: (l: LojaImportada) => void }) {
  const [loja, setLoja] = useState<LojaPronta | null>(null);
  const [slug, setSlug] = useState('');
  const [whats, setWhats] = useState('');
  const [erro, setErro] = useState('');
  const [andamento, setAndamento] = useState('');

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setErro('');
    try {
      const lida = lerArquivoDaLoja(await arquivo.text());
      setLoja(lida); setSlug(lida.slug); setWhats(telefoneBonito(lida.whatsapp));
    } catch (falha) {
      setLoja(null);
      setErro(falha instanceof Error ? falha.message : 'Não consegui abrir o arquivo. Tente de novo.');
    }
  }

  async function criar(e: FormEvent) {
    e.preventDefault();
    if (!loja) return;
    setErro('');
    const whatsapp = whatsappParaSalvar(whats);
    if (!whatsapp) return setErro('WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.');
    try {
      const r = await criarLoja({ ...loja, slug, whatsapp }, setAndamento);
      setLoja(null);
      aoCriar({ id: r.negocio_id, nome: loja.nome, slug, whatsapp, convite: r.convite });
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setAndamento('');
    }
  }

  const r = loja && resumoDaLoja(loja);
  const item = loja && ['barbearia', 'manicure'].includes(loja.segmento) ? ['serviço', 'serviços'] : ['item', 'itens'];
  return (
    <form className="pp-cartao" onSubmit={criar}>
      <h2 className="pp-subtitulo">Importar loja</h2>
      {!loja && (
        <>
          <p className="aviso-suave">Use o arquivo da loja já montada, com fotos, cores e cardápio. Você confere tudo antes de criar.</p>
          <label className="pp-enviar pp-importar">
            <input type="file" accept=".json,application/json" onChange={escolher} />
            <span>Escolher o arquivo da loja</span>
          </label>
        </>
      )}
      {loja && r && (
        <>
          <div className="pp-importar-resumo">
            {loja.aparencia.logo && <img src={loja.aparencia.logo} alt="" />}
            <span className="pp-item-nome">{loja.nome}
              <small>{[plural(r.categorias, 'categoria', 'categorias'), plural(r.itens, item[0], item[1]), plural(r.imagens, 'imagem', 'imagens')].join(', ')}</small>
            </span>
          </div>
          {r.semPreco.length > 0 && (
            <p className="pp-alerta">{r.semPreco.length === 1 ? 'Um item está sem preço e vai entrar desligado' : `${r.semPreco.length} itens estão sem preço e vão entrar desligados`}: {r.semPreco.join(', ')}.
              Coloque o preço no painel e ligue para aparecer na página.</p>
          )}
          <label className="campo">Link da página
            <span className="pp-prefixo"><span>{window.location.host}/</span>
              <input value={slug} onChange={(e) => setSlug(paraSlug(e.target.value))} required minLength={3} disabled={Boolean(andamento)} />
            </span>
          </label>
          <label className="campo">WhatsApp do dono
            <input value={whats} onChange={(e) => setWhats(e.target.value)} inputMode="tel" required disabled={Boolean(andamento)} />
          </label>
        </>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {loja && (
        <>
          <button type="submit" className="botao" disabled={Boolean(andamento)}>{andamento || 'Criar a loja'}</button>
          {andamento
            ? <p className="aviso-suave" role="status">Deixe esta tela aberta até terminar.</p>
            : <button type="button" className="pp-link-botao" onClick={() => { setLoja(null); setErro(''); }}>Escolher outro arquivo</button>}
        </>
      )}
    </form>
  );
}
