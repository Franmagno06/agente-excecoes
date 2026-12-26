import type { Metadata } from 'next'
import { Inter, Poppins } from 'next/font/google'
import { Cabecalho } from '@/componentes/Cabecalho'
import './globals.css'

const inter = Inter({ variable: '--fonte-texto', subsets: ['latin'] })
const poppins = Poppins({ variable: '--fonte-titulo', subsets: ['latin'], weight: '600' })

export const metadata: Metadata = {
  title: 'Destrava: central de exceções',
  description: 'Um agente de IA que prioriza, investiga e trata pedidos com problema.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${poppins.variable}`}>
      <body>
        <Cabecalho />
        <main>{children}</main>
      </body>
    </html>
  )
}
