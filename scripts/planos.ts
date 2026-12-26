import { criarModelo, MODELOS_AGENTE } from '../src/agente/groq'
import { redigirPlano } from '../src/agente/plano'
import { repositorio } from '../src/dados'
import { CAUSAS } from '../src/dominio/causas'

// O agente redige um plano por causa e guarda no banco. Uso: npm run planos [-- causa ...]
async function principal() {
  const repo = repositorio()
  const casos = await repo.todosOsCasos()
  const modelo = criarModelo(MODELOS_AGENTE)
  const pedidas = process.argv.slice(2)
  for (const id of CAUSAS.filter(c => !pedidas.length || pedidas.includes(c))) {
    try {
      const { plano, modelo: usado } = await redigirPlano(id, { modelo, casos })
      await repo.guardarPlano(id, plano, usado)
      console.log(`\n=== ${id} (${usado})\n${Object.entries(plano).map(([k, v]) => `${k}: ${v}`).join('\n')}`)
    } catch (erro) {
      console.error(`\n=== ${id}: ${erro instanceof Error ? erro.message : erro}`)
      process.exitCode = 1
    }
  }
}
principal()
