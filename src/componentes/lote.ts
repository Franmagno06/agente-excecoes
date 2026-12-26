export type ResultadoDoCaso = 'feito' | 'aguardando' | 'sem-cota' | 'erro'
export const TAMANHO_DO_LOTE = 3

/** Trata os próximos casos um por vez. Para no primeiro que não der certo e explica por quê. `abrir` é o caso que a pessoa deve ver no fim. */
export async function tratarLote(ids: string[], tratar: (id: string) => Promise<ResultadoDoCaso>): Promise<{ aviso: string; abrir?: string }> {
  let feitos = 0
  let abrir: string | undefined
  let esperando = 0
  let fim: ResultadoDoCaso = 'feito'
  for (const id of ids.slice(0, TAMANHO_DO_LOTE)) {
    fim = await tratar(id)
    if (fim !== 'feito' && fim !== 'aguardando') break
    feitos++
    if (!esperando) abrir = id
    if (fim === 'aguardando') esperando++
  }
  const total = feitos === 0 ? 'Nenhum caso investigado' : feitos === 1 ? '1 caso investigado' : `${feitos} casos investigados`
  const pendentes = esperando ? `: ${esperando} ${esperando === 1 ? 'espera' : 'esperam'} a sua decisão` : ''
  const porque = { feito: '', aguardando: '', 'sem-cota': ' O limite de uso da IA por hoje acabou.', erro: ' Uma falha interrompeu o lote.' }
  return { aviso: `${total}${pendentes}.${porque[fim]}`, abrir }
}
