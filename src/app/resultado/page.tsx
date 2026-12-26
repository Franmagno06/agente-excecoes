import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Resultado } from '@/componentes/Resultado'
import { repositorio } from '@/dados'
import { montarResultado } from '@/dados/publico'
import { sessaoDoVisitante } from '@/dados/sessao'

export const metadata: Metadata = { title: 'Resultado | Destrava' }

export default function Pagina() {
  return (
    <Suspense fallback={<p className="carregando" role="status">Carregando o resultado…</p>}>
      <Conteudo />
    </Suspense>
  )
}

async function Conteudo() {
  return <Resultado painel={await montarResultado(repositorio(), await sessaoDoVisitante())} />
}
