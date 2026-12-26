// Regras de negócio do desafio e limites de autonomia, em um só lugar.
export const DATA_REFERENCIA = '2026-09-30'
export const FERIADOS = new Set(['2026-09-07', '2026-10-12'])
export const CASOS_POR_DIA = 150
export const MINUTOS_POR_CASO = 12
export const CMV = 0.24
export const TETO_REENVIO_SEM_APROVACAO = 60
export const DIAS_PARA_REPOR_PEDIDO_PARADO = 10
export const RECEITA_ALTO_VALOR = 1500
// parametros.md: chance de recompra em 12 meses, reduzida pela metade por uma exceção mal resolvida.
export const CHANCE_RECOMPRA = { altoValor: 0.7, comum: 0.28 }
export const PERDA_POR_EXCECAO = 0.5
