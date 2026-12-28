import { riscoTotal } from './fila'
import { semanaDe } from './prazo'
import type { Caso, FocoId, TipoExcecao } from './tipos'

export type CausaId = FocoId | 'prazo'
type Descricao = { id: FocoId; nome: string; tipos: TipoExcecao[]; grupo: string }

/** `grupo` completa a frase "x% ..." com o conjunto de onde o foco sai. */
const FOCOS: Descricao[] = [
  { id: 'rota-nordeste', nome: 'Rota Express no Nordeste', tipos: ['atraso_entrega', 'rastreio_parado'], grupo: 'dos atrasos e rastreios parados' },
  { id: 'noite-cd2', nome: 'Noite do CD2', tipos: ['item_faltante'], grupo: 'dos itens faltantes' },
  { id: 'carga-norte', nome: 'Carga Norte', tipos: ['avaria_transporte'], grupo: 'das avarias' },
  { id: 'imp-02', nome: 'Impressora IMP-02', tipos: ['falha_personalizacao'], grupo: 'das falhas de personalização' },
  { id: 'lote-l2607b', nome: 'Condicionador do lote L2607-B', tipos: ['vazamento_produto'], grupo: 'dos vazamentos' },
  { id: 'ruptura-kokeshi', nome: 'Ruptura da Kokeshi', tipos: ['ruptura_pos_venda'], grupo: 'das rupturas (compra paga, mas sem estoque)' },
]
export const CAUSAS: [CausaId, ...CausaId[]] = ['prazo', ...FOCOS.map(f => f.id)]

export const somarReposicao = (casos: Caso[]) => casos.reduce((s, c) => s + (c.exigeReposicao ? c.custoReenvio : 0), 0)
export const diaMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`

function porSemana(casos: Caso[]) {
  const semanas = casos.map(c => semanaDe(c.dataPedido)).sort()
  const linhas = []
  for (let s = semanas[0]; s && s <= semanas.at(-1)!; s = semanaDe(s, 1))
    linhas.push({ rotulo: diaMes(s), valor: semanas.filter(x => x === s).length })
  return linhas
}

export function resumirCausas(casos: Caso[]) {
  const falsos = casos.filter(c => c.falsoAtraso)
  const deProcesso = casos.filter(c => c.foco || c.falsoAtraso)
  const risco = riscoTotal(deProcesso)
  return {
    total: casos.length,
    processo: { casos: deProcesso.length, risco },
    // Cliente com casos dos dois lados conta uma vez, do lado do processo.
    casoACaso: { casos: casos.length - deProcesso.length, risco: riscoTotal(casos) - risco },
    focos: FOCOS.map(({ id, nome, tipos, grupo }) => {
      const doFoco = casos.filter(c => c.foco === id)
      return {
        id, nome, grupo, casos: doFoco.length, universo: casos.filter(c => tipos.includes(c.tipo)).length,
        falsos: doFoco.filter(c => c.falsoAtraso).length, risco: riscoTotal(doFoco), reposicao: somarReposicao(doFoco),
        semanas: porSemana(doFoco),
      }
    }),
    prazo: { casos: falsos.length, emTransito: falsos.filter(c => !c.dataEntrega).length, foraDosFocos: falsos.filter(c => !c.foco).length, semanas: porSemana(falsos) },
  }
}
