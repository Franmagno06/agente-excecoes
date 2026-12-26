import { z } from 'zod'
import { CAUSAS } from '@/dominio/causas'
import { recusar, rota } from '../comum'

const Decisao = z.object({ foco: z.enum(CAUSAS), decisao: z.enum(['aprovada', 'recusada', 'desfazer']) })

export const POST = rota(Decisao, async (repo, sessao, { foco, decisao }) => {
  if (decisao === 'desfazer') await repo.desfazerPlano(sessao, foco)
  else if (!await repo.decidirPlano(sessao, foco, decisao)) return recusar(404, 'Este plano não está mais aguardando a sua decisão.')
  return Response.json({ ok: true })
})
