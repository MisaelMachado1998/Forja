// Banco só de teste: ele é apagado e recriado a cada execução.
export const adminUrl =
  process.env.TEST_DATABASE_ADMIN_URL ?? "postgres://postgres:postgres@localhost:5432/forja_test";

const url = new URL(adminUrl);
if (!url.pathname.endsWith("_test")) throw new Error("O banco de teste precisa terminar em _test.");
url.username = "forja_app";
url.password = "senha-de-teste";
export const appUrl = url.toString();
