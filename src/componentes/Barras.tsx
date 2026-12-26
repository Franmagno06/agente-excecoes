import type { Linha } from '@/chat/consulta'

/** Barras horizontais com o valor escrito ao lado: a leitura não depende da cor nem do tamanho. */
export function Barras({ linhas, formatar }: { linhas: Linha[]; formatar: (v: number) => string }) {
  const maior = Math.max(...linhas.map(l => l.valor), 1)
  return (
    <ul className="barras">
      {linhas.map(l => (
        <li key={l.rotulo}>
          <span>{l.rotulo}</span>
          <span className="trilho"><span className="barra" style={{ width: `${(l.valor / maior) * 100}%` }} /><strong>{formatar(l.valor)}</strong></span>
        </li>
      ))}
    </ul>
  )
}

/** Colunas por semana, da mais antiga para a mais nova. */
export function Semanas({ semanas, titulo }: { semanas: Linha[]; titulo: string }) {
  const maior = Math.max(...semanas.map(s => s.valor), 1)
  return (
    <figure>
      <figcaption><h3>{titulo}</h3></figcaption>
      <ol className="semanas">
        {semanas.map(s => (
          <li key={s.rotulo}>
            <strong>{s.valor}</strong>
            <span className="coluna" style={{ height: `${Math.max((s.valor / maior) * 100, 2)}px` }} />
            <span>{s.rotulo}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}
