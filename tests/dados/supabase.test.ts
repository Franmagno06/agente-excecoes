import { describe } from 'vitest'
import { criarCliente, criarRepositorioSupabase } from '@/dados/supabase'
import { contrato } from './contrato'

// Roda só com `npm run test:banco`, em sessões descartáveis.
if (process.env.npm_lifecycle_event === 'test:banco') {
  const db = criarCliente(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!)
  const repo = criarRepositorioSupabase(db)
  contrato('no Supabase', () => ({
    repo,
    async envelhecer(id, minutos) {
      const { data } = await db.from('execucoes').select('criada_em').eq('id', id).single().throwOnError()
      const antes = new Date(Date.parse(data!.criada_em) - minutos * 60_000).toISOString()
      await db.from('execucoes').update({ criada_em: antes }).eq('id', id).throwOnError()
    },
  }))
} else describe.skip('no Supabase', () => {})
