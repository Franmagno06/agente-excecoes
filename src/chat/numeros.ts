import { paraNumero } from '@/politica/valores'

const NUMERO = /(\d+(?:[.,]\d+)*)(\s*mil\b)?/g
const ler = (texto: string) => [...texto.matchAll(NUMERO)].map(([, n, mil]) => ({ valor: paraNumero(n) * (mil ? 1000 : 1), folga: mil ? 50 : 0.005 }))

/** Algum número do texto não aparece na fonte? "R$ 36,9 mil" vale para R$ 36.943,83. */
export function temNumeroSemFonte(texto: string, fonte: string): boolean {
  const conhecidos = ler(fonte).map(n => n.valor)
  return ler(texto).some(({ valor, folga }) => !conhecidos.some(c => Math.abs(c - valor) <= folga + 1e-9))
}
