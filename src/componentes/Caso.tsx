'use client'

import { useState } from 'react'
import { DO_CASO } from '@/chat/prontas'
import type { CasoPublico, ExecucaoPublica } from '@/dados/publico'
import { LIMITE_DIARIO, type Passo } from '@/dados/repositorio'
import { NOME_DO_FOCO } from '@/dominio/focos'
import { NOME_DA_ACAO } from '@/politica/avaliar'
import { contaDoReenvio, reais } from '@/politica/valores'
import { Etiqueta } from './Hoje'
import { Pergunte } from './Pergunte'
import { Risco } from './Risco'
import { NOME_DO_TIPO } from './textos'

const APROVAR = { reenviar: 'Aprovar reenvio', reembolsar: 'Aprovar reembolso' } as Record<string, string>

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

function Decisao({ valor, execucao: { estado, proposta, custo, passos } }: { valor: number; execucao: ExecucaoPublica }) {
  const acao = proposta && NOME_DA_ACAO[proposta.acao].toLowerCase() + (custo ? ` por ${reais(custo)}` : '')
  const politica = passos.findLast(p => p.tipo === 'politica')?.detalhe
  const fim = passos.at(-1)?.detalhe
  const [titulo, texto, classe] = {
    aguardando: [`Decisão: ${acao}`, `${politica} Nada é feito sem a sua aprovação.`, 'ambar'],
    executada: [`Feito pelo agente: ${acao}`, `${politica}${proposta?.acao === 'cobrar_transportadora' ? ' O pedido continua na fila até ser entregue.' : proposta?.acao === 'pedir_dado_cliente' ? ' O pedido continua na fila até o cliente responder.' : ''}`, 'verde'],
    aprovada: [`Aprovado por você: ${acao}`, 'Ação registrada.', 'verde'],
    recusada: [`Recusado por você: ${acao}`, 'Nada foi feito. O caso continua na fila.', 'neutra'],
    encaminhada: ['Encaminhado a uma pessoa', proposta?.motivo ?? fim, 'ambar'],
    falhou: ['A investigação não terminou', 'Nenhuma ação foi feita. Você pode tentar de novo.', 'neutra'],
    investigando: ['Investigação em andamento', 'O agente continua no servidor. Esta tela se atualiza sozinha.', 'neutra'],
  }[estado]
  return <div className={`decisao ${classe}`} tabIndex={-1}><strong>{titulo}</strong><p>{texto}</p>{proposta?.acao === 'reenviar' && custo > 0 && <small>Custo do reenvio: {contaDoReenvio(valor, custo)}. Os dados não mostram se há estoque.</small>}</div>
}

export function Caso({ caso, posicao, execucao, passosAoVivo, ocupado, semCota, rascunho, aoEditar, aoInvestigar, aoDecidir }: {
  caso: CasoPublico; posicao: number; execucao?: ExecucaoPublica; passosAoVivo: Passo[] | null; ocupado: boolean; semCota: boolean
  rascunho: string | null; aoEditar: (texto: string | null) => void
  aoInvestigar: () => void; aoDecidir: (id: string, decisao: 'aprovada' | 'recusada', mensagem?: string) => void
}) {
  // Só puxa o teclado quando a pessoa abre a edição, não quando volta a um caso já editado.
  const [abriuAgora, setAbriuAgora] = useState(false)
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
        <div><dt>Situação registrada</dt><dd>{caso.situacao}</dd></div>
      </dl>
      {caso.foco && <p>Faz parte de um problema que se repete: {NOME_DO_FOCO[caso.foco]}. O plano está em Causas.</p>}
      <Risco caso={caso} posicao={posicao} />

      {mostrada?.gravada && (
        <p className="gravada">Execução gravada em {new Date(mostrada.criadaEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. O limite da IA para hoje acabou, então este é um exemplo real já registrado, só para leitura.</p>
      )}
      {(passos.length > 0 || passosAoVivo) && (
        <div aria-live="polite" aria-busy={Boolean(passosAoVivo)}>
          <h3>O que o agente verificou</h3>
          <Passos passos={passos} />
          {passosAoVivo && <p className="pensando">O agente está investigando… Costuma levar até 1 minuto. Com muita gente usando, pode levar alguns.</p>}
        </div>
      )}
      {mostrada && <Decisao valor={caso.valor} execucao={mostrada} />}

      {proposta?.mensagem && (
        <div>
          <h3 id="titulo-mensagem">{estado === 'recusada' ? 'Mensagem não enviada' : aguardando ? 'Rascunho da mensagem' : 'Mensagem'} para {proposta.acao === 'cobrar_transportadora' ? 'a transportadora' : 'o cliente'} (simulação)</h3>
          {rascunho === null || !aguardando
            ? <p className="mensagem">{proposta.mensagem}</p>
            : <textarea className="mensagem" aria-labelledby="titulo-mensagem" value={rascunho} maxLength={1200} rows={5} autoFocus={abriuAgora} onChange={e => aoEditar(e.target.value)} />}
        </div>
      )}
      {proposta && !mostrada?.gravada && (
        <Pergunte contexto={{ tipo: 'caso', orderId: caso.orderId }} prontas={DO_CASO} exemplo="Pergunte sobre este caso" titulo={aguardando ? 'Pergunte antes de aprovar' : 'Pergunte sobre este caso'} />
      )}
      {aguardando && (
        <div className="acoes">
          <button className="botao principal" disabled={ocupado || rascunho?.trim() === ''}
            onClick={() => aoDecidir(mostrada!.id, 'aprovada', rascunho ?? undefined)}>
            {APROVAR[proposta!.acao] ?? 'Aprovar'}
          </button>
          <button className="botao" disabled={ocupado} onClick={() => { setAbriuAgora(true); aoEditar(rascunho === null ? proposta!.mensagem : null) }}>
            {rascunho === null ? 'Editar mensagem' : 'Desfazer edição'}
          </button>
          <button className="botao" disabled={ocupado} onClick={() => aoDecidir(mostrada!.id, 'recusada')}>Recusar</button>
        </div>
      )}
      {podeInvestigar && (
        <div>
          <button className={semCota ? 'botao' : 'botao destaque'} onClick={aoInvestigar} disabled={ocupado}>
            {semCota ? 'Procurar investigação gravada' : estado ? 'Investigar de novo' : 'Investigar com o agente'}
          </button>
          <p className="ajuda">{semCota
            ? 'O limite de uso da IA foi atingido. Se este caso já tiver uma investigação gravada, ela aparece aqui.'
            : 'O agente consulta o que precisa sobre cliente, padrões e custos. Depois decide o que fazer. Reembolsos, gastos acima de R$ 60 e reenvios de pedidos que já aguardam alguém esperam sua aprovação.'}</p>
          {!semCota && <p className="ajuda">Até <strong>{LIMITE_DIARIO.caso} casos</strong> com IA por visitante, por dia.</p>}
        </div>
      )}
    </>
  )
}
