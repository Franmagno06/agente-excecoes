import { z } from 'zod'
import { criarModelo, MODELOS_CHAT, SemCota, type Modelo } from '@/agente/groq'
import type { Contexto } from '@/chat/prontas'
import { responder } from '@/chat/responder'
import { LIMITE_DIARIO } from '@/dados/repositorio'
import { CAUSAS } from '@/dominio/causas'
import { recusar, rota } from '../comum'

export const maxDuration = 60

const pergunta = z.string().trim().min(1).max(300)
const Pergunta = z.object({
  pergunta, anterior: pergunta.optional(),
  contexto: z.discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('caso'), orderId: z.string().max(40) }),
    z.object({ tipo: z.literal('foco'), foco: z.enum(CAUSAS) }),
    z.object({ tipo: z.literal('livre') }),
  ]) satisfies z.ZodType<Contexto>,
})

export const POST = rota(Pergunta, async (repo, sessao, { pergunta, anterior, contexto }) => {
  const { ok } = await repo.consumir(sessao, 'pergunta')
  // Sem cota do visitante, o chat ainda mostra os dados, sem chamar a IA.
  const ia: Modelo = ok ? criarModelo(MODELOS_CHAT, { esperaMaxima: 15, prazo: 45 }) : async () => { throw new SemCota(`Você já usou as ${LIMITE_DIARIO.pergunta} perguntas com IA de hoje.`) }
  let respondeu = false
  const modelo: Modelo = async (...pedido) => {
    const r = await ia(...pedido)
    respondeu = true
    return r
  }
  const resposta = await responder(pergunta, contexto, { modelo, repo, sessao }, anterior)
  // Só conta no limite a pergunta que usou a IA.
  if (ok && !respondeu) await repo.devolver(sessao, 'pergunta').catch(console.error)
  return resposta ? Response.json(resposta) : recusar(404, 'Este pedido não está na fila de hoje.')
})
