import { rota } from '../comum'

export const POST = rota(null, async (repo, sessao) => {
  await repo.reiniciar(sessao)
  return Response.json({ ok: true })
})
