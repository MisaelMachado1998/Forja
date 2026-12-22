# Forja

Gestão de várias empresas em um só lugar: tarefas, financeiro e permissões.

Pronto até aqui: login por convite, empresas, pessoas e permissões. Tarefas e
financeiro já aparecem como módulos de cada empresa, mas ainda sem telas.

## Papéis

| Papel | O que pode fazer |
|---|---|
| Dono | Tudo, em todas as empresas, inclusive convidar pessoas e mudar permissões |
| Financeiro | Só o financeiro das empresas liberadas |
| Funcionário | Só as tarefas das empresas liberadas |

O que cada papel pode fazer fica em `src/lib/permissions.ts`.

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
4. Na Vercel, importe o repositório e configure `DATABASE_URL`, `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`. Não coloque `DATABASE_ADMIN_URL` lá.

Não crie o `forja_app` pelo painel do Neon: usuários criados por lá ignoram o isolamento entre empresas.

## Como o isolamento funciona

O servidor confere o papel da pessoa em toda página e ação. Além disso, o
Postgres filtra as linhas por pessoa (Row Level Security), então uma consulta
sem filtro não mostra dados de outra empresa.

- Consulte dados de empresas sempre com `asUser` (`src/db/index.ts`). Fora dele, as tabelas vêm vazias.
- Tabela nova (cards, lançamentos) leva `company_id`, `ENABLE ROW LEVEL SECURITY`, as regras e os `GRANT`s na mesma migração. Use `drizzle/0001_isolamento.sql` como modelo. Um teste falha se o isolamento for esquecido.
