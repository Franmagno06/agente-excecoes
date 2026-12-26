import { FecharBoasVindas } from './FecharBoasVindas'

export const COOKIE_BOAS_VINDAS = 'boas-vindas'

export function BoasVindas() {
  return (
    <section id="boas-vindas" className="boas-vindas" aria-label="Como começar">
      <ol>
        <li><strong>Veja a fila.</strong> Os pedidos com mais dinheiro em risco vêm primeiro.</li>
        <li><strong>Chame o agente.</strong> Ele investiga o caso, escolhe uma ação e escreve a mensagem.</li>
        <li><strong>Decida.</strong> O que custa mais de R$ 60 e todo reembolso esperam por você.</li>
      </ol>
      <p>É uma demonstração: nenhuma mensagem é enviada de verdade.</p>
      <FecharBoasVindas cookie={COOKIE_BOAS_VINDAS} />
    </section>
  )
}
