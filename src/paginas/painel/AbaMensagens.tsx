// Mensagens que o dono manda ao cliente pelo botão "Avisar no WhatsApp" da agenda:
// confirmação do horário e agradecimento depois do atendimento.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { MODELOS, VARIAVEIS, preencherMensagem, textoDaMensagem, type DadosMensagem, type TipoMensagem } from '../../lib/mensagens.ts';
import { CAMPOS_NEGOCIO, type NegocioPainel, type PropsTela } from './tipos.ts';

const BLOCOS: { tipo: TipoMensagem; titulo: string; quando: string }[] = [
  { tipo: 'confirmacao', titulo: 'Confirmação do horário', quando: 'Quando você confirma uma reserva' },
  { tipo: 'agradecimento', titulo: 'Agradecimento', quando: 'Depois que o cliente foi atendido' },
];

function BlocoMensagem({ titulo, quando, texto, exemplo, aoMudar, padrao }: {
  titulo: string; quando: string; texto: string; exemplo: DadosMensagem; padrao: string; aoMudar: (t: string) => void;
}) {
  const campo = useRef<HTMLTextAreaElement | null>(null);
  const id = `msg-${titulo.replace(/\W/g, '')}`;

  // Insere a informação onde está o cursor (ou no fim, se o campo nunca recebeu foco)
  const inserir = (chave: string) => {
    const el = campo.current;
    const marca = `{${chave}}`;
    const ini = el?.selectionStart ?? texto.length;
    const fim = el?.selectionEnd ?? texto.length;
    const novo = texto.slice(0, ini) + marca + texto.slice(fim);
    aoMudar(novo);
    requestAnimationFrame(() => { if (el) { el.focus(); el.selectionStart = el.selectionEnd = ini + marca.length; } });
  };

  return (
    <section className="pp-cartao">
      <div><h2 className="pp-subtitulo">{titulo}</h2><span className="aviso-suave">{quando}</span></div>
      <label className="sr" htmlFor={id}>{titulo}</label>
      <textarea id={id} ref={campo} className="pp-texto" value={texto} onChange={(e) => aoMudar(e.target.value)} rows={7} maxLength={1000} />
      <span className="aviso-suave">Toque para colocar no texto, onde está o cursor:</span>
      <div className="pp-chips">
        {VARIAVEIS.map((v) => <button key={v.chave} type="button" className="pp-chip-botao" onClick={() => inserir(v.chave)}>{v.rotulo}</button>)}
      </div>
      <div className="pp-whats">
        <span>Como o cliente recebe</span>
        <p className="pp-bolha">{preencherMensagem(texto, exemplo) || ' '}</p>
      </div>
      {texto !== padrao && <button type="button" className="pp-link-botao pp-esquerda" onClick={() => aoMudar(padrao)}>Voltar ao texto padrão</button>}
    </section>
  );
}

export function AbaMensagens({ negocio, aoSalvar }: PropsTela) {
  const [textos, setTextos] = useState<Record<TipoMensagem, string>>(() => ({
    confirmacao: textoDaMensagem('confirmacao', negocio.mensagens),
    agradecimento: textoDaMensagem('agradecimento', negocio.mensagens),
  }));
  const [profissional, setProfissional] = useState('Ana');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);

  // O exemplo usa o nome de quem atende de verdade, quando há uma pessoa só
  useEffect(() => {
    void supabase.from('profissionais').select('nome').eq('negocio_id', negocio.id).eq('ativo', true).then(({ data }) => {
      if (data && data.length >= 1) setProfissional((data[0] as { nome: string }).nome);
    });
  }, [negocio.id]);

  const exemplo: DadosMensagem = {
    cliente: 'Fernanda', dia: 'sábado, 12/12', hora: '14:30', servicos: 'Mão e pé', profissional,
    valor: 'R$ 50,00', endereco: negocio.endereco ?? '', negocio: negocio.nome,
  };

  async function salvar() {
    setErro(''); setSalvo(false);
    if (BLOCOS.some((b) => !textos[b.tipo].trim())) return setErro('A mensagem não pode ficar vazia. Use "Voltar ao texto padrão" se quiser recomeçar.');
    setSalvando(true);
    // Guardar só o que foi personalizado: assim, se o texto padrão melhorar, quem não mexeu recebe a melhoria
    const mensagens = Object.fromEntries(BLOCOS.map((b) => [b.tipo, textos[b.tipo] === MODELOS[b.tipo] ? '' : textos[b.tipo]]));
    const { data, error } = await supabase.from('negocios').update({ mensagens }).eq('id', negocio.id).select(CAMPOS_NEGOCIO).single();
    setSalvando(false);
    if (error || !data) return setErro('Não foi possível salvar. Tente de novo.');
    aoSalvar(data as NegocioPainel);
    setSalvo(true);
  }

  return (
    <>
      <p className="aviso-suave">Estas mensagens saem do seu WhatsApp quando você toca em Avisar no WhatsApp, na agenda.</p>
      {BLOCOS.map((b) => (
        <BlocoMensagem key={b.tipo} titulo={b.titulo} quando={b.quando} texto={textos[b.tipo]} exemplo={exemplo} padrao={MODELOS[b.tipo]}
          aoMudar={(t) => { setSalvo(false); setTextos((x) => ({ ...x, [b.tipo]: t })); }} />
      ))}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {salvo && <p className="pp-ok" role="status">Mensagens salvas.</p>}
      <button type="button" className="botao" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar mensagens'}</button>
    </>
  );
}
