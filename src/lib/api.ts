// Acesso ao banco pela página pública. Só lê o que as regras de segurança liberam
// e grava apenas pelas funções criar_agendamento / criar_pedido.
import { supabase } from './supabase.ts';
import type { AgendamentoCriado } from './whatsapp.ts';
import { CAMPOS_IDENTIDADE, type Identidade } from './identidade.ts';

export interface Negocio {
  id: string;
  slug: string;
  nome: string;
  tema: string;
  modulos: string[];
  recursos: Record<string, unknown>;
  whatsapp: string;
  endereco: string | null;
  fuso: string;
}

export interface Servico {
  id: string;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  duracao_min: number;
}

export interface Profissional {
  id: string;
  nome: string;
  foto_url: string | null;
}

export interface DadosAgenda {
  negocio: Negocio;
  identidade: Identidade | null;
  servicos: Servico[];
  profissionais: Profissional[];
  diasAbertos: number[]; // 0 = domingo
}

export interface Horario {
  slot_inicio: string;
  slot_fim: string;
  slot_profissional: string;
  slot_profissional_nome: string;
}

/** Carrega tudo que a página de agendamento precisa. null = negócio não existe ou está fora do ar. */
export async function carregarAgenda(slug: string): Promise<DadosAgenda | null> {
  const { data: negocio, error } = await supabase
    .from('negocios')
    .select('id, slug, nome, tema, modulos, recursos, whatsapp, endereco, fuso')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  if (!negocio) return null;

  const [servicos, profissionais, expedientes, identidade] = await Promise.all([
    supabase.from('itens').select('id, nome, descricao, preco_centavos, duracao_min')
      .eq('negocio_id', negocio.id).eq('tipo', 'servico').eq('ativo', true).order('ordem'),
    supabase.from('profissionais').select('id, nome, foto_url')
      .eq('negocio_id', negocio.id).eq('ativo', true).order('ordem'),
    supabase.from('expedientes').select('dia_semana').eq('negocio_id', negocio.id),
    supabase.from('identidades').select(CAMPOS_IDENTIDADE).eq('negocio_id', negocio.id).maybeSingle(),
  ]);
  for (const r of [servicos, profissionais, expedientes]) if (r.error) throw r.error;

  return {
    negocio: negocio as Negocio,
    identidade: (identidade.data ?? null) as Identidade | null,
    servicos: (servicos.data ?? []) as Servico[],
    profissionais: (profissionais.data ?? []) as Profissional[],
    diasAbertos: [...new Set((expedientes.data ?? []).map((e: { dia_semana: number }) => e.dia_semana))],
  };
}

export async function buscarHorarios(negocioId: string, data: string, servicos: string[], profissional: string | null): Promise<Horario[]> {
  const { data: linhas, error } = await supabase.rpc('horarios_livres', {
    p_negocio: negocioId,
    p_data: data,
    p_servicos: servicos,
    p_profissional: profissional,
  });
  if (error) throw error;
  return (linhas ?? []) as Horario[];
}

export interface PedidoAgendamento {
  servicos: string[];
  profissional_id: string | null;
  inicio: string;
  local: 'estabelecimento' | 'domicilio';
  endereco?: string;
  cor_esmalte?: string;
  observacao?: string;
  cliente_nome: string;
  cliente_tel: string;
}

export async function reservar(slug: string, dados: PedidoAgendamento): Promise<AgendamentoCriado> {
  const { data, error } = await supabase.rpc('criar_agendamento', { p_slug: slug, p_dados: dados });
  if (error) throw error;
  return data as AgendamentoCriado;
}
