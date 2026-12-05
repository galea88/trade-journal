import {
  pgTable,
  text,
  serial,
  timestamp,
  bigint,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { brokersTable } from "./brokers";

export const ACCOUNT_TYPES = ["bank", "broker"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const accountsTable = pgTable(
  "accounts",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    type: text("type").$type<AccountType>().notNull(),
    brokerId: bigint("broker_id", { mode: "number" }).references(
      () => brokersTable.brokerId,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("accounts_user_name_idx").on(t.userId, t.name)],
);

export type Account = typeof accountsTable.$inferSelect;
export type InsertAccount = typeof accountsTable.$inferInsert;
