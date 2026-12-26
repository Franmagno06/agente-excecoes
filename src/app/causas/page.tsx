import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Causas } from '@/componentes/Causas'
import { repositorio } from '@/dados'
import { montarCausas } from '@/dados/publico'
import { sessaoDoVisitante } from '@/dados/sessao'

export const metadata: Metadata = { title: 'Causas | Destrava' }

export default function Pagina() {
  return (
    <Suspense fallback={<p className="carregando" role="status">Carregando as causas…</p>}>
      <Conteudo />
    </Suspense>
  )
}

async function Conteudo() {
  return <Causas painel={await montarCausas(repositorio(), await sessaoDoVisitante())} />
}
