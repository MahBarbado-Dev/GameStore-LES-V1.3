# GameStore — E-commerce de jogos

Projeto da disciplina **Laboratório de Engenharia de Software — 2º semestre de 2026**.

Entregas implementadas:

- **Etapa 1 — Criação de Pedido:** carrinho, checkout, frete, cupons e registro do pedido com status `EM PROCESSAMENTO`.
- **Etapa 2 — CRUD de Cliente:** cadastrar, consultar, alterar, inativar e excluir clientes, com área administrativa e perfil do cliente.

O domínio foi adaptado da DRS de livraria para uma loja de jogos: livros → jogos, categorias → plataformas, grupo de precificação → preço já cadastrado no produto.

## Stack

- **API:** Node.js 24, TypeScript, Express 5, Prisma 6 + SQLite
- **Web:** React 19, Vite 7, React Router 7
- **Testes:** Playwright (7 cenários da Etapa 1, mantidos como regressão)
- Valores monetários em **centavos** (`Int`) para evitar erros de arredondamento
- Autenticação com JWT em cookie `httpOnly`
- Senhas com bcrypt; cartão persistido apenas com bandeira, nome impresso e últimos 4 dígitos (número completo e CVV não são gravados)

## Instalação em outra máquina

### Pré-requisitos

- **Git** instalado
- **Node.js 20.19 ou superior** (recomendado Node 24 — o projeto inclui `.nvmrc`; com nvm use `nvm install && nvm use`)
- **npm** (instalado junto com o Node)
- Internet na primeira instalação, para baixar dependências e engines do Prisma
- Portas **4000** (API) e **5173** (web) livres

### Passo a passo

Execute todos os comandos na **raiz do projeto**, onde fica o `package.json` principal.

**1. Clone o repositório e entre na pasta**

```bash
git clone <URL_DO_REPOSITORIO>
cd <NOME_DA_PASTA>
```

Se você recebeu o projeto em `.zip`, extraia e abra a pasta no terminal.

**2. Crie o arquivo de variáveis de ambiente**

```bash
# Git Bash, Linux ou macOS
cp api/.env.example api/.env
```

```powershell
# Windows PowerShell
Copy-Item api\.env.example api\.env
```

Opcionalmente, edite `api/.env` e troque `JWT_SECRET` por uma chave própria. O `.env` é ignorado pelo Git.

**3. Instale as dependências**

```bash
npm install
```

O comando é executado uma única vez na raiz e instala API e web (npm workspaces).

**4. Crie e popule o banco SQLite**

```bash
npm run db:reset
```

Esse comando aplica as migrations em `api/prisma/migrations`, executa o seed e cria `api/prisma/dev.db`.

**5. Inicie a aplicação**

```bash
npm run dev
```

A API sobe em `http://localhost:4000` e o site em **http://localhost:5173**. Aguarde as duas mensagens de servidor pronto antes de abrir o navegador.

**6. Testes automatizados (opcional)**

```bash
npx playwright install chromium   # baixa o navegador, apenas na primeira vez
npm run test:e2e                  # recria o banco e executa os 7 cenários
```

Atenção: `npm run test:e2e` **recria o banco**, apagando pedidos e dados criados manualmente.

### Contas de demonstração

| Código   | Perfil                                      | E-mail                 | Senha       | Situação              |
| -------- | ------------------------------------------- | ---------------------- | ----------- | --------------------- |
| CLI-0001 | Cliente demo (4 endereços, 2 cartões)       | `cliente@demo.com`     | `Senha@123` | Ativo                 |
| CLI-0002 | Ana Souza                                   | `ana.souza@demo.com`   | `Senha@123` | Ativo                 |
| CLI-0003 | Bruno Lima                                  | `bruno.lima@demo.com`  | `Senha@123` | Inativo (login bloqueado) |
| CLI-0004 | Carla Mendes                                | `carla.mendes@demo.com` | `Senha@123` | Ativo                 |
| ADM-0001 | Administrador                               | `admin@demo.com`       | `Admin@123` | Ativo                 |

O seed cria 24 jogos (8 por plataforma, sendo 3 sem estoque), cinco usuários, endereços residenciais/de cobrança/de entrega, cartões e oito cupons. O Bruno serve para demonstrar o bloqueio de login de cliente inativo. Para demonstrar a consulta de transações (RF0025), finalize uma compra com qualquer cliente e abra o dossiê dele na área administrativa.

### Problemas comuns

- **Porta ocupada:** encerre o processo que usa 4000/5173 ou ajuste a porta no `api/.env` e o proxy em `web/vite.config.ts`.
- **Versão do Node:** confira com `node -v` (precisa ser 20.19 ou superior).
- **Prisma desatualizado após trocar de branch:** rode `npm run prisma:generate -w api`.

## Etapa 1 — Criação de Pedido

| Requisito | Implementação |
| --------- | ------------- |
| RF0031 / RF0032 | Carrinho com adicionar, alterar quantidade, remover e visualizar itens |
| RF0033 | Compra criada a partir do carrinho |
| RF0034 | Frete calculado por região + quantidade de itens |
| RF0035 / RN0023 | Endereço do perfil ou novo endereço, com opção de incorporar ao perfil |
| RF0036 / RF0037 | Cartões do perfil ou novo cartão, com opção de salvar; cupons de troca e promocionais |
| RF0038 | Pedido finalizado com status `EM PROCESSAMENTO` |
| RN0031 | Estoque validado no carrinho e novamente na finalização |
| RN0033 | No máximo um cupom promocional por compra |
| RN0034 | Vários cartões por compra, mínimo de R$ 10,00 por cartão quando não há cupons |
| RN0035 | Com cupons, o cartão pode ficar abaixo de R$ 10,00 |
| RN0036 | Uso máximo dos cupons; excedente gera cupom de troca; cupom desnecessário é recusado |
| RN0024 / RN0025 | Campos obrigatórios do cartão e bandeira cadastrada no sistema |
| RNF0012 | Toda escrita gera `AuditLog` com data/hora, usuário, ação e dados alterados |

### Critério de frete (RF0034)

O frete é explicado na tela de checkout e calculado assim:

| Região | Estados | Valor base |
| ------ | ------- | ---------- |
| Sudeste | SP, RJ, MG, ES | R$ 9,90 |
| Sul | PR, SC, RS | R$ 12,90 |
| Centro-Oeste | DF, GO, MT, MS | R$ 15,90 |
| Nordeste | AL, BA, CE, MA, PB, PE, PI, RN, SE | R$ 18,90 |
| Norte | AC, AM, AP, PA, RO, RR, TO | R$ 22,90 |

Acrescenta-se **R$ 2,50 por item** (a soma das quantidades). Exemplo: 2 itens para SP → R$ 9,90 + 2 × R$ 2,50 = **R$ 14,90**.

### Cupons e pagamento

- Um cupom promocional por compra (**RN0033**).
- Vários cartões são aceitos; sem cupons, cada cartão precisa de no mínimo **R$ 10,00** (**RN0034**).
- Com cupons, o valor restante no cartão pode ser menor que R$ 10,00 (**RN0035**).
- Os cupons são aplicados do maior para o menor até cobrir o total. Cupons além do necessário são recusados como “desnecessários” (**RN0036**).
- Se os cupons superarem o total, a diferença vira um cupom de troca `TROCA-PED-...` disponível no perfil (**RN0036 / RF0045**).
- Não é possível finalizar com valor faltando ou sobrando nos cartões.

## Etapa 2 — CRUD de Cliente

A área administrativa fica em **http://localhost:5173/admin/clientes** e exige um usuário `ADMIN` (veja as contas de demonstração acima). O perfil do próprio cliente continua em `/profile`. As rotas `/api/admin/clients` respondem **403** para clientes comuns e **401** para clientes inativos.

### Operações

| Operação | Como demonstrar | Requisitos |
| -------- | --------------- | ---------- |
| **Cadastrar** | Admin → Clientes → **Novo cliente**. Informe dados pessoais, senha e confirmação, endereços residencial/cobrança/entrega e, opcionalmente, um cartão. | RF0021, RN0021–RN0027, RNF0031–RNF0033, RNF0035 |
| **Consultar** | Busque por nome, e-mail, código, CPF ou telefone; filtre por situação e ordene por nome, cadastro recente ou ranking. Clique em um cliente para abrir o dossiê. | RF0024, RF0025 |
| **Alterar** | No dossiê, edite os dados pessoais ou use os painéis de endereços e cartões. Cada endereço pode ser incluído, editado ou removido de forma independente, e o cartão preferencial pode ser trocado. | RF0022, RF0026, RF0027, RNF0034 |
| **Alterar senha** | O cliente troca apenas a senha em `/profile`; o administrador pode redefinir a senha no dossiê, sem alterar os demais dados. | RF0028, RNF0031–RNF0033 |
| **Inativar** | No dossiê, clique em **Inativar** e informe o motivo (opcional). O histórico é preservado e o login é bloqueado imediatamente, inclusive para sessões já abertas. **Reativar** reverte a situação. | RF0023 |
| **Excluir** | Clique em **Excluir**. A exclusão física só é permitida quando o cliente não possui pedidos; com histórico, a API responde **409** e orienta a usar a inativação. | Distinção inativação × exclusão |

### Regras e validações

- **Código único:** cada cliente recebe `CLI-0001`, `CLI-0002`... (`RNF0035`); o administrador recebe `ADM-0001`.
- **Dados obrigatórios** (`RN0026`): gênero, nome, data de nascimento, CPF, telefone (tipo + DDD + número), e-mail, senha e endereço residencial.
- **CPF e e-mail únicos**, com validação dos dígitos verificadores do CPF.
- **Ranking** (`RN0027`): número inteiro maior ou igual a zero.
- **Endereços tipados** (`RN0021`, `RN0022`): todo cliente mantém pelo menos um endereço residencial, um de cobrança e um de entrega. Remover ou mudar o tipo do último endereço de um tipo é bloqueado.
- **Composição do endereço** (`RN0023`): tipo de residência, tipo de logradouro, logradouro, número, bairro, CEP, cidade, estado e país são obrigatórios; observações são opcionais.
- **Cartões** (`RN0024`, `RN0025`, `RF0027`): número, nome impresso, bandeira cadastrada e código de segurança são validados; apenas bandeira, nome impresso, últimos 4 dígitos e apelido são gravados. Sempre existe um cartão preferencial.
- **Senha forte** (`RNF0031`): mínimo de 8 caracteres, com maiúscula, minúscula e símbolo; confirmação obrigatória (`RNF0032`) e hash bcrypt (`RNF0033`).
- **Auditoria** (`RNF0012`): criação, alteração, troca/redefinição de senha, inativação, reativação, exclusão e mudanças de endereço/cartão geram `AuditLog` com autor, data/hora e valores anterior/novo. O dossiê exibe essa linha do tempo.
- **Entrega × cobrança:** o checkout lista apenas endereços do tipo **Entrega**; os demais continuam disponíveis no perfil e no cadastro administrativo.

### Consulta de transações (RF0025)

O dossiê do cliente reúne os pedidos já realizados, com número, data, valor, status e detalhamento. Também mostra os totais de pedidos, valor gasto e cupons disponíveis. Para popular o histórico, finalize uma compra pela loja com o cliente; o pedido passa a aparecer no dossiê e na aba “Meus pedidos”.

### Observação sobre testes

Conforme orientação registrada para esta entrega, a Etapa 2 **não adiciona novos testes automatizados**. A suíte Playwright da Etapa 1 foi mantida como teste de regressão e continua com **7/7 cenários aprovados** após a implementação do CRUD de Cliente.

## Testes automatizados da Etapa 1

```bash
npm run test:e2e
```

O comando **recria o banco** (`db:reset`) e executa os 7 cenários do script de demonstração em um Chromium via Playwright. Todos os testes usam a interface real.

| # | Cenário | O que valida |
| - | ------- | ------------ |
| 1 | Múltiplos itens e ajuste de quantidade | 2× Gears 5 + 2× Halo Infinite, quantidade alterada no catálogo e no carrinho → **R$ 719,50** |
| 2 | Endereço e cartão salvos | Endereço “Trabalho” + Mastercard final 4444 → **R$ 112,30** |
| 3 | Novo endereço e novo cartão | Endereço no RJ e cartão novos, incorporados ao perfil → **R$ 47,30** |
| 4 | Múltiplos cartões | Tentativa de R$ 5,00 em um cartão é recusada (RN0034); depois R$ 100,00 + R$ 254,70 aprovados → **R$ 354,70** |
| 5 | Cupom + cartão abaixo de R$ 10,00 | Cupom de troca de R$ 40,00 e cartão de **R$ 7,30** (RN0035); segundo cupom promocional recusado (RN0033) |
| 6 | Cupons excedentes | R$ 40,00 + R$ 20,00 cobrem R$ 47,30 e geram cupom de troca de **R$ 12,70** (RN0036); terceiro cupom recusado |
| 7 | Pedido registrado | Os 6 pedidos anteriores aparecem em “Meus pedidos” com status **EM PROCESSAMENTO** |

O relatório HTML é gerado em `playwright-report/` (abra com `npx playwright show-report`).

## Estrutura

```
api/
  prisma/            schema, migrations e seed
  src/routes/        auth, catálogo, perfil, carrinho, checkout, pedidos e adminClients
  src/services/      frete, cupons, carrinho, pedidos e clientes
web/
  src/pages/         login, catálogo, carrinho, checkout, pedidos, perfil e admin/
  src/components/    layout, capas, status, ícones, AdminRoute e AddressFields
tests/               cenários Playwright da Etapa 1 e helpers
```

## Publicar no Git

O `.gitignore` já exclui `node_modules/`, `dist/`, bancos SQLite (`*.db`), arquivos `.env`, relatórios do Playwright e resultados de teste. O `.env.example` é versionado e serve de modelo para cada máquina.

1. Crie um repositório **vazio** no GitHub/GitLab (sem README e sem `.gitignore` para evitar conflito).
2. Na raiz do projeto, execute:

```bash
git init
git add .
git status        # confirme que api/.env, api/prisma/dev.db e node_modules NÃO aparecem
git commit -m "Entrega das etapas de criação de pedido e CRUD de cliente"
git branch -M main
git remote add origin <URL_DO_REPOSITORIO>
git push -u origin main
```

Para conferir os arquivos ignorados antes do commit:

```bash
git check-ignore api/.env api/prisma/dev.db node_modules
```

Se o repositório remoto já tiver conteúdo, rode `git pull --rebase origin main` antes do `push` ou recrie o repositório vazio. Nunca faça commit do `api/.env` nem do `dev.db`: cada máquina gera esses arquivos nos passos de instalação.

## Fora do escopo desta etapa

Validação do pagamento pela operadora, mudança de status após `EM PROCESSAMENTO`, baixa e reentrada de estoque, bloqueio/expiração de itens do carrinho, processo de troca, demais CRUDs administrativos (catálogo e cupons) e os gráficos gerenciais. Esses itens pertencem às próximas entregas da disciplina.

Para migrar para PostgreSQL basta trocar o `provider` no `schema.prisma` e recriar as migrations; o código de negócio não depende do SQLite.
