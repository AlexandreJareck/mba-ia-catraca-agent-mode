# Catraca

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups), construída **em modo
agente** a partir de um brief de uma página. O caminho foi:
1. PRD;
2. spec, plano e contrato de cada feature;
3. implementação por agentes em waves, uma delas em paralelo, integrada por PRs;
4. avaliação independente de cada feature por um agente que não a implementou;
5. fluxo do avaliador completo rodado no `main`.

- Brief (fonte da verdade): [docs/brief.md](docs/brief.md) · Ponto de entrada dos agentes: [AGENTS.md](AGENTS.md)

## Como rodar

**Pré-requisitos** (máquina do avaliador):
- Linux ou macOS com **Docker** (Compose v2), **Git** e **Node.js LTS**. Nada mais roda no host: o
  PostgreSQL e o app rodam em containers.
- A porta `3000` precisa estar livre (para trocar: `CATRACA_PORT=<porta>`).
- No Windows, use o WSL.

| O quê | Comando |
|---|---|
| Subir tudo a partir de um clone limpo (build, banco, schema, **seed**) | `npm run up` |
| Derrubar tudo que o `up` iniciou | `npm run down` |
| Gates (checagem de sintaxe + todos os testes automatizados, em containers) | `npm run gates` |
| Fluxo do avaliador automatizado, passos 2–16 (com a stack no ar, cerca de 2 min) | `node scripts/evaluator-flow.mjs` |
| Rajada de concorrência do passo 15 do brief em N eventos novos | `bash scripts/burst.sh 5` |

```bash
git clone https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode catraca && cd catraca
npm run up        # docker compose up -d --build --wait  → pronto quando o comando retorna
npm run gates     # projeto compose isolado, banco descartável, sai com 0 em caso de sucesso
npm run down      # docker compose down --remove-orphans → nenhum container e nenhuma porta abertos
```

- O `up` não precisa de `npm install` nem de outro passo. As migrações e a seed idempotente rodam
  quando o container do app sobe, e o `--wait` só retorna quando o app está saudável.
- O `down` remove os containers e a rede, mas mantém o volume do banco. Subir de novo reinicia com os
  mesmos dados, e a seed roda outra vez sem erro e sem duplicar contas. Para zerar tudo:
  `docker compose down -v`.
- O modo padrão usa o **gateway simulado** com os tempos do brief. Não existe chave de pagamento em lugar nenhum.

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:3000 |
| API de parceiros (`$API`) | http://localhost:3000 (rotas em `/api/partner/…`) |
| Health check | http://localhost:3000/health |

## Credenciais (da seed)

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `catraca123` |
| Organizador B | `organizador.b@catraca.test` | `catraca123` |
| Participante da seed | `participante@catraca.test` | `catraca123` |
| Chave da API de parceiros (`$KEY`, cabeçalho `X-Api-Key`) | `catraca-partner-key-2026` | |

```bash
WEB=http://localhost:3000; API=http://localhost:3000; KEY=catraca-partner-key-2026
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"
```

Telas principais:
- `/`: vitrine;
- `/register` e `/login`;
- `/my-tickets`: meus ingressos (participante);
- `/organizer`: eventos do próprio organizador;
- `/organizer/events/new`: novo evento;
- `/organizer/events/{id}`: página de gestão (editar, publicar, painel, check-in, cancelar).

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Brief (literal) e instruções de execução | [docs/brief.md](docs/brief.md), [docs/challenge-instructions.md](docs/challenge-instructions.md) |
| **PRD**: 8 features com provê/consome e critérios de aceite, 14 critérios cross-feature (um por aresta do grafo), tabela de cobertura de R01–R13, grafo de dependências, waves, fora de escopo | [docs/prd.md](docs/prd.md) |
| Ponto de entrada dos agentes (comandos, regras, mapa dos artefatos) | [AGENTS.md](AGENTS.md) (o `CLAUDE.md` aponta para ele) |
| Guia de avaliação (regras de isolamento + formato do relatório) | [docs/evaluation-guide.md](docs/evaluation-guide.md) |
| **Arquivo de estado** (status + relatório mais recente de cada feature) | [docs/project-state.json](docs/project-state.json) |
| Verificação final integrada no `main` (fluxo do avaliador 1–18, clone limpo, Linux) | [docs/verification/2026-11-30-main-4b97232.md](docs/verification/2026-11-30-main-4b97232.md) (+ logs brutos). As anteriores valem para o código de antes: [2026-11-29-main-cfea80f.md](docs/verification/2026-11-29-main-cfea80f.md), antes do #13, e [2026-11-28-main-cee4861.md](docs/verification/2026-11-28-main-cee4861.md), antes do #10 |

Pastas das features. Cada uma tem `spec.md`, `plan.md`, `contract.md` e `evaluations/` (relatórios imutáveis):

| ID | Feature | Wave | Pasta | PR |
|---|---|---|---|---|
| F01 | Plataforma e harness | W1 | [docs/features/F01-platform-harness](docs/features/F01-platform-harness) | [#1](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/1) |
| F02 | Contas e acesso | W2 | [docs/features/F02-accounts-access](docs/features/F02-accounts-access) | [#2](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/2) |
| F03 | Gestão de eventos | W3 | [docs/features/F03-event-management](docs/features/F03-event-management) | [#3](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/3) |
| F04 | Venda de ingressos e gateway simulado | W4 | [docs/features/F04-ticket-sales-gateway](docs/features/F04-ticket-sales-gateway) | [#4](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/4) |
| F05 | API de parceiros | **W5 (paralela)** | [docs/features/F05-partner-api](docs/features/F05-partner-api) | [#6](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/6) |
| F06 | Check-in e painel | **W5 (paralela)** | [docs/features/F06-checkin-dashboard](docs/features/F06-checkin-dashboard) | [#5](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/5) |
| F07 | Cancelamento de evento | **W5 (paralela)** | [docs/features/F07-event-cancellation](docs/features/F07-event-cancellation) | [#7](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/7) |
| F08 | Fluxo de aceite integrado | W6 | [docs/features/F08-integrated-flow](docs/features/F08-integrated-flow) | [#8](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/8) |

### Wave paralela W5: PRs

- [#6 F05 API de parceiros](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/6): commits de 16:05:01 a 16:06:54 (28/11/2026, -03:00)
- [#5 F06 Check-in e painel](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/5): commits de 16:02:55 a 16:05:52
- [#7 F07 Cancelamento de evento](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/7): commits de 16:05:21 a 16:06:28

Cada feature foi construída ao mesmo tempo por um agente implementador próprio, no seu próprio git
worktree e branch: `feat/f05-partner-api`, `feat/f06-checkin-dashboard` e `feat/f07-event-cancellation`.
Os três branches saíram do mesmo commit do `main`. O primeiro commit de cada PR da W5 é anterior ao
último commit dos outros dois, o que pode ser conferido na aba "Commits" de cada PR. Os três editaram
`src/app.js` (a ligação das rotas), e os merges resolveram os conflitos resultantes.

## Decisões

### Stack e por quê

- **Node.js 22 (JavaScript ESM puro, sem build) + Express 4 + HTML renderizado no servidor.**
  - O host do avaliador já tem Node LTS.
  - Sem bundler nem transpilador, o ciclo de cada agente fica rápido.
  - Formulários HTML simples são testáveis com `curl` e com o test runner do Node.
  - Só duas dependências: `express` e `pg`.
- **PostgreSQL 16.** Os locks de linha dão uma garantia de lotação que dá para analisar e provar (R07).
  `timestamptz` e centavos em inteiro mantêm datas e valores exatos.
- **Docker Compose** para tudo: banco e app, mais um projeto compose separado para os gates, com banco
  em tmpfs. O host não precisa de nada além de Docker, Git e Node.
- **Testes** com o `node:test` nativo do Node:
  - testes unitários;
  - testes de integração que sobem o app real dentro do processo, contra o banco dos gates, e o usam via HTTP.

### Como R07 é garantida sob concorrência, e como isso é provado

Existe um **único caminho de compra**, `purchaseTicket` em `src/sales/service.js`, usado pela vitrine e
pela API de parceiros. Ele roda numa transação que começa com
`SELECT * FROM events WHERE id = $1 FOR UPDATE`: a linha do evento é o ponto que serializa as compras
de cada evento.

Com o lock na mão, a compra:
- confere se o evento está publicado;
- conta as vagas ocupadas a partir de `tickets` (`pending + confirmed`, nunca um contador guardado à parte);
- insere o ingresso pendente somente se `ocupadas < lotação`.

Todas as outras operações que mexem em vagas pegam **o mesmo lock**:
- edição de lotação, que recusa valores abaixo de `pending + confirmed`;
- cancelamento;
- check-in.

Como é um lock do banco, a garantia vale para qualquer número de processos do app e de conexões do pool.

A prova está em três níveis:
1. **Gates** (`test/integration/concurrency.test.js`, `partner-api.test.js`, `events.test.js`):
   - 10 rodadas de 30 compras simultâneas pela vitrine em eventos de lotação 5, com exatamente 5 aceitas em cada uma;
   - rodadas mistas de vitrine e parceiro;
   - compras competindo com edições de lotação;
   - duas rodadas de 30 compras simultâneas pela API.

   Todas confirmam `ocupadas ≤ lotação` no banco.
2. **O pipeline exato do brief** (`seq 30 | xargs -P 30 curl …`), em `scripts/burst.sh`, rodado em vários
   eventos novos contra a stack real. Os resultados estão em [docs/verification/](docs/verification/).
3. **O fluxo do avaliador** (`scripts/evaluator-flow.mjs`, passo 15 com E4 e E5) e os avaliadores
   independentes, que rodaram as próprias rajadas.

### Como funciona a resposta assíncrona do gateway

A compra nunca espera o gateway (R06). Dentro da transação da compra, o gateway simulado
(`src/sales/gateway.js`) decide o resultado e o atraso pelo final do cartão:

| Final | Resultado | Tempo |
|---|---|---|
| `0001` | aprovado | 2–5 s |
| `0002` | recusado | 2–5 s |
| `0003` | aprovado | 30–40 s |
| `0004` | recusado | 30–40 s |
| qualquer outro | recusado | 2–5 s |

A cobrança é **gravada** em `gateway_charges`, com o horário da resposta em `respond_at`. Um worker do
gateway (`src/sales/gateway-worker.js`), iniciado junto com o servidor, verifica a cada 200 ms e
entrega cada resposta vencida na sua própria transação curta:

```sql
UPDATE tickets SET status = 'confirmed' | 'declined' WHERE id = $1 AND status = 'pending'
```

Essa atualização condicional é o que torna o cancelamento definitivo (R11). Uma resposta que chega
depois do cancelamento encontra o ingresso `cancelled` ou `refunded` e não altera nada.

Quando uma resposta e um cancelamento chegam juntos, os locks de linha do PostgreSQL definem a ordem:
- se a aprovação vem primeiro, o cancelamento transforma `confirmed` em `refunded`;
- se o cancelamento vem primeiro, a condição do worker deixa de casar.

Como as respostas ficam gravadas, elas sobrevivem a reinícios do app. As janelas padrão são 2,0–4,3 s
e 30,5–39,5 s, dentro das janelas do brief, com folga para o intervalo do worker e para o recarregamento
da página. Os testes só encurtam esses tempos por variáveis de ambiente `GATEWAY_*`, definidas em
`docker-compose.gates.yml`.

### Como a avaliação foi isolada da implementação

- **Implementadores:** a sessão orquestradora do Claude Code (Opus 5.5) implementou F01–F04 e F08.
  Três subagentes implementadores separados construíram F05, F06 e F07 em paralelo, cada um no seu worktree.
- **Avaliadores:** **toda** avaliação foi feita por um **novo subagente do Claude Code, com contexto vazio**.
  Nunca o implementador, e nunca reaproveitado. Cada avaliador recebeu só a URL do repositório, o ID
  da feature e o SHA do commit.
- **Como cada avaliador trabalhou**, seguindo o [docs/evaluation-guide.md](docs/evaluation-guide.md):
  1. clonou o repositório numa pasta nova e fez checkout do commit;
  2. subiu a stack na sua própria porta e no seu próprio projeto compose;
  3. executou cada item do contrato com comandos reais;
  4. escreveu **um relatório novo**, com data, commit avaliado, ferramenta e modelo, e veredito por item com evidência;
  5. commitou só esse arquivo, como `Catraca Evaluator Agent`. A exceção é a reavaliação da F04 em `cd3955a` (commit `8158da1`), que saiu com a identidade git padrão da máquina porque a instrução ao avaliador não definiu outra. O avaliador foi igualmente um subagente novo, com contexto vazio.
- Os avaliadores eram proibidos de editar código ou contratos. Os relatórios nunca são editados
  depois: `git log --format="%h %ad" --date=iso -- <relatório>` mostra um único commit para cada um.
- Por fim, o produto integrado no `main` foi verificado a partir de um clone limpo com o fluxo do
  avaliador completo (passos 1–18), registrado em [docs/verification/](docs/verification/).

### Outras decisões

- Um único servidor para web e API (`$WEB = $API`). Os erros da API são JSON, e as páginas web são
  HTML em pt-BR com as mensagens literais do brief.
- Fuso fixo `-03:00`.
- Preços digitados em reais (`100,00`) e guardados em centavos.
- Códigos de ingresso com 8 caracteres de um alfabeto sem `Z`, `O`, `0`, `I`, `1` e `L`, então
  `ZZZZZZZZ` nunca é um código válido.
- Isolamento entre organizadores: toda consulta da área de organizador filtra por
  `organizer_id = usuário atual`. O evento de outro organizador fica idêntico a um evento inexistente:
  página 404 sem nenhum dado.
- A página de gestão é extensível por um registro de seções (F03). Foi isso que permitiu construir a
  F06 e a F07 em paralelo, sem editar as views da F03.
- Endurecimento depois da revisão pós-entrega (PR "Review hardening"), além do que o brief exige:
  - **POSTs de formulário vindos de outro site são recusados** (`src/auth/same-origin.js`). Um POST
    web cujo `Origin` é outro host, ou cujo `Sec-Fetch-Site` é `cross-site` ou `same-site`, recebe
    403 antes de chegar a qualquer rota. Requisições sem esses cabeçalhos (curl, scripts) passam, e a
    API de parceiros não é afetada, porque autentica por `X-Api-Key`.
  - **As confirmações da página de gestão usam textos fixos** (`src/events/flash.js`). O redirect leva
    só uma chave (`?ok=published`), então uma URL montada não consegue fazer a página exibir texto arbitrário.

## Fora de escopo

Como no brief:
- deploy;
- gateway real, e-mail e notificações;
- app mobile e qualidade visual;
- cadastro de organizador;
- compra de mais de um ingresso, mapa de assentos, e cancelamento ou transferência de ingresso pelo participante;
- atualização em tempo real (basta recarregar a página);
- tratamento de fuso horário.
