import type { CasoPublico } from '@/dados/publico'
import { CHANCE_RECOMPRA, RECEITA_ALTO_VALOR } from '@/dominio/config'
import { FAIXAS } from '@/dominio/risco'
import { reais } from '@/politica/valores'
import { porcento } from './textos'

const emCada100 = (v: number) => `${Math.round(v * 100)} em cada 100`

/** A conta do risco em palavras, com as tabelas da empresa para conferir. */
export function Risco({ caso, posicao }: { caso: CasoPublico; posicao: number }) {
  const cancela = caso.riscoCancelamento > 0
  return (
    <div className="conta">
      <strong>Por que está em {posicao}º lugar: {reais(caso.risco)} em risco</strong>
      <ol className="parcelas">
        <li>
          <p><strong>Ele pode cancelar este pedido</strong><strong>{reais(caso.riscoCancelamento)}</strong></p>
          {cancela
            ? <><p className="calculo">{porcento(caso.chanceCancelar)} × {reais(caso.valor)}, o valor do pedido</p>
              <small>Com {caso.motivoCancelamento}, {emCada100(caso.chanceCancelar)} clientes cancelam.</small></>
            : <small>Não entra na conta: {caso.motivoCancelamento}.</small>}
        </li>
        <li>
          <p><strong>Ele pode não comprar de novo</strong><strong>{reais(caso.riscoRecompra)}</strong></p>
          <p className="calculo">metade de {porcento(caso.chanceRecompra)} × {reais(caso.ticketMedio)}, o ticket médio</p>
          <small>{emCada100(caso.chanceRecompra)} clientes {caso.altoValor ? 'de alto valor' : 'comuns'} voltam a comprar. Um problema mal resolvido corta essa chance pela metade.</small>
        </li>
      </ol>
      <details>
        <summary>Entenda estas porcentagens</summary>
        <div className="tabelas">
          <table>
            <caption>Quanto mais atraso, mais cancelamento</caption>
            <thead><tr><th scope="col">Dias úteis de atraso</th><th scope="col">Cancelam</th></tr></thead>
            <tbody>
              {FAIXAS.filter(f => f.chance > 0).map(f => {
                const aqui = cancela && f.chance === caso.chanceCancelar
                return <tr key={f.texto} className={aqui ? 'aqui' : ''}><td>{f.texto.replace(/^atraso de | dias úteis$/g, '')}{aqui && ' (este caso)'}</td><td>{porcento(f.chance)}</td></tr>
              })}
            </tbody>
          </table>
          <table>
            <caption>Quem volta a comprar em 12 meses</caption>
            <thead><tr><th scope="col">Total já comprado</th><th scope="col">Voltam</th></tr></thead>
            <tbody>
              {([[`Acima de ${reais(RECEITA_ALTO_VALOR)}`, CHANCE_RECOMPRA.altoValor], [`Até ${reais(RECEITA_ALTO_VALOR)}`, CHANCE_RECOMPRA.comum]] as const).map(([texto, chance]) => {
                const aqui = chance === caso.chanceRecompra
                return <tr key={texto} className={aqui ? 'aqui' : ''}><td>{texto}{aqui && ' (este cliente)'}</td><td>{porcento(chance)}</td></tr>
              })}
            </tbody>
          </table>
        </div>
        <ul>
          <li><strong>Ticket médio</strong> é quanto este cliente gasta, em média, por pedido: o total já comprado dividido por {caso.nPedidos} {caso.nPedidos === 1 ? 'pedido' : 'pedidos'}.</li>
          <li><strong>Em risco</strong> é uma perda média esperada, não uma perda certa. Serve para comparar casos e decidir a ordem.</li>
          <li><strong>De onde vem:</strong> as porcentagens e o corte pela metade são parâmetros da empresa. Contar só uma compra futura por cliente é escolha deste projeto, para não exagerar.</li>
        </ul>
      </details>
    </div>
  )
}
