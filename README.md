# Destrava: central de exceções

**Um agente de IA que decide quais pedidos com problema tratar primeiro, investiga cada um e resolve, ou pede a aprovação de uma pessoa.**

[Abrir o site](https://agente-excecoes.vercel.app) (público, sem login)

> Primeira versão deste README. A avaliação do agente ainda está em andamento.

Projeto individual para o Desafio AI-First do Gogroup, problema 2 (Operações). O enunciado e os dados são sigilosos e não estão neste repositório. Os exemplos do código usam pedidos inventados.

## O problema

Todo dia, uma loja virtual tem pedidos que saem do caminho normal: atrasam, somem, chegam quebrados ou são devolvidos. São as **exceções**. O time trata 150 por dia, mas há 2.000 na fila. Atender por ordem de chegada deixa casos caros esperando.

O Destrava responde a quatro perguntas:

| Pergunta | Resposta com os dados do desafio |
|---|---|
| Quais pedidos tratar hoje? | Os 150 de maior risco. Eles somam R$ 15,9 mil em risco, contra R$ 6,6 mil por ordem de chegada |
| O que causa os problemas? | Seis focos concentram 908 casos: rota, turno, transportadora, impressora, lote e falta de estoque |
| O que é caso a caso e o que exige mudar o processo? | 1.023 casos se resolvem um a um; 977 pedem mudança no processo, somando os focos e os atrasos calculados errado |
| Quanto dinheiro está em risco? | R$ 54,6 mil. Quanto se recupera depende de quantos casos terminam bem: o site deixa mudar esse número |

## O que a ferramenta faz

| Tela | Para que serve |
|---|---|
| **Início** | Explica como o agente funciona e o que precisa de aprovação |
| **Hoje** | Mostra a fila por risco. O agente investiga o pedido, age ou espera a decisão |
| **Causas** | Mostra os problemas que se repetem, com um plano para aprovar ou recusar |
| **Resultado** | Compara atender por risco e por ordem de chegada, e registra o que foi feito |
| **Perguntar** | Chat que consulta os dados e mostra a fonte de cada resposta. Só consulta, não age |

As ações são **simuladas**: nenhuma mensagem é enviada e nenhum pedido real muda. A IA é de verdade.

### Teste em 2 minutos

1. Abra **Hoje** e escolha um pedido.
2. Toque em **Investigar com o agente** e acompanhe o que ele consulta.
3. Se ele parar, leia o custo e o motivo, e aprove ou recuse.
4. Veja o registro em **Resultado**.

Cada visitante tem 5 investigações e 10 perguntas com IA por dia. Se a cota gratuita da IA acabar, o site mostra uma investigação gravada, quando o pedido tiver uma.

## Com que dados trabalha

Todos os dados são sintéticos, com data de referência em 30/09/2026.

| Dado | O que o agente usa |
|---|---|
| Pedidos com exceção | Tipo do problema, valor pago, datas, situação e onde o pedido foi produzido e separado |
| Clientes | Quantidade de pedidos, total gasto e contatos com o atendimento |
| Transportadoras | Prazo combinado e frete médio por estado |
| Regras da empresa | Capacidade do time, custos e chances de cancelamento e de recompra |

São 11 tipos de exceção: atraso, extravio, rastreio parado, devolução, avaria, vazamento, item faltante, falha de personalização, pagamento pendente, ruptura (falta de estoque) e endereço divergente.

## Como o risco é calculado

```text
risco = chance de cancelar × valor do pedido
      + metade da chance de recompra × ticket médio do cliente
```

As porcentagens são da empresa. O que os dados não respondem é **escolha deste projeto**, e pode mudar:

- O risco conta uma única compra futura por cliente, para não exagerar.
- Pagamento pendente não conta como cancelamento.
- Entrega no fim de semana logo depois do prazo conta como 1 dia de atraso.
- O agente reenvia sozinho até R$ 60.
- Pedido atrasado só pode ser reposto depois de 10 dias úteis de atraso, a faixa com a maior chance de cancelar. Daí em diante, se reenviar custa menos que a perda esperada, só cobrar a transportadora é recusado, e uma pessoa decide a reposição.

## Como o agente funciona

**O código calcula, o agente investiga e decide, a política autoriza.**

```mermaid
flowchart TD
  V["Visitante<br/>sem login"] --> S["Site e rotas<br/>Next.js na Vercel"]
  S --> R["Regras do negócio<br/>prazo, risco e fila"]
  S --> A["Agente"]
  S --> C["Chat<br/>só consulta"]
  A <--> G["Modelos de IA<br/>no Groq"]
  C <--> G
  A --> P{"Política<br/>código fixo"}
  P -->|permitido e barato| E["Executa<br/>simulação"]
  P -->|caro ou incerto| H["Espera uma pessoa"]
  P -->|não permitido| A
  R <--> B[("Banco<br/>Supabase")]
  E --> B
  H --> B
```

1. O agente recebe o pedido e as ações aceitas para aquele tipo de problema.
2. Ele escolhe o que consultar: **cliente**, **problemas que se repetem** ou **custos**.
3. Propõe uma ação, o motivo e a mensagem: cobrar a transportadora, pedir um dado ao cliente, reenviar, reembolsar ou encaminhar a uma pessoa.
4. A política confere a proposta. Ela é código comum, não depende da IA, e a IA não consegue contorná-la.

| O agente faz sozinho | Espera aprovação |
|---|---|
| Cobrar a transportadora | Todo reembolso |
| Pedir um dado ao cliente | Reenvio acima de R$ 60 |
| Reenviar por até R$ 60 | Reenvio de pedido atrasado ou que já aguarda alguém |
| | Mudança em um processo |

### Modelos

| Uso | Modelo principal | Reserva |
|---|---|---|
| Agente | `openai/gpt-oss-120b` | `qwen/qwen3.8-27b` |
| Chat | `openai/gpt-oss-20b` | `qwen/qwen3.8-27b` |

A reserva entra quando o principal falha ou fica sem cota.

## Tecnologias

| Parte | Tecnologia |
|---|---|
| Site e servidor | Next.js 16, React 19 e TypeScript |
| Banco | Supabase (PostgreSQL) |
| IA | Modelos abertos, pela API do Groq |
| Validação | Zod |
| Testes | Vitest |
| Hospedagem | Vercel |

### Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `src/dominio` | Prazo, risco, fila e focos |
| `src/politica` | O que o agente pode fazer sozinho |
| `src/agente` | Investigação, consultas e planos |
| `src/chat` | Perguntas e respostas com fonte |
| `src/dados` | Banco, sessão e o que o navegador pode receber |
| `src/app` e `src/componentes` | Telas e rotas |
| `tests` | Testes automáticos |

## Privacidade e segurança

- **Sem login:** um cookie anônimo separa as ações de cada visitante.
- **Cliente protegido:** o ID do cliente fica no servidor. Nem o navegador nem a IA o recebem.
- **Chaves no servidor:** nenhuma chave vai para o navegador ou para o repositório.
- **Conferência automática:** um teste procura dados do desafio e chaves em todos os arquivos e no histórico do Git.

## Rodar no computador

Precisa do Node 24.

```bash
npm install
cp .env.example .env.local   # preencha GROQ_API_KEY
npm run dev
```

Sem os valores do Supabase, o site usa 33 pedidos inventados, em memória. Sem a chave do Groq, as telas abrem, mas o agente e o chat livre não funcionam.

```bash
npm test
```

## Limites conhecidos

- Os dados não mostram estoque: quem aprova um reenvio precisa conferir.
- Os focos mostram onde os problemas se concentram, não provam a causa.
- O retrato é de um dia só: não inclui casos novos nem atrasos que pioram.
- A cota gratuita da IA é dividida entre todos os visitantes.

## Como foi construído

Com Claude Code, usando testes escritos antes do código. As decisões de negócio, as aprovações e os testes de uso são do autor.
