import { FERIADOS } from './config'

const DIA = 86_400_000
const paraMs = (d: string) => Date.parse(`${d}T00:00:00Z`)
const paraTexto = (ms: number) => new Date(ms).toISOString().slice(0, 10)

function ehDiaUtil(ms: number): boolean {
  const semana = new Date(ms).getUTCDay()
  return semana !== 0 && semana !== 6 && !FERIADOS.has(paraTexto(ms))
}

/** 1 dia útil de separação mais o SLA, contados a partir do primeiro dia útil depois do pedido. */
export function prazoCorreto(dataPedido: string, sla: number): string {
  let dia = paraMs(dataPedido)
  for (let faltam = sla + 1; faltam > 0; ) {
    dia += DIA
    if (ehDiaUtil(dia)) faltam--
  }
  return paraTexto(dia)
}

/** Dias úteis de atraso, contados de prazo (inclusive) até fim (exclusive). */
export function diasUteisAtraso(prazo: string, fim: string): number {
  let dias = 0
  for (let dia = paraMs(prazo); dia < paraMs(fim); dia += DIA) if (ehDiaUtil(dia)) dias++
  return dias
}

/** Segunda-feira da semana desta data. */
export function semanaDe(data: string, somar = 0): string {
  const dia = paraMs(data)
  return paraTexto(dia - ((new Date(dia).getUTCDay() + 6) % 7) * DIA + somar * 7 * DIA)
}
