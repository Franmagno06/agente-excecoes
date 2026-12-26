import type { CausaId } from '@/dominio/causas'
import type { Consulta } from './consulta'

export type Contexto = { tipo: 'caso'; orderId: string } | { tipo: 'foco'; foco: CausaId } | { tipo: 'livre' }

/** Perguntas da aba Perguntar. A consulta responde sozinha quando a IA está sem cota. */
export const LIVRES: Record<string, Consulta> = {
  'Quais estados têm mais atraso real?': { medida: 'casos', filtros: { tipo: 'atraso entrega' }, agruparPor: 'uf' },
  'O que mudou na IMP-02 em agosto?': { medida: 'casos', filtros: { tipo: 'falha personalizacao', maquina: 'IMP-02' }, agruparPor: 'semana' },
  'Quanto custa repor os itens faltantes?': { medida: 'reposicao', filtros: { tipo: 'item faltante' }, agruparPor: 'cd' },
  'Qual turno tem mais problemas?': { medida: 'casos', filtros: {}, agruparPor: 'turno' },
}
export const DO_CASO = ['Por que esta ação, e não outra?', 'O que acontece se eu recusar?', 'Qual o histórico do cliente?']
export const DA_CAUSA = ['Quanto isso custa?', 'O que acontece se eu recusar?', 'O que ainda precisa ser confirmado?']
