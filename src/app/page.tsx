import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'
import { mil, inteiro, NOME_DO_TIPO, porcento } from '@/componentes/textos'
import { repositorio } from '@/dados'
import { EXEMPLO, FILA_DE_EXEMPLO, FRETE_DO_EXEMPLO } from '@/dados/exemplo'
import { montarAbertura } from '@/dados/publico'
import { LIMITE_DIARIO } from '@/dados/repositorio'
import { CHANCE_RECOMPRA, CMV, DIAS_PARA_REPOR_PEDIDO_PARADO, RECEITA_ALTO_VALOR, TETO_REENVIO_SEM_APROVACAO } from '@/dominio/config'
import { chanceCancelar, FAIXAS } from '@/dominio/risco'
import { reais } from '@/politica/valores'

const SUMARIO = [
  ['como', 'Como o agente funciona'], ['aprovacao', 'O que precisa da sua aprovação'], ['decidir', 'Como decidir se aprova'],
  ['comecar', 'Por onde começar'], ['simulacao', 'O que é simulação'],
]
const TELAS = [
  { href: '/hoje', nome: 'Hoje', pergunta: 'Quais pedidos tratar hoje, e por quê?', texto: 'Escolha um pedido e toque em “Investigar com o agente”.', quem: 'Para quem atende' },
  { href: '/causas', nome: 'Causas', pergunta: 'O que está causando os problemas?', texto: 'Veja o que se repete e aprove ou recuse o plano para cada causa.', quem: 'Para quem lidera' },
  { href: '/resultado', nome: 'Resultado', pergunta: 'Quanto dinheiro está em risco, e quanto recuperamos?', texto: 'Compare atender por risco com atender por ordem de chegada.', quem: 'Para quem lidera' },
  { href: '/perguntar', nome: 'Perguntar', pergunta: 'O que mais você quer saber?', texto: 'Pergunte com as suas palavras e veja de onde veio cada resposta.', quem: 'Para todos' },
]
const LIMITE = `R$\u00a0${TETO_REENVIO_SEM_APROVACAO}`
const ALTO_VALOR = `R$\u00a0${inteiro(RECEITA_ALTO_VALOR)}`
const TICKET = EXEMPLO.cliente.receita / EXEMPLO.cliente.nPedidos
const QUEM_DECIDE: [acao: string, motivo: string, espera: boolean][] = [
  ['Cobrar a transportadora ou pedir um dado ao cliente', 'Não gasta dinheiro com o pedido nem o altera.', false],
  [`Reenviar por até ${LIMITE}`, 'Gasto baixo, em um pedido que precisa mesmo ser reposto.', false],
  [`Reenviar por mais de ${LIMITE}`, 'Gasto alto para uma decisão automática.', true],
  ['Reenviar por atraso ou rastreio parado, ou quando o pedido já aguarda alguém', 'Qualquer valor. O pedido original pode chegar, ou a resposta pode mudar a solução.', true],
  ['Reembolsar', 'Qualquer valor. A loja devolve tudo o que o cliente pagou.', true],
  ['Mudar um processo da operação', 'Afeta muitos pedidos. O agente escreve o plano, na tela Causas.', true],
]

const DaEmpresa = () => <span className="etiqueta azul">Da empresa</span>
const DoProjeto = () => <span className="etiqueta ambar">Escolha do projeto</span>
const Voltar = () => <a className="voltar-sumario" href="#sumario">Voltar ao sumário</a>

function Etapa({ titulo, numero, ficha, children }: { titulo: string; numero: number; ficha: ReactNode; children: ReactNode }) {
  return (
    <li>
      <div className="etapa"><b aria-hidden="true">{numero}</b><div><h3>{titulo}</h3>{children}</div></div>
      <div className="ficha">{ficha}</div>
    </li>
  )
}
const Item = ({ nome, conta, children }: { nome: string; conta?: string; children: ReactNode }) =>
  <div><dt>{nome}{conta && <small>{conta}</small>}</dt><dd>{children}</dd></div>

export default function Inicio() {
  return (
    <>
      <section className="capa">
        <div className="capa-texto">
          <h1>Comece pelos pedidos em que a loja pode perder mais</h1>
          <p>O Destrava é um agente de IA para pedidos com problema: atrasados, extraviados, com defeito. Ele mostra quais tratar primeiro, investiga cada um e escolhe a solução.</p>
          <p>O que é simples e barato, ele resolve sozinho. Todo reembolso e todo reenvio acima de {LIMITE} esperam a sua aprovação.</p>
          <Link href="/hoje" className="botao destaque">Abrir a fila de hoje</Link>
          <nav className="sumario" id="sumario" aria-labelledby="titulo-sumario">
            <h2 id="titulo-sumario">Nesta página</h2>
            <ul>{SUMARIO.map(([id, nome]) => <li key={id}><a href={`#${id}`}>{nome}<span aria-hidden="true">↓</span></a></li>)}</ul>
          </nav>
        </div>
        <Suspense fallback={<div className="mapa-espera" role="status">Desenhando a fila…</div>}><Mapa /></Suspense>
      </section>

      <section id="como" aria-labelledby="titulo-como">
        <h2 id="titulo-como">Como o agente funciona</h2>
        <p className="intro">Acompanhe um pedido de exemplo, da chegada até a decisão. As quatro etapas são as mesmas para todos.</p>
        <p className="origens"><span><DaEmpresa /> regra ou número que a operação já usa</span><span><DoProjeto /> os dados não respondem, então definimos. Pode mudar</span></p>
        <ol className="etapas">
          <Etapa numero={1} titulo="Reúne os dados" ficha={<>
            <h4>{EXEMPLO.orderId}, exemplo fictício</h4>
            <dl>
              <Item nome="Problema">{NOME_DO_TIPO[EXEMPLO.tipo]}</Item>
              <Item nome="Valor pago">{reais(EXEMPLO.valor)}</Item>
              <Item nome="Atraso">{EXEMPLO.diasAtraso} dias úteis</Item>
              <Item nome="Cliente">{EXEMPLO.cliente.nPedidos} pedidos, {reais(EXEMPLO.cliente.receita)} no total</Item>
              <Item nome="Ticket médio">{reais(TICKET)}</Item>
              <Item nome="Frete">{reais(FRETE_DO_EXEMPLO)}</Item>
            </dl>
          </>}>
            <p>Cada pedido com problema é ligado a três informações:</p>
            <ul>
              <li><strong>O pedido:</strong> valor pago, tipo de problema e dias de atraso.</li>
              <li><strong>O cliente:</strong> quantas vezes comprou e quanto gasta por pedido, o ticket médio.</li>
              <li><strong>A transportadora:</strong> prazo combinado e preço do frete.</li>
            </ul>
            <p>O prazo é recalculado em dias úteis. Assim, um pedido que parece atrasado, mas está no prazo, sai da fila.</p>
          </Etapa>

          <Etapa numero={2} titulo="Calcula o risco e monta a fila" ficha={<>
            <h4>Quanto a loja pode perder</h4>
            <dl>
              <Item nome="Cancelar este pedido" conta={`${porcento(chanceCancelar(EXEMPLO.diasAtraso))} × ${reais(EXEMPLO.valor)}, o valor pago`}>{reais(EXEMPLO.riscoCancelamento)}</Item>
              <Item nome="Não comprar de novo" conta={`metade de ${porcento(CHANCE_RECOMPRA.altoValor)} × ${reais(TICKET)}, o ticket médio`}>{reais(EXEMPLO.riscoRecompra)}</Item>
              <Item nome="Risco total"><span className="total">{reais(EXEMPLO.risco)}</span></Item>
            </dl>
            <h4>Lugar na fila</h4>
            <ol>{FILA_DE_EXEMPLO.map((p, i) => <li key={p.orderId} className={i ? '' : 'aqui'}><span>{i + 1}º {p.orderId}{!i && ', este pedido'}</span><strong>{reais(p.risco)}</strong></li>)}</ol>
          </>}>
            <p><strong>Risco</strong> é quanto a loja pode perder, em média, se o problema não for bem resolvido. Quanto maior o risco, mais alto o pedido fica na fila. Ele soma duas perdas: o cliente cancelar este pedido e o cliente não comprar de novo.</p>
            <div className="tabelas">
              <table>
                <caption>Chance de cancelar <DaEmpresa /></caption>
                <thead><tr><th scope="col">Dias úteis de atraso</th><th scope="col">Cancelam</th></tr></thead>
                <tbody>{FAIXAS.filter(f => f.chance > 0).map(f => {
                  const aqui = f.chance === chanceCancelar(EXEMPLO.diasAtraso)
                  return <tr key={f.texto} className={aqui ? 'aqui' : ''}><td>{f.texto.replace(/^atraso de | dias úteis$/g, '')}{aqui && ' (exemplo)'}</td><td>{porcento(f.chance)}</td></tr>
                })}</tbody>
              </table>
              <table>
                <caption>Chance de voltar a comprar <DaEmpresa /></caption>
                <thead><tr><th scope="col">Total já comprado</th><th scope="col">Voltam</th></tr></thead>
                <tbody>
                  <tr className="aqui"><td>acima de {ALTO_VALOR} (exemplo)</td><td>{porcento(CHANCE_RECOMPRA.altoValor)}</td></tr>
                  <tr><td>até {ALTO_VALOR}</td><td>{porcento(CHANCE_RECOMPRA.comum)}</td></tr>
                </tbody>
              </table>
            </div>
            <p>Um problema mal resolvido corta a chance de voltar pela metade. <DaEmpresa /></p>
            <p>Contamos só uma compra futura por cliente, para não exagerar a perda. Pagamento pendente não conta como cancelamento, porque não haveria o que devolver. <DoProjeto /></p>
          </Etapa>

          <Etapa numero={3} titulo="Investiga e propõe uma solução" ficha={<>
            <h4>O que o agente propõe</h4>
            <dl>
              <Item nome="Reenviar" conta={`${porcento(CMV)} × ${reais(EXEMPLO.valor)} + ${reais(FRETE_DO_EXEMPLO)} de frete`}>{reais(EXEMPLO.custoReenvio)}</Item>
              <Item nome="Reembolsar">{reais(EXEMPLO.valor)}</Item>
            </dl>
            <p>Proposta: <strong>reenviar</strong>. Custa menos que o reembolso, e o cliente recebe o que comprou.</p>
          </>}>
            <p>Aqui entra a IA. Ela escolhe o que consultar: o histórico do cliente, os custos ou outros pedidos com o mesmo problema. Depois propõe uma ação e escreve a mensagem.</p>
            <p>As contas são feitas pelo sistema, não pela IA. O <strong>reenvio</strong> custa {porcento(CMV)} do valor do pedido, que é a mercadoria, mais o frete. O <strong>reembolso</strong> custa o valor pago inteiro. <DaEmpresa /></p>
            <p>Em atraso de até {DIAS_PARA_REPOR_PEDIDO_PARADO} dias úteis, ele só cobra a transportadora, sem repor o pedido. Depois disso, se reenviar custar menos que a perda esperada, ele propõe repor, e uma pessoa decide. <DoProjeto /></p>
          </Etapa>

          <Etapa numero={4} titulo="Resolve ou espera por você" ficha={<>
            <h4>O que acontece</h4>
            <div className="decisao ambar"><strong>Espera a sua aprovação</strong><p>O reenvio custa {reais(EXEMPLO.custoReenvio)} e passa do limite de {LIMITE}.</p></div>
          </>}>
            <p>Antes de agir, a proposta passa por regras fixas, que a IA não pode mudar. Se for permitida e barata, ele resolve. Se passar do limite, para e mostra a proposta.</p>
            <p>O limite é de <strong>{LIMITE} por reenvio</strong>. <DoProjeto /></p>
          </Etapa>
        </ol>
        <Voltar />
      </section>

      <section id="aprovacao" aria-labelledby="titulo-aprovacao">
        <h2 id="titulo-aprovacao">O que precisa da sua aprovação</h2>
        <p className="intro">Não é só o preço que conta. O agente também para quando existe a chance de gastar duas vezes no mesmo pedido.</p>
        <table className="quem">
          <thead><tr><th scope="col">Ação</th><th scope="col">Custo e motivo</th><th scope="col">Quem decide</th></tr></thead>
          <tbody>{QUEM_DECIDE.map(([acao, motivo, espera]) => (
            <tr key={acao}><th scope="row">{acao}</th><td>{motivo}</td><td><span className={`etiqueta ${espera ? 'ambar' : 'verde'}`}>{espera ? 'Você' : 'O agente'}</span></td></tr>
          ))}</tbody>
        </table>
        <Voltar />
      </section>

      <section id="decidir" aria-labelledby="titulo-decidir">
        <h2 id="titulo-decidir">Como decidir se aprova</h2>
        <p className="intro">O agente mostra a conta e o motivo. Estas três perguntas ajudam na sua análise. <DoProjeto /></p>
        <div className="criterios">
          <div>
            <h3>O gasto compensa?</h3>
            <p>Compare o custo com o risco. No exemplo, gastar {reais(EXEMPLO.custoReenvio)} ajuda a evitar uma perda média de {reais(EXEMPLO.risco)}: vale aprovar.</p>
            <p>Se o custo for maior que o risco, ainda pense antes de recusar. O cliente pagou e pode não ter recebido.</p>
          </div>
          <div>
            <h3>O pedido ainda pode chegar?</h3>
            <p>Se a transportadora ainda pode entregar, repor agora pode custar duas vezes. Confirme com ela antes de aprovar.</p>
            <p>Em um extravio, essa espera não faz sentido.</p>
          </div>
          <div>
            <h3>Dá para cumprir?</h3>
            <p>Confirme se há estoque: os dados não mostram. Leia também a mensagem e veja se ela promete só o que a loja pode fazer.</p>
            <p>Você pode editar a mensagem antes de aprovar.</p>
          </div>
        </div>
        <p className="duvida"><strong>Ficou em dúvida?</strong> Pergunte ao chat, dentro do próprio caso, antes de aprovar. Se você recusar, nada é feito e o pedido continua na fila.</p>
        <Voltar />
      </section>

      <section id="comecar" aria-labelledby="titulo-comecar">
        <h2 id="titulo-comecar">Por onde começar</h2>
        <ol className="telas">
          {TELAS.map(t => (
            <li key={t.href}>
              <h3><Link href={t.href}>{t.nome}</Link></h3>
              <div><strong>{t.pergunta}</strong><p>{t.texto}</p></div>
              <span>{t.quem}</span>
            </li>
          ))}
        </ol>
        <Voltar />
      </section>

      <section id="simulacao" className="simulacao" aria-labelledby="titulo-simulacao">
        <h2 id="titulo-simulacao">Isto é uma simulação</h2>
        <ul>
          <li>Nenhuma mensagem é enviada e nenhum pedido é alterado.</li>
          <li>Os dados são fictícios e param em 30/09/2026.</li>
          <li>A IA é de verdade: por isso há um limite. Cada visitante pode investigar <strong>{LIMITE_DIARIO.caso} casos</strong> e fazer <strong>{LIMITE_DIARIO.pergunta} perguntas</strong> por dia.</li>
        </ul>
        <Voltar />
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
  const { marcas, porDia, arriscados, entrePrimeiros, risco, chegada } = await montarAbertura(repositorio())
  const altura = (Math.ceil(marcas.length / COLUNAS) + 1) * PASSO - 3
  return (
    <figure className="mapa">
      <svg viewBox={`0 0 ${COLUNAS * PASSO - 3} ${altura}`} role="img" aria-label={`${inteiro(marcas.length)} pedidos na ordem de chegada. Só ${entrePrimeiros} dos ${arriscados} mais arriscados estão entre os ${porDia} primeiros.`}>
        <path d={tracos(marcas, '0', porDia)} className="comum" />
        <path d={tracos(marcas, '1', porDia)} className="arriscado" />
      </svg>
      <figcaption>
        Cada quadrado é um dos {inteiro(marcas.length)} pedidos, na ordem em que chegou. Os {arriscados} amarelos são os de maior risco de perda, e o time trata {porDia} por dia.
        Pela ordem de chegada, o primeiro dia fica nas linhas separadas no topo: só {entrePrimeiros} amarelos e {mil(chegada)} em risco. Pelo Destrava, todos eles e {mil(risco)}.
      </figcaption>
    </figure>
  )
}
