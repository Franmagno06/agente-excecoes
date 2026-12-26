import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { BoasVindas, COOKIE_BOAS_VINDAS } from '@/componentes/BoasVindas'
import { Hoje } from '@/componentes/Hoje'
import { repositorio } from '@/dados'
import { montarPainel } from '@/dados/publico'
import { COOKIE_SESSAO } from '@/proxy'

export default function Pagina() {
  return (
    <Suspense fallback={<p className="carregando" role="status">Carregando a fila de hoje…</p>}>
      <Conteudo />
    </Suspense>
  )
}

async function Conteudo() {
  const biscoitos = await cookies()
  const painel = await montarPainel(repositorio(), biscoitos.get(COOKIE_SESSAO)!.value)
  return (
    <>
      {!biscoitos.has(COOKIE_BOAS_VINDAS) && <BoasVindas />}
      <Hoje painel={painel} />
    </>
  )
}
