import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Hoje } from '@/componentes/Hoje'
import { repositorio } from '@/dados'
import { montarPainel } from '@/dados/publico'
import { sessaoDoVisitante } from '@/dados/sessao'

export const metadata: Metadata = { title: 'Hoje | Destrava' }

export default function Pagina() {
  return (
    <Suspense fallback={<p className="carregando" role="status">Carregando a fila de hoje…</p>}>
      <Conteudo />
    </Suspense>
  )
}

async function Conteudo() {
  return <Hoje painel={await montarPainel(repositorio(), await sessaoDoVisitante())} />
}
