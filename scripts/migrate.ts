import { migrate } from "../src/db/migrate";
import { requireEnv } from "./env";

await migrate(requireEnv("DATABASE_ADMIN_URL"), requireEnv("DATABASE_URL"));
console.log("Banco atualizado.");
