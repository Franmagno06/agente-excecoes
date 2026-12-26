'use client'

import { useState } from 'react'
import type { CasoPublico, ExecucaoPublica } from '@/dados/publico'
import type { Passo } from '@/dados/repositorio'
import { NOME_DA_ACAO } from '@/politica/avaliar'
import { reais } from '@/politica/valores'
import { Etiqueta } from './Hoje'
import { NOME_DO_TIPO } from './textos'

const APROVAR = { reenviar: 'Aprovar reenvio', reembolsar: 'Aprovar reembolso' } as Record<string, string>
const porcento = (v: number) => `${Math.round(v * 100)}%`

function Passos({ passos }: { passos: Passo[] }) {
  return (
    <ul className="passos">
      {passos.filter(p => p.tipo !== 'resultado').map((p, i) => (
        <li key={i} className={p.tipo}>
          <strong>{{ consulta: p.titulo, proposta: 'Proposta', politica: 'Política', aviso: 'Atenção', resultado: '' }[p.tipo]}</strong>
          <span>{p.tipo === 'consulta' ? p.detalhe : `${p.titulo.replace(/^Propôs: /, '')}. ${p.detalhe}`}</span>
        </li>
      ))}
    </ul>
  )
}

function Decisao({ execucao: { estado, proposta, custo, passos } }: { execucao: ExecucaoPublica }) {
  const acao = proposta && NOME_DA_ACAO[proposta.acao].toLowerCase() + (custo ? ` por ${reais(custo)}` : '')
  const politica = passos.findLast(p => p.tipo === 'politica')?.detalhe
  const fim = passos.at(-1)?.detalhe
  const [titulo, texto, classe] = {
    aguardando: [`Decisão: ${acao}`, `${politica} Nada é feito sem a sua aprovação.`, 'ambar'],
    executada: [`Feito pelo agente: ${acao}`, politica, 'verde'],
    aprovada: [`Aprovado por você: ${acao}`, 'Ação registrada.', 'verde'],
    recusada: [`Recusado por você: ${acao}`, 'Nada foi feito. O caso continua na fila.', 'neutra'],
    encaminhada: ['Encaminhado a uma pessoa', proposta?.motivo ?? fim, 'ambar'],
    falhou: ['A investigação não terminou', 'Nenhuma ação foi feita. Você pode tentar de novo.', 'neutra'],
    investigando: ['Investigação em andamento', 'O agente continua no servidor. Esta tela se atualiza sozinha.', 'neutra'],
  }[estado]
  return <div className={`decisao ${classe}`}><strong>{titulo}</strong><p>{texto}</p></div>
}

export function Caso({ caso, posicao, execucao, passosAoVivo, ocupado, aoInvestigar, aoDecidir }: {
  caso: CasoPublico; posicao: number; execucao?: ExecucaoPublica; passosAoVivo: Passo[] | null; ocupado: boolean
  aoInvestigar: () => void; aoDecidir: (id: string, decisao: 'aprovada' | 'recusada', mensagem?: string) => void
}) {
  const [rascunho, setRascunho] = useState<string | null>(null)
  const mostrada = passosAoVivo ? undefined : execucao
  const { proposta, estado } = mostrada ?? {}
  const aguardando = estado === 'aguardando' && !mostrada?.gravada
  const podeInvestigar = !passosAoVivo && (!estado || estado === 'falhou' || estado === 'recusada')
  const passos = passosAoVivo ?? mostrada?.passos ?? []

  return (
    <>
      <div className="titulo-caso">
        <h2>{NOME_DO_TIPO[caso.tipo]} · {caso.orderId}</h2>
        <Etiqueta caso={caso} execucao={mostrada} />
      </div>
      <dl className="fatos">
        <div><dt>Valor</dt><dd>{reais(caso.valor)}</dd></div>
        <div><dt>Atraso real</dt><dd>{caso.diasAtraso ? `${caso.diasAtraso} ${caso.diasAtraso === 1 ? 'dia útil' : 'dias úteis'}` : 'Dentro do prazo'}</dd></div>
        <div><dt>Transportadora</dt><dd>{caso.transportadora}, {caso.uf}</dd></div>
      </dl>
      <div className="conta">
        <strong>Por que está em {posicao}º lugar</strong>
        <p><span>Cancelar este pedido{caso.riscoCancelamento > 0 && `: ${porcento(caso.chanceCancelar)} × ${reais(caso.valor)} (valor do pedido)`}</span><span>{reais(caso.riscoCancelamento)}</span></p>
        <small>{caso.riscoCancelamento > 0 ? `${porcento(caso.chanceCancelar)} é a chance de cancelar com ${caso.motivoCancelamento}.` : `Não entra na conta: ${caso.motivoCancelamento}.`}</small>
        <p><span>Cliente não voltar: metade de {porcento(caso.chanceRecompra)} × {reais(caso.ticketMedio)} (ticket médio)</span><span>{reais(caso.riscoRecompra)}</span></p>
        <small>Cliente {caso.altoValor ? 'de alto valor' : 'comum'}, {caso.nPedidos} {caso.nPedidos === 1 ? 'pedido' : 'pedidos'}: {porcento(caso.chanceRecompra)} de chance de voltar a comprar. Um problema mal resolvido reduz essa chance pela metade.</small>
        <p className="total"><span>Total em risco</span><span>{reais(caso.risco)}</span></p>
      </div>

      {mostrada?.gravada && (
        <p className="gravada">Execução gravada em {new Date(mostrada.criadaEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. O limite da IA para hoje acabou, então este é um exemplo real já registrado, só para leitura.</p>
      )}
      {(passos.length > 0 || passosAoVivo) && (
        <div aria-live="polite" aria-busy={Boolean(passosAoVivo)}>
          <h3>O que o agente verificou</h3>
          <Passos passos={passos} />
          {passosAoVivo && <p className="pensando">O agente está investigando… Pode levar até 1 minuto.</p>}
        </div>
      )}
      {mostrada && <Decisao execucao={mostrada} />}

      {proposta?.mensagem && (
        <div>
          <h3 id="titulo-mensagem">Mensagem para {proposta.acao === 'cobrar_transportadora' ? 'a transportadora' : 'o cliente'} (simulação)</h3>
          {rascunho === null || !aguardando
            ? <p className="mensagem">{proposta.mensagem}</p>
            : <textarea className="mensagem" aria-labelledby="titulo-mensagem" value={rascunho} maxLength={1200} rows={5} autoFocus onChange={e => setRascunho(e.target.value)} />}
        </div>
      )}
      {aguardando && (
        <div className="acoes">
          <button className="botao principal" disabled={ocupado || rascunho?.trim() === ''}
            onClick={() => aoDecidir(mostrada!.id, 'aprovada', rascunho ?? undefined)}>
            {APROVAR[proposta!.acao] ?? 'Aprovar'}
          </button>
          <button className="botao" disabled={ocupado} onClick={() => setRascunho(rascunho === null ? proposta!.mensagem : null)}>
            {rascunho === null ? 'Editar mensagem' : 'Desfazer edição'}
          </button>
          <button className="botao" disabled={ocupado} onClick={() => aoDecidir(mostrada!.id, 'recusada')}>Recusar</button>
        </div>
      )}
      {podeInvestigar && (
        <div>
          <button className="botao destaque" onClick={aoInvestigar} disabled={ocupado}>
            {estado ? 'Investigar de novo' : 'Investigar com o agente'}
          </button>
          <p className="ajuda">O agente consulta o que precisa sobre cliente, padrões e custos. Depois decide o que fazer. Gastos acima de R$ 60 e reembolsos esperam sua aprovação.</p>
        </div>
      )}
    </>
  )
}
