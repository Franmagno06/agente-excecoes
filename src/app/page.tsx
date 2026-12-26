import Link from 'next/link'
import { Suspense } from 'react'
import { mil, inteiro, porcento } from '@/componentes/textos'
import { repositorio } from '@/dados'
import { LIMITE_DIARIO } from '@/dados/repositorio'
import { montarAbertura } from '@/dados/publico'
import { DIAS_PARA_REPOR_PEDIDO_PARADO, TETO_REENVIO_SEM_APROVACAO } from '@/dominio/config'

const TELAS = [
  { href: '/hoje', nome: 'Hoje', pergunta: 'Quais pedidos tratar hoje, e por quê?', texto: 'Escolha um pedido e toque em “Investigar com o agente”. Ele consulta os dados, decide e resolve, ou espera a sua aprovação.', quem: 'Para quem atende' },
  { href: '/causas', nome: 'Causas', pergunta: 'O que está causando os problemas?', texto: 'Veja os focos que se repetem e o plano que o agente escreveu para cada um. Aprove ou recuse.', quem: 'Para quem lidera' },
  { href: '/resultado', nome: 'Resultado', pergunta: 'Quanto dinheiro está em risco, e quanto recuperamos?', texto: 'Compare atender por risco com atender por ordem de chegada, e confira tudo o que foi feito.', quem: 'Para quem lidera' },
  { href: '/perguntar', nome: 'Perguntar', pergunta: 'O que mais você quer saber?', texto: 'Pergunte com as suas palavras. O chat consulta os dados e mostra de onde veio cada resposta.', quem: 'Para todos' },
]

export default function Inicio() {
  return (
    <>
      <section className="capa">
        <div className="capa-texto">
          <h1>Comece pelos pedidos em que a loja pode perder mais</h1>
          <p>O Destrava é um agente de IA para pedidos com problema. Ele põe na frente os que têm maior risco de perda de dinheiro, investiga cada um e resolve. O que custa caro espera a sua aprovação.</p>
          <Link href="/hoje" className="botao destaque">Abrir a fila de hoje</Link>
        </div>
        <Suspense fallback={<div className="mapa-espera" role="status">Desenhando a fila…</div>}><Mapa /></Suspense>
      </section>

      <section aria-labelledby="titulo-telas">
        <h2 id="titulo-telas">Como usar</h2>
        <ol className="telas">
          {TELAS.map(t => (
            <li key={t.href}>
              <h3><Link href={t.href}>{t.nome}</Link></h3>
              <div><strong>{t.pergunta}</strong><p>{t.texto}</p></div>
              <span>{t.quem}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="limites" aria-labelledby="titulo-limites">
        <h2 id="titulo-limites">Quem decide o quê</h2>
        <div>
          <h3>O agente resolve sozinho</h3>
          <ul>
            <li>Cobrar da transportadora uma posição sobre a entrega</li>
            <li>Pedir um dado que falta ao cliente</li>
            <li>Reenviar um pedido que custa até R$ {TETO_REENVIO_SEM_APROVACAO}</li>
          </ul>
        </div>
        <div>
          <h3>Espera a sua aprovação</h3>
          <ul>
            <li>Todo reembolso</li>
            <li>Reenvio acima de R$ {TETO_REENVIO_SEM_APROVACAO}</li>
            <li>Reenvio de pedido que já aguarda o cliente ou a transportadora</li>
            <li>Repor um pedido atrasado que ainda pode chegar</li>
            <li>Mudar um processo da operação</li>
          </ul>
        </div>
        <div>
          <h3>É simulação</h3>
          <ul>
            <li>Nenhuma mensagem é enviada e nenhum pedido é alterado</li>
            <li>Os dados são fictícios e param em 30/09/2026</li>
            <li>A IA é de verdade: são {LIMITE_DIARIO.caso} casos e {LIMITE_DIARIO.pergunta} perguntas por visitante, por dia</li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="titulo-escolhas">
        <h2 id="titulo-escolhas">O que foi escolha deste projeto</h2>
        <p className="ajuda"><strong>Risco</strong> é o dinheiro que a loja pode perder se o cliente cancelar o pedido ou não comprar de novo. Para ver a conta de um pedido, abra-o na tela <Link href="/hoje">Hoje</Link> e toque em “Entenda estas porcentagens”.</p>
        <p className="ajuda">As porcentagens de cancelamento e de recompra vêm da empresa. Estes pontos os dados não respondem, e cada um pode mudar.</p>
        <dl className="escolhas">
          <div><dt>Limite de R$ {TETO_REENVIO_SEM_APROVACAO} por reenvio</dt><dd>Até esse valor o agente reenvia sozinho, se o pedido não aguardar o cliente nem a transportadora.<Suspense fallback={null}><Teto /></Suspense></dd></div>
          <div><dt>Uma compra futura por cliente</dt><dd>O risco conta só a próxima compra, pelo ticket médio, para não exagerar a perda.</dd></div>
          <div><dt>Pagamento pendente não cancela</dt><dd>O risco de cancelamento vale para todo pedido atrasado e ainda não entregue, menos os de pagamento pendente: não haveria o que reembolsar.</dd></div>
          <div><dt>{DIAS_PARA_REPOR_PEDIDO_PARADO} dias úteis de espera</dt><dd>Antes disso, o agente cobra a transportadora em vez de repor o pedido atrasado.</dd></div>
          <div><dt>Metade dos casos termina bem</dt><dd>É o ponto de partida da tela Resultado. Você muda esse número lá.</dd></div>
        </dl>
      </section>
    </>
  )
}

const COLUNAS = 50
const PASSO = 12

/** Um traço por pedido, da esquerda para a direita, na ordem de chegada. As linhas do dia 1 ficam separadas. */
function tracos(marcas: string, qual: string, porDia: number) {
  return [...marcas].map((m, i) => {
    const y = Math.floor(i / COLUNAS) * PASSO + (i >= porDia ? PASSO : 0)
    return m === qual ? `M${(i % COLUNAS) * PASSO} ${y}h9v9h-9z` : ''
  }).join('')
}

async function Mapa() {
  const { marcas, porDia, entrePrimeiros, risco, chegada } = await montarAbertura(repositorio())
  const altura = (Math.ceil(marcas.length / COLUNAS) + 1) * PASSO - 3
  return (
    <figure className="mapa">
      <svg viewBox={`0 0 ${COLUNAS * PASSO - 3} ${altura}`} role="img" aria-label={`${inteiro(marcas.length)} pedidos na ordem de chegada. Só ${entrePrimeiros} dos ${porDia} mais arriscados estão entre os ${porDia} primeiros.`}>
        <path d={tracos(marcas, '0', porDia)} className="comum" />
        <path d={tracos(marcas, '1', porDia)} className="arriscado" />
      </svg>
      <figcaption>
        Cada quadrado é um dos {inteiro(marcas.length)} pedidos, na ordem em que chegou. Os {porDia} amarelos são os de maior risco de perda, e o time trata {porDia} por dia.
        Pela ordem de chegada, o primeiro dia fica nas linhas separadas no topo: só {entrePrimeiros} amarelos e {mil(chegada)} em risco. Pelo Destrava, todos eles e {mil(risco)}.
      </figcaption>
    </figure>
  )
}

async function Teto() {
  return ` Isso vale para ${porcento((await montarAbertura(repositorio())).semAprovacao)} dos casos que podem precisar de reenvio.`
}
