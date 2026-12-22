export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta a variável ${name}. Veja o arquivo .env.example.`);
    process.exit(1);
  }
  return value;
}
