# Forja

Gestão de várias empresas em um só lugar: tarefas, financeiro e permissões.

Pronto até aqui: login por convite, recuperação de senha, empresas, pessoas e
permissões, lançamentos financeiros, quadro de cards com checklist, comentários e
histórico de movimentações, e início com o resumo de tudo.

## Demonstração

`docs/index.html` é uma demonstração estática, com dados de exemplo, para o
GitHub Pages. Ela não usa o servidor nem o banco: imita as telas do app e
precisa ser atualizada à parte.

## Papéis

| Papel | O que pode fazer |
|---|---|
| Dono | Tudo, em todas as empresas, inclusive convidar pessoas e mudar permissões |
| Financeiro | Vê e atualiza só o financeiro das empresas liberadas, sem os totais do grupo |
| Funcionário | Vê só os cards das empresas liberadas, com checklist e comentários, e move os cards entre as colunas |

O que cada papel pode fazer fica em `src/lib/permissions.ts` e nas regras do banco (`drizzle/`).

## Rodar no computador

Precisa de Node 22 e de um Postgres.

1. `npm install`
2. Copie `.env.example` para `.env.local` e preencha.
3. `npm run db:migrate` cria o usuário `forja_app` e as tabelas.
4. `npm run grupo:criar -- "Nome do grupo" email@do-dono.com` mostra o link de convite do primeiro dono.
5. `npm run dev`

Os testes usam um banco separado, que é apagado a cada execução (o nome precisa terminar em `_test`):

```
TEST_DATABASE_ADMIN_URL=postgres://postgres:postgres@localhost:5432/forja_test npm test
```

## Publicar (Neon e Vercel)

1. Crie um projeto no Neon.
2. No seu computador, preencha o `.env.local` com os dados de produção:
   - `DATABASE_ADMIN_URL`: a conexão do dono do banco, sem `-pooler`.
   - `DATABASE_URL`: a mesma conexão com `-pooler`, trocando o usuário por `forja_app` e a senha por uma nova, longa e aleatória.
   - `BETTER_AUTH_URL`: o endereço público do app.
3. Rode `npm run db:migrate` e `npm run grupo:criar`.
4. Na Vercel, importe o repositório e configure `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e as variáveis de e-mail abaixo. Não coloque `DATABASE_ADMIN_URL` lá.

Não crie o `forja_app` pelo painel do Neon: usuários criados por lá ignoram o isolamento entre empresas.

## Financeiro da Gelabox

O financeiro da Gelabox vem da API dela, só para leitura. Quando alguém abre o
Forja e a última busca tem mais de 10 minutos, o app busca de novo e mostra a
hora da atualização. Se a Gelabox não responder, valem os últimos dados recebidos.

1. Gere uma chave com `openssl rand -hex 32`. Ela vai em `GELABOX_KEY` aqui e em `FORJA_KEY` na vendas-api.
2. Configure também `GELABOX_URL` (exemplo em `.env.example`).
3. Com a empresa já cadastrada, rode `npm run gelabox:ligar -- gelabox`. O argumento é o final do endereço dela (`/empresas/gelabox`).

## E-mails

O app envia o convite e o link de recuperação de senha por SMTP, então serve
qualquer serviço de e-mail. Preencha `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD` e `EMAIL_FROM` (exemplo em `.env.example`).

| Serviço | `SMTP_HOST` | `SMTP_USER` | `SMTP_PASSWORD` | Precisa de |
|---|---|---|---|---|
| Resend | `smtp.resend.com` | `resend` | chave de API | domínio próprio verificado |
| Gmail | `smtp.gmail.com` | o endereço do Gmail | senha de app | verificação em duas etapas |

Sem essas variáveis o app continua funcionando: o dono copia o link do convite
e a tela de recuperação avisa que o envio está desligado.

## Como o isolamento funciona

O servidor confere o papel da pessoa em toda página e ação. Além disso, o
Postgres filtra as linhas por pessoa (Row Level Security), então uma consulta
sem filtro não mostra dados de outra empresa.

- Consulte dados de empresas sempre com `asUser` (`src/db/index.ts`). Fora dele, as tabelas vêm vazias.
- Tabela nova com dados de empresa leva `company_id`, `ENABLE ROW LEVEL SECURITY`, as regras e os `GRANT`s na mesma migração. Use `drizzle/0003_isolamento_modulos.sql` como modelo. Um teste falha se o isolamento for esquecido.
