// Dados do negócio. O dono edita nome, WhatsApp, endereço e textos da capa.
// O admin edita também o link da página, a situação e o vencimento (o banco recusa esses campos para o dono).
import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { paraSlug, telefoneBonito } from '../../lib/formatar.ts';
import { erroAmigavel, whatsappParaSalvar } from '../../lib/painel.ts';
import { CAMPOS_NEGOCIO, type NegocioPainel } from './tipos.ts';

export function AbaNegocio({ negocio, ehAdmin, aoSalvar }: {
  negocio: NegocioPainel;
  ehAdmin: boolean;
  aoSalvar: (n: NegocioPainel) => void;
}) {
  const [nome, setNome] = useState(negocio.nome);
  const [whats, setWhats] = useState(telefoneBonito(negocio.whatsapp));
  const [endereco, setEndereco] = useState(negocio.endereco ?? '');
  const [frase, setFrase] = useState(negocio.aparencia.frase ?? '');
  const [subtitulo, setSubtitulo] = useState(negocio.aparencia.subtitulo ?? '');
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
    const dados: Record<string, unknown> = {
      nome: nome.trim(),
      whatsapp,
      endereco: endereco.trim() || null,
      aparencia: { ...negocio.aparencia, frase: frase.trim(), subtitulo: subtitulo.trim() },
    };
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
    <form className="pp-cartao" onSubmit={salvar} onChange={() => setSalvo(false)}>
      <h1 className="titulo pp-titulo">Meu negócio</h1>
      <label className="campo">Nome do negócio
        <input value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} maxLength={60} />
      </label>
      <label className="campo">WhatsApp que recebe os pedidos e agendamentos
        <input value={whats} onChange={(e) => setWhats(e.target.value)} inputMode="tel" placeholder="84 99999-0000" required />
      </label>
      <label className="campo">Endereço
        <input value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro" />
      </label>
      <label className="campo">Frase de capa
        <input value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="Escolha seu horário" maxLength={60} />
      </label>
      <label className="campo">Texto abaixo da frase
        <input value={subtitulo} onChange={(e) => setSubtitulo(e.target.value)} placeholder="Opcional" maxLength={120} />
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
  );
}
