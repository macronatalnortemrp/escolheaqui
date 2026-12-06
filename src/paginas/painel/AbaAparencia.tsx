// Aparência da página: logo, foto de fundo (com película para o texto aparecer), fonte do título e textos da capa.
// As fotos são reduzidas no aparelho e vão para o Storage (bucket "midia", pasta do negócio).
import { useEffect, useState, type ChangeEvent, type CSSProperties } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { reduzirImagem } from '../../lib/imagem.ts';
import { ESCURECER_PADRAO, type Aparencia } from '../../lib/aparencia.ts';
import { FONTES, GRUPOS, carregarFontes, estiloDaFonte } from '../../lib/fontes.ts';
import { Capa } from '../../componentes/Capa.tsx';
import { CAMPOS_NEGOCIO, type NegocioPainel, type PropsTela } from './tipos.ts';

const PREFIXO_PUBLICO = '/storage/v1/object/public/midia/';
const caminhoNoStorage = (url?: string) => (url && url.includes(PREFIXO_PUBLICO) ? decodeURIComponent(url.split(PREFIXO_PUBLICO)[1]) : null);

type Campo = 'logo_url' | 'fundo_url';

export function AbaAparencia({ negocio, aoSalvar }: PropsTela) {
  const [ap, setAp] = useState<Aparencia>(() => ({ escurecer: ESCURECER_PADRAO, ...negocio.aparencia }));
  const [enviando, setEnviando] = useState<Campo | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [enviadas, setEnviadas] = useState<string[]>([]); // fotos subidas nesta visita, para limpar as que não ficarem

  useEffect(() => { carregarFontes(FONTES); }, []);
  const mudar = (parte: Partial<Aparencia>) => { setSalvo(false); setAp((a) => ({ ...a, ...parte })); };

  async function subir(campo: Campo, e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setErro('');
    setEnviando(campo);
    try {
      const blob = await reduzirImagem(arquivo, campo === 'logo_url' ? 512 : 1600);
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const caminho = `${negocio.id}/${campo === 'logo_url' ? 'logo' : 'fundo'}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('midia').upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (error) throw error;
      const url = supabase.storage.from('midia').getPublicUrl(caminho).data.publicUrl;
      setEnviadas((l) => [...l, caminho]);
      mudar({ [campo]: url });
    } catch (falha) {
      const msg = falha instanceof Error ? falha.message : '';
      setErro(/IMAGEM|NAO_E/.test(msg) ? 'Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.' : 'Não foi possível enviar a imagem. Confira a internet e tente de novo.');
    } finally {
      setEnviando(null);
    }
  }

  async function salvar() {
    setErro(''); setSalvo(false); setSalvando(true);
    const nova: Aparencia = { ...negocio.aparencia, ...ap, frase: (ap.frase ?? '').trim(), subtitulo: (ap.subtitulo ?? '').trim() };
    const { data, error } = await supabase.from('negocios').update({ aparencia: nova }).eq('id', negocio.id).select(CAMPOS_NEGOCIO).single();
    setSalvando(false);
    if (error || !data) return setErro('Não foi possível salvar. Tente de novo.');
    // Apaga do Storage as fotos que saíram de uso: as antigas trocadas e as subidas e descartadas agora
    const emUso = [caminhoNoStorage(nova.logo_url), caminhoNoStorage(nova.fundo_url)];
    const antigas = [caminhoNoStorage(negocio.aparencia.logo_url), caminhoNoStorage(negocio.aparencia.fundo_url)];
    const sobras = [...antigas, ...enviadas].filter((c): c is string => Boolean(c) && !emUso.includes(c));
    if (sobras.length) void supabase.storage.from('midia').remove(sobras);
    setEnviadas([]);
    aoSalvar(data as NegocioPainel);
    setSalvo(true);
  }

  const amostra = (ap.frase || negocio.nome).split(' ').slice(0, 2).join(' ');

  return (
    <>
      <div className="pp-previa" data-tema={negocio.tema}>
        <Capa previa nome={negocio.nome} aparencia={ap} endereco={negocio.endereco} tituloPadrao={negocio.modulos.includes('agendamento') ? 'Escolha seu horário' : 'Faça seu pedido'} />
        <p className="aviso-suave">Prévia da sua página. Só muda para as clientes quando você salvar.</p>
      </div>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Imagens</h2>
        <div className="duas">
          {(['logo_url', 'fundo_url'] as Campo[]).map((campo) => (
            <div key={campo} className="pp-imagem">
              <label className="pp-enviar">
                <input type="file" accept="image/*" onChange={(e) => subir(campo, e)} disabled={enviando !== null} />
                {ap[campo]
                  ? <img src={ap[campo] as string} alt="" className={campo === 'logo_url' ? 'redonda' : ''} />
                  : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>}
                <strong>{enviando === campo ? 'Enviando…' : ap[campo] ? 'Trocar' : campo === 'logo_url' ? 'Logo' : 'Foto de fundo'}</strong>
                <small>{campo === 'logo_url' ? 'Quadrada, aparece redonda' : 'Em pé fica melhor'}</small>
              </label>
              {ap[campo] && <button type="button" className="pp-link-botao" onClick={() => mudar({ [campo]: '' })}>Tirar</button>}
            </div>
          ))}
        </div>
        {ap.fundo_url && (
          <label className="campo">Escurecer a foto para o texto aparecer: {ap.escurecer ?? ESCURECER_PADRAO}%
            <input type="range" min={0} max={80} step={5} value={ap.escurecer ?? ESCURECER_PADRAO} onChange={(e) => mudar({ escurecer: Number(e.target.value) })} />
          </label>
        )}
        <p className="aviso-suave">A foto é reduzida no seu aparelho antes de enviar, então a página continua leve.</p>
      </section>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Fonte do título</h2>
        {GRUPOS.map((g) => (
          <div key={g} className="pp-grupo-fontes" role="group" aria-label={g}>
            <span className="aviso-suave">{g}</span>
            <div className="pp-fontes">
              {FONTES.filter((f) => f.grupo === g).map((f) => (
                <button key={f.id} type="button" className="pp-fonte" aria-pressed={ap.fonte === f.id} onClick={() => mudar({ fonte: f.id })}>
                  <span style={estiloDaFonte(f) as CSSProperties}>{amostra}</span>
                  <small>{f.nome}</small>
                </button>
              ))}
            </div>
          </div>
        ))}
        {ap.fonte && <button type="button" className="pp-link-botao pp-esquerda" onClick={() => mudar({ fonte: undefined })}>Voltar à fonte do tema</button>}
      </section>

      <section className="pp-cartao">
        <label className="campo">Frase de capa
          <input value={ap.frase ?? ''} onChange={(e) => mudar({ frase: e.target.value })} placeholder="Escolha seu horário" maxLength={60} />
        </label>
        <label className="campo">Texto abaixo da frase
          <input value={ap.subtitulo ?? ''} onChange={(e) => mudar({ subtitulo: e.target.value })} placeholder="Opcional" maxLength={120} />
        </label>
      </section>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {salvo && <p className="pp-ok" role="status">Aparência salva. Já está valendo na sua página.</p>}
      <button type="button" className="botao" onClick={salvar} disabled={salvando || enviando !== null}>{salvando ? 'Salvando…' : 'Salvar aparência'}</button>
    </>
  );
}
