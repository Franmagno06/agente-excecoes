import { rota } from '../comum'

export const POST = rota(null, async (repo, sessao) => Response.json({ encerrados: await repo.limparFalsos(sessao) }))
