import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  accountsTable,
  depositsTable,
  withdrawalsTable,
} from "@workspace/db/schema";
import { requireAuth } from "./auth";
import {
  findOwnedAccount,
  getAccountBalances,
  isAccountType,
} from "../lib/accounts";
import type { Request, Response } from "express";

type AuthedRequest = Request & { userId: string };

const router = Router();

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Validates an account body; sends a 400 and returns null when invalid. */
function parseAccountBody(req: Request, res: Response) {
  const { name, type, brokerId } = req.body ?? {};
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed) {
    res.status(400).json({ error: "Name is required" });
    return null;
  }
  if (!isAccountType(type)) {
    res.status(400).json({ error: "Type must be 'bank' or 'broker'" });
    return null;
  }
  const broker =
    type === "broker" && brokerId != null && brokerId !== ""
      ? Number(brokerId)
      : null;
  if (broker != null && !Number.isInteger(broker)) {
    res.status(400).json({ error: "Invalid brokerId" });
    return null;
  }
  return { name: trimmed, type, brokerId: broker };
}

router.get("/accounts", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  res.json(await getAccountBalances(userId));
});

router.post("/accounts", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const body = parseAccountBody(req, res);
  if (!body) return;

  try {
    const [account] = await db
      .insert(accountsTable)
      .values({ userId, ...body })
      .returning();
    res.status(201).json(account);
  } catch (err) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: `An account named "${body.name}" already exists` });
      return;
    }
    throw err;
  }
});

router.put("/accounts/:id", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const existing = await findOwnedAccount(userId, req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const body = parseAccountBody(req, res);
  if (!body) return;

  try {
    const [account] = await db
      .update(accountsTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(accountsTable.id, existing.id))
      .returning();
    res.json(account);
  } catch (err) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: `An account named "${body.name}" already exists` });
      return;
    }
    throw err;
  }
});

router.delete("/accounts/:id", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const existing = await findOwnedAccount(userId, req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const balances = await getAccountBalances(userId);
  const tradeCount = balances.find((a) => a.id === existing.id)?.tradeCount ?? 0;
  if (tradeCount > 0) {
    res.status(409).json({
      error: `This account has ${tradeCount} trade${tradeCount === 1 ? "" : "s"}. Move or delete them before deleting the account.`,
    });
    return;
  }

  // Deposits and withdrawals are removed by the ON DELETE CASCADE foreign keys.
  await db.delete(accountsTable).where(eq(accountsTable.id, existing.id));
  res.status(204).send();
});

router.get("/accounts/:id/transactions", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const account = await findOwnedAccount(userId, req.params.id);
  if (!account) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const [deposits, withdrawals] = await Promise.all([
    db
      .select()
      .from(depositsTable)
      .where(
        and(
          eq(depositsTable.depositAccountId, account.id),
          eq(depositsTable.depositUserId, userId),
        ),
      )
      .orderBy(desc(depositsTable.depositDate)),
    db
      .select()
      .from(withdrawalsTable)
      .where(
        and(
          eq(withdrawalsTable.withdrawalAccountId, account.id),
          eq(withdrawalsTable.withdrawalUserId, userId),
        ),
      )
      .orderBy(desc(withdrawalsTable.withdrawalDate)),
  ]);

  const rows = [
    ...deposits.map((d) => ({
      id: d.depositId,
      kind: "deposit" as const,
      accountId: account.id,
      amount: parseFloat(d.depositAmount),
      date: d.depositDate ?? d.depositCreatedAt,
      note: d.depositNote,
    })),
    ...withdrawals.map((w) => ({
      id: w.withdrawalId,
      kind: "withdrawal" as const,
      accountId: account.id,
      amount: parseFloat(w.withdrawalAmount),
      date: w.withdrawalDate ?? w.withdrawalCreatedAt,
      note: w.withdrawalNote,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  res.json(rows);
});

export default router;
