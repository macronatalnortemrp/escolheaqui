// Meu negócio: nome, WhatsApp e endereço (dono e admin).
// O link da página o dono só vê e copia; para trocar, pede ao Escolhe Aqui pelo WhatsApp.
// O admin troca o link, a situação e o vencimento (o banco recusa esses campos para o dono).
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { paraSlug, telefoneBonito } from '../../lib/formatar.ts';
import { erroAmigavel, whatsappParaSalvar } from '../../lib/painel.ts';
import { linkWhatsApp } from '../../lib/whatsapp.ts';
import { CAMPOS_NEGOCIO, type NegocioPainel, type PropsTela } from './tipos.ts';

function LinkDoDono({ negocio }: { negocio: NegocioPainel }) {
  const [suporte, setSuporte] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const link = `${window.location.host}/${negocio.slug}`;

  useEffect(() => {
    void supabase.from('plataforma_config').select('whatsapp_suporte').maybeSingle().then(({ data }) => {
      setSuporte((data as { whatsapp_suporte: string | null } | null)?.whatsapp_suporte ?? null);
    });
  }, []);

  const copiar = async () => {
    try { await navigator.clipboard.writeText(`https://${link}`); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sem permissão: o link continua visível */ }
  };
  const pedido = `Olá! Sou de ${negocio.nome} e quero trocar o link da minha página (hoje ${link}). O novo link seria: `;

  return (
    <section className="pp-cartao">
      <h2 className="pp-subtitulo">Link da sua página</h2>
      <div className="pp-link-fixo">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        <span>{window.location.host}/<strong>{negocio.slug}</strong></span>
        <button type="button" className="pp-acao" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar'}</button>
      </div>
      <p className="aviso-suave">O link é definido pelo Escolhe Aqui. Para trocar, peça pelo WhatsApp e a gente avisa quando estiver pronto.</p>
      {suporte && <a className="botao whatsapp" href={linkWhatsApp(suporte, pedido)} target="_blank" rel="noopener">Pedir troca do link</a>}
    </section>
  );
}

export function AbaNegocio({ negocio, ehAdmin, aoSalvar }: PropsTela) {
  const [nome, setNome] = useState(negocio.nome);
  const [whats, setWhats] = useState(telefoneBonito(negocio.whatsapp));
  const [endereco, setEndereco] = useState(negocio.endereco ?? '');
  const [slug, setSlug] = useState(negocio.slug);
  const [status, setStatus] = useState(negocio.status);
  const [vence, setVence] = useState(negocio.vence_em ?? '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);

  const slugMudou = slug !== negocio.slug;
  const host = window.location.host;

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setSalvo(false);
    const whatsapp = whatsappParaSalvar(whats);
    if (!whatsapp) return setErro('WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.');
    const dados: Record<string, unknown> = { nome: nome.trim(), whatsapp, endereco: endereco.trim() || null };
    if (ehAdmin) Object.assign(dados, { slug, status, vence_em: vence || null });
    setSalvando(true);
    const { data, error } = await supabase.from('negocios').update(dados).eq('id', negocio.id).select(CAMPOS_NEGOCIO).single();
    setSalvando(false);
    if (error || !data) return setErro(erroAmigavel(error?.message ?? ''));
    aoSalvar(data as NegocioPainel);
    setWhats(telefoneBonito((data as NegocioPainel).whatsapp));
    setSalvo(true);
  }

  return (
    <>
      <form className="pp-cartao" onSubmit={salvar} onChange={() => setSalvo(false)}>
        <label className="campo">Nome do negócio
          <input value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} maxLength={60} />
        </label>
        <label className="campo">WhatsApp que recebe os pedidos e agendamentos
          <input value={whats} onChange={(e) => setWhats(e.target.value)} inputMode="tel" placeholder="84 99999-0000" required />
        </label>
        <label className="campo">Endereço
          <input value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro" />
        </label>

        {ehAdmin && (
          <fieldset className="pp-admin">
            <legend>Só o administrador vê</legend>
            <label className="campo">Link da página
              <span className="pp-prefixo"><span>{host}/</span>
                <input value={slug} onChange={(e) => setSlug(paraSlug(e.target.value))} required minLength={3} maxLength={40} />
              </span>
            </label>
            {slugMudou && (
              <p className="pp-alerta">O link antigo, {host}/{negocio.slug}, deixa de funcionar quando você salvar. Avise o cliente para trocar o link na bio e nos anúncios.</p>
            )}
            <div className="duas">
              <label className="campo">Situação
                <select value={status} onChange={(e) => setStatus(e.target.value as NegocioPainel['status'])}>
                  <option value="teste">Em teste</option>
                  <option value="ativo">Ativo</option>
                  <option value="suspenso">Suspenso</option>
                  <option value="desativado">Desativado</option>
                </select>
              </label>
              <label className="campo">Vencimento
                <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} />
              </label>
            </div>
          </fieldset>
        )}

        {erro && <p className="erro" role="alert">{erro}</p>}
        {salvo && <p className="pp-ok" role="status">Alterações salvas.</p>}
        <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
      </form>
      {!ehAdmin && <LinkDoDono negocio={negocio} />}
    </>
  );
}
