import type { NextRequest } from 'next/server'
import type { z } from 'zod'
import { repositorio } from '@/dados'
import type { Repositorio } from '@/dados/repositorio'
import { COOKIE_SESSAO } from '@/proxy'

export const recusar = (status: number, erro: string) => Response.json({ erro }, { status })

/** Confere sessão e corpo antes de chamar a rota. Falhas inesperadas viram um aviso, sem detalhes internos. */
export const rota = <T>(esquema: z.ZodType<T> | null, tratar: (repo: Repositorio, sessao: string, corpo: T) => Promise<Response>) =>
  async (req: NextRequest): Promise<Response> => {
    const sessao = req.cookies.get(COOKIE_SESSAO)?.value
    if (!sessao) return recusar(400, 'Sessão não encontrada. Recarregue a página.')
    const corpo = esquema?.safeParse(await req.json().catch(() => null))
    if (corpo && !corpo.success) return recusar(400, 'Pedido inválido.')
    try {
      return await tratar(repositorio(), sessao, corpo?.data as T)
    } catch (erro) {
      console.error(erro)
      return recusar(503, 'O serviço está fora do ar no momento. Tente de novo em instantes.')
    }
  }
