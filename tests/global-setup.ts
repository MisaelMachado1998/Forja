import pg from "pg";
import { migrate } from "../src/db/migrate";
import { adminUrl, appUrl } from "./urls";

export default async function setup() {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  await client.query("drop schema if exists app cascade");
  await client.query("drop schema if exists drizzle cascade");
  await client.query("drop schema public cascade");
  await client.query("create schema public");
  await client.end();
  await migrate(adminUrl, appUrl);
}
