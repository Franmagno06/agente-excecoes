'use client'

export default function Erro({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="cartao erro" role="alert">
      <h1>Não foi possível carregar a fila</h1>
      <p>O banco de dados não respondeu. Seus casos continuam salvos.</p>
      <button className="botao principal" onClick={() => retry()}>Tentar de novo</button>
    </div>
  )
}
