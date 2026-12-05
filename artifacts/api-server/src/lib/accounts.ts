import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  accountsTable,
  brokerConnectionsTable,
  brokersTable,
  depositsTable,
  tradesTable,
  withdrawalsTable,
  ACCOUNT_TYPES,
  type AccountType,
} from "@workspace/db/schema";
import { calcPnl } from "./pnl";

export interface AccountWithBalance {
  id: number;
  name: string;
  type: AccountType;
  brokerId: number | null;
  brokerName: string | null;
  totalDeposits: number;
  totalWithdrawals: number;
  realizedPnl: number;
  balance: number;
  tradeCount: number;
  createdAt: Date;
}

/**
 * Every account of the user with its balance:
 * deposits − withdrawals + realized P&L of its closed trades.
 * This is the single source of truth for the Accounts page and the dashboard.
 */
export async function getAccountBalances(
  userId: string,
): Promise<AccountWithBalance[]> {
  const [accounts, deposits, withdrawals, trades] = await Promise.all([
    db
      .select({
        id: accountsTable.id,
        name: accountsTable.name,
        type: accountsTable.type,
        brokerId: accountsTable.brokerId,
        brokerName: brokersTable.brokerName,
        createdAt: accountsTable.createdAt,
      })
      .from(accountsTable)
      .leftJoin(brokersTable, eq(accountsTable.brokerId, brokersTable.brokerId))
      .where(eq(accountsTable.userId, userId))
      .orderBy(asc(accountsTable.createdAt), asc(accountsTable.id)),
    db
      .select({
        accountId: depositsTable.depositAccountId,
        total: sql<string>`coalesce(sum(${depositsTable.depositAmount}), 0)`,
      })
      .from(depositsTable)
      .where(eq(depositsTable.depositUserId, userId))
      .groupBy(depositsTable.depositAccountId),
    db
      .select({
        accountId: withdrawalsTable.withdrawalAccountId,
        total: sql<string>`coalesce(sum(${withdrawalsTable.withdrawalAmount}), 0)`,
      })
      .from(withdrawalsTable)
      .where(eq(withdrawalsTable.withdrawalUserId, userId))
      .groupBy(withdrawalsTable.withdrawalAccountId),
    db
      .select({
        accountId: tradesTable.accountId,
        direction: tradesTable.direction,
        entryPrice: tradesTable.entryPrice,
        exitPrice: tradesTable.exitPrice,
        quantity: tradesTable.quantity,
        fees: tradesTable.fees,
      })
      .from(tradesTable)
      .where(eq(tradesTable.userId, userId)),
  ]);

  const depositsBy = new Map(deposits.map((d) => [d.accountId, parseFloat(d.total)]));
  const withdrawalsBy = new Map(
    withdrawals.map((w) => [w.accountId, parseFloat(w.total)]),
  );
  const pnlBy = new Map<number, number>();
  const countBy = new Map<number, number>();
  for (const t of trades) {
    if (t.accountId == null) continue;
    countBy.set(t.accountId, (countBy.get(t.accountId) ?? 0) + 1);
    const pnl = calcPnl(t.direction, t.entryPrice, t.exitPrice, t.quantity, t.fees);
    if (pnl != null) pnlBy.set(t.accountId, (pnlBy.get(t.accountId) ?? 0) + pnl);
  }

  return accounts.map((a) => {
    const totalDeposits = depositsBy.get(a.id) ?? 0;
    const totalWithdrawals = withdrawalsBy.get(a.id) ?? 0;
    const realizedPnl = pnlBy.get(a.id) ?? 0;
    return {
      ...a,
      totalDeposits,
      totalWithdrawals,
      realizedPnl,
      balance: totalDeposits - totalWithdrawals + realizedPnl,
      tradeCount: countBy.get(a.id) ?? 0,
    };
  });
}

/** The account if it exists and belongs to the user, otherwise undefined. */
export async function findOwnedAccount(userId: string, accountId: unknown) {
  const id = typeof accountId === "number" ? accountId : parseInt(String(accountId), 10);
  if (!Number.isInteger(id)) return undefined;
  const [account] = await db
    .select()
    .from(accountsTable)
    .where(and(eq(accountsTable.id, id), eq(accountsTable.userId, userId)));
  return account;
}

export function isAccountType(value: unknown): value is AccountType {
  return typeof value === "string" && (ACCOUNT_TYPES as readonly string[]).includes(value);
}

/**
 * The account that broker-synced trades go to: the connection's own account,
 * else the user's first broker account, else a newly created "IBKR" account.
 * The choice is saved on the connection so later syncs use the same account.
 */
export async function resolveSyncAccountId(
  userId: string,
  connectionId: number,
  connectionAccountId: number | null,
): Promise<number> {
  if (connectionAccountId != null) {
    const owned = await findOwnedAccount(userId, connectionAccountId);
    if (owned) return owned.id;
  }

  let [account] = await db
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(and(eq(accountsTable.userId, userId), eq(accountsTable.type, "broker")))
    .orderBy(asc(accountsTable.createdAt), asc(accountsTable.id))
    .limit(1);

  if (!account) {
    await db
      .insert(accountsTable)
      .values({ userId, name: "IBKR", type: "broker" })
      .onConflictDoNothing({ target: [accountsTable.userId, accountsTable.name] });
    [account] = await db
      .select({ id: accountsTable.id })
      .from(accountsTable)
      .where(and(eq(accountsTable.userId, userId), eq(accountsTable.name, "IBKR")));
  }

  await db
    .update(brokerConnectionsTable)
    .set({ accountId: account.id, updatedAt: new Date() })
    .where(eq(brokerConnectionsTable.id, connectionId));
  return account.id;
}
