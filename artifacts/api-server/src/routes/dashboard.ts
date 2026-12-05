import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import { tradesTable } from "@workspace/db/schema";
import { requireAuth } from "./auth";
import { calcPnl } from "../lib/pnl";
import { getAccountBalances } from "../lib/accounts";
import type { Request } from "express";

type AuthedRequest = Request & { userId: string };

const router = Router();

router.get("/dashboard/summary", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;

  const [trades, accounts] = await Promise.all([
    db
      .select()
      .from(tradesTable)
      .where(eq(tradesTable.userId, userId))
      .orderBy(desc(tradesTable.entryDate)),
    getAccountBalances(userId),
  ]);

  // The balance card is the sum of every account's balance.
  const sum = (pick: (a: (typeof accounts)[number]) => number) =>
    accounts.reduce((acc, a) => acc + pick(a), 0);
  const totalDeposits = sum((a) => a.totalDeposits);
  const totalWithdrawals = sum((a) => a.totalWithdrawals);
  const accountBalance = sum((a) => a.balance);

  const closed = trades.filter((t) => t.exitPrice != null);
  const pnls = closed
    .map((t) => calcPnl(t.direction, t.entryPrice, t.exitPrice, t.quantity, t.fees))
    .filter((p): p is number => p !== null);

  const wins = pnls.filter((p) => p > 0);
  const losses = pnls.filter((p) => p <= 0);

  const totalPnl = pnls.reduce((a, b) => a + b, 0);
  const winRate = pnls.length > 0 ? wins.length / pnls.length : 0;
  const avgWin = wins.length > 0 ? wins.reduce((a, b) => a + b, 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? losses.reduce((a, b) => a + b, 0) / losses.length : 0;

  const recentTrades = trades.slice(0, 5).map((t) => ({
    ...t,
    pnl: calcPnl(t.direction, t.entryPrice, t.exitPrice, t.quantity, t.fees),
    riskReward: null,
  }));

  res.json({
    totalPnl,
    winRate,
    totalTrades: trades.length,
    openTrades: trades.filter((t) => !t.exitPrice).length,
    closedTrades: closed.length,
    avgWin,
    avgLoss,
    recentTrades,
    totalDeposits,
    totalWithdrawals,
    accountBalance,
    accountCount: accounts.length,
  });
});

export default router;
