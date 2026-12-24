// Programa de fidelidade e cartões dos clientes que aparecem na tela (agenda ou pedidos).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { CAMPOS_PROGRAMA, linkDoCartao, telNormal, textoDoCartao, unidadeDo, type ClienteFiel, type Programa } from '../../lib/fidelidade.ts';
import type { NegocioPainel } from './tipos.ts';

export function useFidelidade(negocio: NegocioPainel, telefones: string[]) {
  const [programa, setPrograma] = useState<Programa | null>(null);
  const [clientes, setClientes] = useState<ClienteFiel[]>([]);
  const unidade = useMemo(() => unidadeDo(negocio), [negocio]);

  useEffect(() => {
    void supabase.from('fidelidades').select(CAMPOS_PROGRAMA).eq('negocio_id', negocio.id).maybeSingle()
      .then(({ data }) => setPrograma((data as unknown as Programa | null) ?? null));
  }, [negocio.id]);

  // Os telefones viram um texto só para a busca repetir apenas quando a lista muda de verdade
  const chave = [...new Set(telefones.map(telNormal).filter(Boolean))].sort().join(',');
  const recarregar = useCallback(async () => {
    if (!programa || !chave) return setClientes([]);
    const { data } = await supabase.rpc('clientes_fidelidade', { p_negocio: negocio.id, p_busca: null, p_tels: chave.split(',') });
    if (Array.isArray(data)) setClientes(data as ClienteFiel[]);
  }, [programa, chave, negocio.id]);
  useEffect(() => { void recarregar(); }, [recarregar]);

  const clienteDo = (tel: string) => { const t = telNormal(tel); return t ? clientes.find((c) => c.tel === t) ?? null : null; };
  /** Trecho para o fim da mensagem de WhatsApp; vazio se não há cartão ou o programa está desligado e sem prêmio. */
  const recado = (tel: string) => {
    const c = clienteDo(tel);
    if (!programa || !c || (!programa.ativo && !c.premios.length)) return '';
    return `\n\n${textoDoCartao(c, programa, unidade, linkDoCartao(window.location.origin, negocio.slug, c.token))}`;
  };
  return { programa, ligado: programa?.ativo === true, unidade, clienteDo, recado, recarregar };
}

/** Frase para os erros das funções de fidelidade. */
export function erroFidelidade(msg: string): string {
  if (/PREMIO_NAO_CABE/.test(msg)) return 'Este prêmio não pode entrar aqui: confira se já não há um desconto ou se o atendimento já foi concluído.';
  if (/PREMIO_INDISPONIVEL|PREMIO_JA_USADO/.test(msg)) return 'Este prêmio já foi usado ou venceu. Atualize a página.';
  if (/TELEFONE_INVALIDO/.test(msg)) return 'WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.';
  return 'Não foi possível atualizar. Tente de novo.';
}
