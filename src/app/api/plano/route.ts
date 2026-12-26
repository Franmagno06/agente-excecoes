import { z } from 'zod'
import { CAUSAS } from '@/dominio/causas'
import { recusar, rota } from '../comum'

const Decisao = z.object({ foco: z.enum(CAUSAS), decisao: z.enum(['aprovada', 'recusada']) })

export const POST = rota(Decisao, async (repo, sessao, { foco, decisao }) =>
  await repo.decidirPlano(sessao, foco, decisao)
    ? Response.json({ ok: true })
    : recusar(404, 'Este plano não está mais aguardando a sua decisão.'))
