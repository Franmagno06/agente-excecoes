import { z } from 'zod'
import { recusar, rota } from '../comum'

const Decisao = z.object({
  id: z.uuid(),
  decisao: z.enum(['aprovada', 'recusada']),
  mensagem: z.string().trim().min(1).max(1200).optional(),
})

export const POST = rota(Decisao, async (repo, sessao, { id, decisao, mensagem }) =>
  await repo.decidir(sessao, id, decisao, mensagem)
    ? Response.json({ ok: true })
    : recusar(404, 'Este caso não está mais aguardando a sua decisão.'))
