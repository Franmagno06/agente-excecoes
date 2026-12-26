import { criarCliente } from '../src/dados/supabase'
import { riscoTotal } from '../src/dominio/fila'
import { montarCasos } from '../src/dominio/limpeza'

// Uso: npm run carregar -- <pasta dos CSVs>
async function principal() {
  const pasta = process.argv[2]
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: chave } = process.env
  if (!pasta) throw new Error('Informe a pasta dos CSVs.')
  if (!url || !chave) throw new Error('Preencha SUPABASE_URL e SUPABASE_SECRET_KEY no .env.local.')
  const casos = montarCasos(pasta)
  const db = criarCliente(url, chave)
  for (let i = 0; i < casos.length; i += 500) {
    const lote = casos.slice(i, i + 500).map(c => ({ order_id: c.orderId, dados: c }))
    const { error } = await db.from('casos').upsert(lote)
    if (error) throw new Error(error.message)
  }
  const { count, error } = await db.from('casos').select('*', { count: 'exact', head: true })
  if (error) throw new Error(error.message)
  console.log(`${count} casos, risco ${Math.round(riscoTotal(casos))}`)
}
principal().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 })
