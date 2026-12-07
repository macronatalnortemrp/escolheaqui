// Folgas e feriados: dias (ou horas) em que uma pessoa, ou o negócio todo, não atende.
// A página pública deixa de oferecer esses horários; o que já estava marcado continua marcado.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { hojeNoFuso } from '../../lib/datas.ts';
import { descreverBloqueio } from '../../lib/equipe.ts';
import type { NegocioPainel } from './tipos.ts';

interface Bloqueio { id: string; profissional_id: string | null; periodo: string; motivo: string | null }

export function FolgasEFeriados({ negocio, equipe }: { negocio: NegocioPainel; equipe: { id: string; nome: string }[] }) {
  const hoje = hojeNoFuso(negocio.fuso);
  const [lista, setLista] = useState<Bloqueio[] | null>(null);
  const [quem, setQuem] = useState<string>(''); // '' = o negócio todo
  const [de, setDe] = useState(hoje);
  const [ate, setAte] = useState(hoje);
  const [soHoras, setSoHoras] = useState(false);
  const [hIni, setHIni] = useState('13:00');
  const [hFim, setHFim] = useState('18:00');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    // Só o que ainda não terminou
    const { data, error } = await supabase.from('bloqueios').select('id, profissional_id, periodo, motivo')
      .eq('negocio_id', negocio.id).overlaps('periodo', `[${new Date().toISOString()},)`).order('periodo');
    if (error) return setErro('Não foi possível carregar as folgas. Tente de novo.');
    setLista((data ?? []) as Bloqueio[]);
  }, [negocio.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setAviso('');
    if (!de) return setErro('Escolha o dia.');
    const fim = soHoras ? de : (ate || de);
    if (fim < de) return setErro('O último dia precisa ser depois do primeiro.');
    if (soHoras && hIni >= hFim) return setErro('O fim precisa ser depois do início.');
    setSalvando(true);
    const { data, error } = await supabase.rpc('criar_bloqueio', {
      p_negocio: negocio.id, p_profissional: quem || null, p_de: de, p_ate: fim,
      p_hora_inicio: soHoras ? hIni : null, p_hora_fim: soHoras ? hFim : null, p_motivo: motivo.trim() || null,
    });
    setSalvando(false);
    if (error) return setErro(/PERIODO/.test(error.message) ? 'Confira as datas e os horários.' : 'Não foi possível salvar. Tente de novo.');
    const conflitos = (data as { conflitos: number }).conflitos;
    setAviso(conflitos
      ? `Salvo. ${conflitos === 1 ? 'Já existe 1 horário marcado' : `Já existem ${conflitos} horários marcados`} nesse período: ${conflitos === 1 ? 'ele continua' : 'eles continuam'} na agenda. Avise o cliente ou remarque.`
      : 'Salvo. Esses horários saíram da página.');
    setMotivo('');
    void carregar();
  }

  async function remover(id: string) {
    setErro(''); setAviso('');
    const { error } = await supabase.from('bloqueios').delete().eq('id', id);
    if (error) return setErro('Não foi possível remover. Tente de novo.');
    setLista((l) => (l ?? []).filter((b) => b.id !== id));
  }

  const nomeDe = (id: string | null) => (id ? equipe.find((p) => p.id === id)?.nome ?? 'Profissional' : 'Todos');

  return (
    <section className="pp-cartao" aria-labelledby="folgas-titulo">
      <h2 className="pp-subtitulo" id="folgas-titulo">Folgas e feriados</h2>
      <p className="aviso-suave">Um dia de folga, um feriado, uma consulta: escolha quem e quando. A página para de oferecer esses horários.</p>

      {lista && lista.length > 0 && (
        <ul className="pp-folgas">
          {lista.map((b) => (
            <li key={b.id}>
              <span>
                <strong>{descreverBloqueio(b.periodo, negocio.fuso)}</strong>
                <small>{nomeDe(b.profissional_id)}{b.motivo ? ` · ${b.motivo}` : ''}</small>
              </span>
              <button type="button" className="pp-link-botao" onClick={() => remover(b.id)} aria-label={`Remover folga de ${descreverBloqueio(b.periodo, negocio.fuso)}`}>Remover</button>
            </li>
          ))}
        </ul>
      )}
      {lista?.length === 0 && <p className="vazio">Nenhuma folga ou feriado marcado.</p>}

      <form className="pp-folga-form" onSubmit={salvar}>
        {equipe.length > 1 && (
          <label className="campo">Quem
            <select value={quem} onChange={(e) => setQuem(e.target.value)}>
              <option value="">Todos (o negócio fecha)</option>
              {equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </label>
        )}
        <div className="pp-segmentado" role="group" aria-label="Duração">
          <button type="button" aria-pressed={!soHoras} onClick={() => setSoHoras(false)}>Dia inteiro</button>
          <button type="button" aria-pressed={soHoras} onClick={() => setSoHoras(true)}>Só algumas horas</button>
        </div>
        {soHoras ? (
          <>
            <label className="campo">Dia<input type="date" value={de} min={hoje} onChange={(e) => setDe(e.target.value)} required /></label>
            <span className="pp-faixa-hora pp-folga-horas">
              <input type="time" step={900} value={hIni} aria-label="Começa" onChange={(e) => setHIni(e.target.value)} />
              <span>às</span>
              <input type="time" step={900} value={hFim} aria-label="Termina" onChange={(e) => setHFim(e.target.value)} />
            </span>
          </>
        ) : (
          <div className="duas">
            <label className="campo">De<input type="date" value={de} min={hoje} onChange={(e) => { setDe(e.target.value); if (e.target.value > ate) setAte(e.target.value); }} required /></label>
            <label className="campo">Até<input type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} required /></label>
          </div>
        )}
        <label className="campo">Motivo (opcional, só você vê)<input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={60} placeholder="Ex.: Natal, consulta, viagem" /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {aviso && <p className="pp-ok" role="status">{aviso}</p>}
        <button type="submit" className="botao secundario" disabled={salvando}>{salvando ? 'Salvando…' : 'Marcar folga'}</button>
      </form>
    </section>
  );
}
