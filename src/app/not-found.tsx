import Link from 'next/link'

export default function NaoEncontrada() {
  return (
    <div className="abertura">
      <div>
        <h1>Esta página não existe</h1>
        <p>O endereço pode ter mudado. <Link href="/hoje">Abrir a fila de hoje</Link></p>
      </div>
    </div>
  )
}
