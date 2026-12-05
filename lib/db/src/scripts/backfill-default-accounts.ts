/**
 * One-off, idempotent backfill for the multi-account feature.
 *
 * For every user that owns trades, deposits, withdrawals or broker connections
 * but has rows without an account, ensure a "Default" broker account exists and
 * attach those rows to it. Also fills deposit/withdrawal dates from createdAt.
 *
 * Run with: npm run backfill-accounts --workspace=lib/db
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, pool } from "../index";
import {
  accountsTable,
  tradesTable,
  depositsTable,
  withdrawalsTable,
  brokerConnectionsTable,
} from "../schema";

const DEFAULT_NAME = "Default";

async function main() {
  const userRows = await db.execute<{ user_id: string }>(sql`
    SELECT user_id FROM trades WHERE account_id IS NULL
    UNION SELECT deposit_user_id FROM deposits WHERE deposit_account_id IS NULL
    UNION SELECT withdrawal_user_id FROM withdrawals WHERE withdrawal_account_id IS NULL
    UNION SELECT user_id FROM broker_connections WHERE account_id IS NULL
  `);
  const userIds = userRows.rows.map((r) => r.user_id);
  console.log(`Users needing backfill: ${userIds.length}`);

  for (const userId of userIds) {
    await db.transaction(async (tx) => {
      await tx
        .insert(accountsTable)
        .values({ userId, name: DEFAULT_NAME, type: "broker" })
        .onConflictDoNothing({
          target: [accountsTable.userId, accountsTable.name],
        });
      const [account] = await tx
        .select({ id: accountsTable.id })
        .from(accountsTable)
        .where(
          and(
            eq(accountsTable.userId, userId),
            eq(accountsTable.name, DEFAULT_NAME),
          ),
        );

      const trades = await tx
        .update(tradesTable)
        .set({ accountId: account.id })
        .where(and(eq(tradesTable.userId, userId), isNull(tradesTable.accountId)))
        .returning({ id: tradesTable.id });
      const deposits = await tx
        .update(depositsTable)
        .set({ depositAccountId: account.id })
        .where(
          and(
            eq(depositsTable.depositUserId, userId),
            isNull(depositsTable.depositAccountId),
          ),
        )
        .returning({ id: depositsTable.depositId });
      const withdrawals = await tx
        .update(withdrawalsTable)
        .set({ withdrawalAccountId: account.id })
        .where(
          and(
            eq(withdrawalsTable.withdrawalUserId, userId),
            isNull(withdrawalsTable.withdrawalAccountId),
          ),
        )
        .returning({ id: withdrawalsTable.withdrawalId });
      await tx
        .update(brokerConnectionsTable)
        .set({ accountId: account.id })
        .where(
          and(
            eq(brokerConnectionsTable.userId, userId),
            isNull(brokerConnectionsTable.accountId),
          ),
        );

      console.log(
        `  ${userId}: account #${account.id} <- ${trades.length} trades, ${deposits.length} deposits, ${withdrawals.length} withdrawals`,
      );
    });
  }

  const d = await db
    .update(depositsTable)
    .set({ depositDate: depositsTable.depositCreatedAt })
    .where(isNull(depositsTable.depositDate))
    .returning({ id: depositsTable.depositId });
  const w = await db
    .update(withdrawalsTable)
    .set({ withdrawalDate: withdrawalsTable.withdrawalCreatedAt })
    .where(isNull(withdrawalsTable.withdrawalDate))
    .returning({ id: withdrawalsTable.withdrawalId });
  console.log(`Dates filled: ${d.length} deposits, ${w.length} withdrawals`);
}

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });
