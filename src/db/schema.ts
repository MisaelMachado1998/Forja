import { sql } from "drizzle-orm";
import type { GelaboxSnapshot } from "@/lib/gelabox-snapshot";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

// ---------------------------------------------------------------------------
// Login (tabelas do Better Auth)
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt,
  updatedAt,
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt,
    updatedAt,
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt,
    updatedAt,
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---------------------------------------------------------------------------
// Grupo, empresas e acessos. Todas têm RLS (ver drizzle/0001_isolamento.sql).
// ---------------------------------------------------------------------------

export const memberRole = pgEnum("member_role", ["owner", "finance", "employee"]);
export const companyModule = pgEnum("company_module", ["tasks", "finance"]);

/** O cliente do app: um dono (ou sócios) com várias empresas. */
export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt,
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull(),
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    // Por enquanto cada pessoa participa de um grupo só.
    unique("group_members_one_group_per_user").on(t.userId),
  ],
);

export const companies = pgTable(
  "companies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    segment: text("segment").notNull().default(""),
    color: text("color").notNull(),
    modules: companyModule("modules").array().notNull().default(sql`'{}'`),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("companies_group_slug").on(t.groupId, t.slug),
    // Alvo das chaves compostas: impede ligar uma empresa a outro grupo.
    unique("companies_id_group").on(t.id, t.groupId),
  ],
);

/** Empresas liberadas para quem não é dono. O dono vê todas sem precisar daqui. */
export const companyAccess = pgTable(
  "company_access",
  {
    companyId: uuid("company_id").notNull(),
    groupId: uuid("group_id").notNull(),
    userId: text("user_id").notNull(),
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.userId] }),
    index("company_access_member_idx").on(t.groupId, t.userId),
    foreignKey({
      columns: [t.companyId, t.groupId],
      foreignColumns: [companies.id, companies.groupId],
      name: "company_access_company_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.groupId, t.userId],
      foreignColumns: [groupMembers.groupId, groupMembers.userId],
      name: "company_access_member_fk",
    }).onDelete("cascade"),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: memberRole("role").notNull(),
    companyIds: uuid("company_ids").array().notNull().default(sql`'{}'`),
    /** SHA-256 do token. O token em si só aparece uma vez, no link. */
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    uniqueIndex("invitations_one_pending")
      .on(t.groupId, t.email)
      .where(sql`${t.acceptedAt} is null`),
  ],
);

// ---------------------------------------------------------------------------
// Financeiro e tarefas. RLS em drizzle/0003_isolamento_modulos.sql e
// 0005_isolamento_checklist_comentarios.sql e 0008_isolamento_historico.sql.
// Valores em centavos. created_by e updated_by são preenchidos pelo banco.
// ---------------------------------------------------------------------------

export const entryKind = pgEnum("entry_kind", ["income", "expense"]);
export const taskStatus = pgEnum("task_status", ["todo", "doing", "review", "done"]);

const companyId = () =>
  uuid("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" });
const personId = (name: string) => text(name).references(() => user.id, { onDelete: "set null" });

/** Saldo que a empresa já tinha antes do primeiro lançamento. */
export const financeSettings = pgTable("finance_settings", {
  companyId: companyId().primaryKey(),
  openingBalanceCents: bigint("opening_balance_cents", { mode: "number" }).notNull().default(0),
});

/**
 * Empresa cujo financeiro vem da Gelabox em vez dos lançamentos. A linha é
 * criada por `npm run gelabox:ligar`; o app só guarda nela o que buscou.
 */
export const gelaboxFeeds = pgTable("gelabox_feeds", {
  companyId: companyId().primaryKey(),
  /** Vazio até a primeira busca dar certo. */
  snapshot: jsonb("snapshot").$type<GelaboxSnapshot>(),
  syncedAt: timestamp("synced_at", { withTimezone: true }),
  attemptedAt: timestamp("attempted_at", { withTimezone: true }),
  failed: boolean("failed").notNull().default(false),
});

export const financeEntries = pgTable(
  "finance_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: companyId(),
    kind: entryKind("kind").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull().default(""),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    dueDate: date("due_date").notNull(),
    /** Dia em que foi pago ou recebido. Vazio = em aberto. */
    paidOn: date("paid_on"),
    createdBy: personId("created_by"),
    updatedBy: personId("updated_by"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("finance_entries_company_due_idx").on(t.companyId, t.dueDate),
    check("finance_entries_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: companyId(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: taskStatus("status").notNull().default("todo"),
    assigneeId: personId("assignee_id"),
    dueDate: date("due_date"),
    createdBy: personId("created_by"),
    updatedBy: personId("updated_by"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("tasks_company_status_idx").on(t.companyId, t.status),
    // Alvo das chaves compostas: checklist e comentário são sempre da empresa do card.
    unique("tasks_id_company").on(t.id, t.companyId),
  ],
);

export const taskChecklistItems = pgTable(
  "task_checklist_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull(),
    taskId: uuid("task_id").notNull(),
    label: text("label").notNull(),
    done: boolean("done").notNull().default(false),
    createdAt,
  },
  (t) => [
    index("task_checklist_items_task_idx").on(t.taskId),
    foreignKey({
      columns: [t.taskId, t.companyId],
      foreignColumns: [tasks.id, tasks.companyId],
      name: "task_checklist_items_task_fk",
    }).onDelete("cascade"),
  ],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull(),
    taskId: uuid("task_id").notNull(),
    /** Preenchido pelo banco, como created_by. */
    authorId: personId("author_id"),
    body: text("body").notNull(),
    createdAt,
  },
  (t) => [
    index("task_comments_task_idx").on(t.taskId),
    foreignKey({
      columns: [t.taskId, t.companyId],
      foreignColumns: [tasks.id, tasks.companyId],
      name: "task_comments_task_fk",
    }).onDelete("cascade"),
  ],
);

/** Histórico do quadro. Só o banco grava, por um gatilho em tasks. */
export const taskMoves = pgTable(
  "task_moves",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull(),
    taskId: uuid("task_id").notNull(),
    movedBy: personId("moved_by"),
    fromStatus: taskStatus("from_status").notNull(),
    toStatus: taskStatus("to_status").notNull(),
    createdAt,
  },
  (t) => [
    index("task_moves_task_idx").on(t.taskId),
    foreignKey({
      columns: [t.taskId, t.companyId],
      foreignColumns: [tasks.id, tasks.companyId],
      name: "task_moves_task_fk",
    }).onDelete("cascade"),
  ],
);
