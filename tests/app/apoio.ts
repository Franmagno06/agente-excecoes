import { NextRequest } from 'next/server'
import { focoDo } from '@/dominio/focos'
import { calcularCaso } from '@/dominio/risco'
import type { Pedido } from '@/dominio/tipos'
import { criarMemoria } from '@/dados/memoria'
import type { Repositorio } from '@/dados/repositorio'
import { cliente, pedido, transporte } from '../ficticios'

export const ANA = '11111111-1111-4111-8111-111111111111'
export const BIA = '22222222-2222-4222-8222-222222222222'

export const criarCaso = (p: Partial<Pedido> = {}, receita = 2345.67) => {
  const base = pedido({ tipo: 'extravio', customerId: 'CLI-SECRETO', ...p })
  return { ...calcularCaso(base, cliente({ customerId: base.customerId, receita }), transporte({ frete: 41 })), foco: focoDo(base) }
}
/** Faz as rotas usarem um repositório em memória com estes casos. */
export function usarRepositorio(casos: ReturnType<typeof criarCaso>[], agora?: () => number): Repositorio {
  const repo = criarMemoria(casos, agora)
  ;(globalThis as { repositorio?: Repositorio }).repositorio = repo
  return repo
}
export const postar = (corpo: unknown, sessao: string | null = ANA) =>
  new NextRequest('http://localhost/api', {
    method: 'POST', headers: sessao ? { cookie: `sessao=${sessao}` } : {},
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  })
