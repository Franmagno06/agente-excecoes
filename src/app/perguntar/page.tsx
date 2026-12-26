import type { Metadata } from 'next'
import { LIVRES } from '@/chat/prontas'
import { Pergunte } from '@/componentes/Pergunte'

export const metadata: Metadata = { title: 'Perguntar | Destrava' }

export default function Pagina() {
  return (
    <>
      <div className="abertura">
        <div>
          <h1>O que você quer saber sobre a operação?</h1>
          <p>As respostas usam só os dados da fila. Este chat consulta, mas não aprova nem executa nada.</p>
        </div>
      </div>
      <Pergunte contexto={{ tipo: 'livre' }} prontas={Object.keys(LIVRES)} exemplo="Pergunte sobre rotas, transportadoras, máquinas ou turnos" />
      <p className="nota">O chat conhece tipo de problema, transportadora, estado, centro, turno, máquina, lote, produto, marca, semana do pedido, atraso e risco.</p>
    </>
  )
}
