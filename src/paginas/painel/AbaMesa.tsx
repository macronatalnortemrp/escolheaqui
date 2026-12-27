// Ajustes > Pedidos na mesa (lanchonete): comandas, QR code, como identificar, como aceitar e quando receber.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CAMPOS_MESA, MESA_PADRAO, type ConfigMesa } from '../../lib/mesa.ts';
import { supabase } from '../../lib/supabase.ts';
import { Quantidade } from '../../componentes/Quantidade.tsx';
import { ImprimirQr } from './ImprimirQr.tsx';
import type { PropsTela } from './tipos.ts';
import { useTelas } from './useTelas.ts';

const EXPLICA: Record<ConfigMesa['identificacao'], string> = {
  mesa: 'Cada mesa tem um número fixo.',
  objeto: 'O número fica no porta-guardanapo ou na plaquinha. Se ele mudar de mesa, o número vai junto.',
  nome: 'Sem número: a comanda é aberta com o nome do cliente, e você chama quando ficar pronto.',
};

function Escolher<T extends string>({ titulo, opcoes, valor, aoMudar, children }: {
  titulo: string; opcoes: [T, string][]; valor: T; aoMudar: (v: T) => void; children?: ReactNode;
}) {
  return (
    <div className="pp-pergunta">
      <strong>{titulo}</strong>
      <div className="pp-segmentado" role="group" aria-label={titulo}>
        {opcoes.map(([id, nome]) => <button key={id} type="button" aria-pressed={valor === id} onClick={() => aoMudar(id)}>{nome}</button>)}
      </div>
      {children && <p className="aviso-suave">{children}</p>}
    </div>
  );
}

export function AbaMesa({ negocio, mesa, aoSalvarMesa, definirTopo, irPara }: PropsTela) {
  const { tela, ir, voltar } = useTelas<'ajustes' | 'imprimir'>('mesa', 'ajustes');
  const salvo = mesa ?? MESA_PADRAO;
  const [c, setC] = useState<ConfigMesa>(salvo);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const mudou = (Object.keys(c) as (keyof ConfigMesa)[]).some((k) => c[k] !== salvo[k]);
  const mudar = (parte: Partial<ConfigMesa>) => { setOk(false); setErro(''); setC((x) => ({ ...x, ...parte })); };

  const imprimindo = tela === 'imprimir' && salvo.ativo && salvo.qr;
  const voltarRef = useRef(voltar);
  voltarRef.current = voltar;
  useEffect(() => {
    definirTopo(imprimindo ? { titulo: 'Imprimir os QR codes', aoVoltar: () => voltarRef.current() } : null);
    return () => definirTopo(null);
  }, [imprimindo, definirTopo]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setOk(false); setSalvando(true);
    // Desligar com conta aberta esconderia o que falta receber
    if (salvo.ativo && !c.ativo) {
      const { count, error } = await supabase.from('comandas').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id).eq('status', 'aberta');
      if (error || count) {
        setSalvando(false);
        return setErro(error ? 'Não foi possível conferir as comandas. Tente de novo.' : `Há ${count === 1 ? '1 comanda aberta' : `${count} comandas abertas`}. Feche ou cancele antes de desligar.`);
      }
    }
    const { data, error } = await supabase.from('atendimento_mesa').upsert({ negocio_id: negocio.id, ...c }).select(CAMPOS_MESA).single();
    setSalvando(false);
    if (error || !data) return setErro('Não foi possível salvar. Tente de novo.');
    aoSalvarMesa(data as unknown as ConfigMesa);
    setOk(true);
  }

  if (imprimindo) return <ImprimirQr negocio={negocio} mesa={salvo} />;

  return (
    <form className="pp-form-item" onSubmit={salvar}>
      <section className="pp-cartao">
        <label className="pp-chave">
          <span><strong>Usar comandas</strong><small>A equipe lança os pedidos de quem está na loja</small></span>
          <span className="pp-interruptor"><input type="checkbox" checked={c.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} /></span>
        </label>
        {c.ativo && (
          <label className="pp-chave">
            <span><strong>Cliente também pede pelo QR code</strong><small>{c.qr ? 'O pedido dele aparece em Pedidos, com o número' : 'Desligado, só a equipe lança'}</small></span>
            <span className="pp-interruptor"><input type="checkbox" checked={c.qr} onChange={(e) => mudar({ qr: e.target.checked })} /></span>
          </label>
        )}
      </section>
      {c.ativo && (
        <>
          <section className="pp-cartao">
            <Escolher titulo="O que identifica a comanda" valor={c.identificacao} aoMudar={(identificacao) => mudar({ identificacao })}
              opcoes={[['mesa', 'Mesa'], ['objeto', 'Objeto'], ['nome', 'Só o nome']]}>{EXPLICA[c.identificacao]}</Escolher>
            {c.identificacao !== 'nome' && (
              <div className="pp-chave">
                <strong>Quantos números</strong>
                <Quantidade valor={c.quantidade} max={200} aoMudar={(quantidade) => mudar({ quantidade })} />
              </div>
            )}
          </section>
          <section className="pp-cartao">
            {c.qr && <Escolher titulo="Pedido feito pelo QR code" valor={c.aceite} aoMudar={(aceite) => mudar({ aceite })}
              opcoes={[['manual', 'Eu aceito antes'], ['automatico', 'Entra direto']]} />}
            <Escolher titulo="Quando o cliente paga" valor={c.pagamento} aoMudar={(pagamento) => mudar({ pagamento })}
              opcoes={[['final', 'No final'], ['na_hora', 'Na hora do pedido']]}>
              {c.pagamento === 'na_hora' && 'Quando tudo estiver pago e entregue, a comanda se fecha sozinha.'}
            </Escolher>
          </section>
        </>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {ok && <p className="pp-ok" role="status">{salvo.ativo ? 'Alterações salvas. As comandas estão no menu.' : 'Alterações salvas. As comandas estão desligadas.'}</p>}
      <button type="submit" className="botao" disabled={salvando || !mudou}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      {c.ativo && c.qr && (
        <>
          <button type="button" className="botao secundario" disabled={mudou} onClick={() => ir('imprimir')}>Imprimir os QR codes</button>
          {mudou && <p className="aviso-suave">Salve antes de imprimir.</p>}
        </>
      )}
      {ok && salvo.ativo && <button type="button" className="pp-link-botao" onClick={() => irPara('comandas')}>Ver as comandas</button>}
      <p className="aviso-suave">Começa com o QR code desligado e pagamento no final. Mude quando quiser.</p>
    </form>
  );
}
