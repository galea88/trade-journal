import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import { depositsTable, withdrawalsTable } from "@workspace/db/schema";
import { requireAuth } from "./auth";
import { findOwnedAccount } from "../lib/accounts";
import type { Request, Response } from "express";

type AuthedRequest = Request & { userId: string };

const router = Router();

const AMOUNT_RE = /^\d+(\.\d{1,2})?$/;

/**
 * Validates `{ accountId, amount, date, note? }` and the account's ownership.
 * Sends the error response and returns null when invalid.
 */
async function parseTransactionBody(req: Request, res: Response) {
  const { userId } = req as AuthedRequest;
  const { accountId, amount, date, note } = req.body ?? {};

  const amountStr = String(amount ?? "").trim();
  if (!AMOUNT_RE.test(amountStr) || parseFloat(amountStr) <= 0) {
    res.status(400).json({ error: "Amount must be a positive number with at most 2 decimals" });
    return null;
  }
  const when = date ? new Date(date) : new Date();
  if (isNaN(when.getTime())) {
    res.status(400).json({ error: "Invalid date" });
    return null;
  }
  const account = await findOwnedAccount(userId, accountId);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return null;
  }
  const trimmedNote = typeof note === "string" && note.trim() ? note.trim() : null;
  return { userId, accountId: account.id, amount: amountStr, date: when, note: trimmedNote };
}

router.get("/deposits", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const rows = await db
    .select()
    .from(depositsTable)
    .where(eq(depositsTable.depositUserId, userId))
    .orderBy(desc(depositsTable.depositDate));

  res.json(rows);
});

router.get("/withdrawals", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const rows = await db
    .select()
    .from(withdrawalsTable)
    .where(eq(withdrawalsTable.withdrawalUserId, userId))
    .orderBy(desc(withdrawalsTable.withdrawalDate));

  res.json(rows);
});

router.post("/deposits", requireAuth, async (req, res) => {
  const body = await parseTransactionBody(req, res);
  if (!body) return;

  const [d] = await db
    .insert(depositsTable)
    .values({
      depositUserId: body.userId,
      depositAccountId: body.accountId,
      depositAmount: body.amount,
      depositDate: body.date,
      depositNote: body.note,
    })
    .returning();

  res.status(201).json({
    id: d.depositId,
    kind: "deposit",
    accountId: body.accountId,
    amount: parseFloat(d.depositAmount),
    date: d.depositDate,
    note: d.depositNote,
  });
});

router.post("/withdrawals", requireAuth, async (req, res) => {
  const body = await parseTransactionBody(req, res);
  if (!body) return;

  const [w] = await db
    .insert(withdrawalsTable)
    .values({
      withdrawalUserId: body.userId,
      withdrawalAccountId: body.accountId,
      withdrawalAmount: body.amount,
      withdrawalDate: body.date,
      withdrawalNote: body.note,
    })
    .returning();

  res.status(201).json({
    id: w.withdrawalId,
    kind: "withdrawal",
    accountId: body.accountId,
    amount: parseFloat(w.withdrawalAmount),
    date: w.withdrawalDate,
    note: w.withdrawalNote,
  });
});

router.delete("/deposits/:id", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const id = parseInt(String(req.params.id), 10);
  const deleted = await db
    .delete(depositsTable)
    .where(and(eq(depositsTable.depositId, id), eq(depositsTable.depositUserId, userId)))
    .returning({ id: depositsTable.depositId });

  if (deleted.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.status(204).send();
});

router.delete("/withdrawals/:id", requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest;
  const id = parseInt(String(req.params.id), 10);
  const deleted = await db
    .delete(withdrawalsTable)
    .where(
      and(eq(withdrawalsTable.withdrawalId, id), eq(withdrawalsTable.withdrawalUserId, userId)),
    )
    .returning({ id: withdrawalsTable.withdrawalId });

  if (deleted.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.status(204).send();
});

export default router;
