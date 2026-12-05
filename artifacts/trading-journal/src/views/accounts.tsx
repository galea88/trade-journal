"use client";
import { useEffect, useState } from "react";
import {
  useDeleteAccount,
  useDeleteDeposit,
  useDeleteWithdrawal,
  useListAccountTransactions,
  getListAccountTransactionsQueryKey,
  type Account,
  type AccountTransaction,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Landmark,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { AccountForm } from "@/components/accounts/AccountForm";
import { useAccounts } from "@/components/accounts/AccountSelect";
import {
  TransactionForm,
  type TransactionKind,
} from "@/components/accounts/TransactionForm";
import { apiErrorMessage, formatMoney, formatSignedMoney } from "@/lib/format";
import { invalidateMoneyQueries } from "@/lib/invalidateMoneyQueries";

type DialogState =
  | { mode: "create" }
  | { mode: "edit"; account: Account }
  | { mode: TransactionKind; account: Account }
  | null;

export default function Accounts() {
  const { data: accounts, isLoading } = useAccounts();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Keep a valid selection as accounts are added or removed.
  useEffect(() => {
    if (!accounts?.length) return setSelectedId(null);
    if (!accounts.some((a) => a.id === selectedId)) setSelectedId(accounts[0].id);
  }, [accounts, selectedId]);

  const selected = accounts?.find((a) => a.id === selectedId) ?? null;
  const totalBalance = accounts?.reduce((sum, a) => sum + a.balance, 0) ?? 0;
  const closeDialog = () => setDialog(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Accounts</h1>
          <p className="text-muted-foreground mt-1">
            {isLoading ? (
              "Loading…"
            ) : (
              <>
                Total balance{" "}
                <span
                  className={`font-semibold ${totalBalance < 0 ? "text-destructive" : "text-foreground"}`}
                >
                  {formatSignedMoney(totalBalance)}
                </span>{" "}
                across {accounts?.length ?? 0} account
                {accounts?.length === 1 ? "" : "s"}
              </>
            )}
          </p>
        </div>
        <Button onClick={() => setDialog({ mode: "create" })}>
          <Plus className="h-4 w-4 mr-2" /> Add Account
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : !accounts?.length ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Landmark className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-muted-foreground">
              No accounts yet. Add a bank or broker account to start tracking
              deposits, withdrawals and trades.
            </p>
            <Button onClick={() => setDialog({ mode: "create" })}>
              <Plus className="h-4 w-4 mr-2" /> Add Account
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {accounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              selected={account.id === selectedId}
              onSelect={() => setSelectedId(account.id)}
              onAction={(mode) => setDialog({ mode, account })}
            />
          ))}
        </div>
      )}

      {selected && <TransactionsTable account={selected} />}

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-lg">
          {dialog && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {dialog.mode === "create" && "Add Account"}
                  {dialog.mode === "edit" && `Edit ${dialog.account.name}`}
                  {dialog.mode === "deposit" && `Deposit to ${dialog.account.name}`}
                  {dialog.mode === "withdrawal" &&
                    `Withdraw from ${dialog.account.name}`}
                </DialogTitle>
              </DialogHeader>
              {dialog.mode === "create" && <AccountForm onSuccess={closeDialog} />}
              {dialog.mode === "edit" && (
                <AccountForm initialData={dialog.account} onSuccess={closeDialog} />
              )}
              {(dialog.mode === "deposit" || dialog.mode === "withdrawal") && (
                <TransactionForm
                  accountId={dialog.account.id}
                  kind={dialog.mode}
                  onSuccess={closeDialog}
                />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AccountCard({
  account,
  selected,
  onSelect,
  onAction,
}: {
  account: Account;
  selected: boolean;
  onSelect: () => void;
  onAction: (mode: "edit" | TransactionKind) => void;
}) {
  const deleteAccount = useDeleteAccount();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const Icon = account.type === "bank" ? Landmark : Briefcase;
  const hasTrades = account.tradeCount > 0;

  const handleDelete = () => {
    if (
      !confirm(
        `Delete "${account.name}"? Its deposits and withdrawals will be deleted too.`,
      )
    )
      return;
    deleteAccount.mutate(
      { id: account.id },
      {
        onSuccess: () => {
          invalidateMoneyQueries(queryClient);
          toast({ title: "Account deleted" });
        },
        onError: (err) =>
          toast({
            title: "Could not delete account",
            description: apiErrorMessage(err),
            variant: "destructive",
          }),
      },
    );
  };

  // Buttons inside the card must not also change the selection.
  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect()}
      className={`cursor-pointer transition-colors hover:border-primary/50 ${selected ? "border-primary ring-1 ring-primary" : ""}`}
    >
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div className="min-w-0">
          <CardTitle className="text-base truncate">{account.name}</CardTitle>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant="secondary" className="capitalize">
              {account.type}
            </Badge>
            {account.brokerName && (
              <span className="text-xs text-muted-foreground truncate">
                {account.brokerName}
              </span>
            )}
          </div>
        </div>
        <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className={`text-3xl font-bold tabular-nums ${account.balance < 0 ? "text-destructive" : ""}`}
        >
          {formatSignedMoney(account.balance)}
        </div>
        <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
          <span>In {formatMoney(account.totalDeposits)}</span>
          <span>Out {formatMoney(account.totalWithdrawals)}</span>
          <span className={account.realizedPnl >= 0 ? "text-primary" : "text-destructive"}>
            P&amp;L {formatSignedMoney(account.realizedPnl, { plus: true })}
          </span>
          <span>
            {account.tradeCount} trade{account.tradeCount === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={act(() => onAction("deposit"))}>
            <ArrowDownLeft className="h-3.5 w-3.5 mr-1" /> Deposit
          </Button>
          <Button size="sm" variant="outline" onClick={act(() => onAction("withdrawal"))}>
            <ArrowUpRight className="h-3.5 w-3.5 mr-1" /> Withdraw
          </Button>
          <div className="ml-auto flex gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={`Edit ${account.name}`}
              onClick={act(() => onAction("edit"))}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <span
              title={
                hasTrades
                  ? `Has ${account.tradeCount} trade${account.tradeCount === 1 ? "" : "s"}; move or delete them first`
                  : undefined
              }
            >
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-destructive hover:text-destructive"
                aria-label={`Delete ${account.name}`}
                disabled={hasTrades || deleteAccount.isPending}
                onClick={act(handleDelete)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TransactionsTable({ account }: { account: Account }) {
  const { data: transactions, isLoading } = useListAccountTransactions(account.id, {
    query: { queryKey: getListAccountTransactionsQueryKey(account.id) },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{account.name}: deposits &amp; withdrawals</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-muted/50 border-y border-border">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading transactions...
                  </td>
                </tr>
              ) : !transactions?.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No deposits or withdrawals yet.
                  </td>
                </tr>
              ) : (
                transactions.map((t) => (
                  <TransactionRow key={`${t.kind}-${t.id}`} transaction={t} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function TransactionRow({ transaction: t }: { transaction: AccountTransaction }) {
  const deleteDeposit = useDeleteDeposit();
  const deleteWithdrawal = useDeleteWithdrawal();
  const mutation = t.kind === "deposit" ? deleteDeposit : deleteWithdrawal;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isDeposit = t.kind === "deposit";

  const handleDelete = () => {
    if (!confirm(`Delete this ${t.kind} of ${formatMoney(t.amount)}?`)) return;
    mutation.mutate(
      { id: t.id },
      {
        onSuccess: () => {
          invalidateMoneyQueries(queryClient);
          toast({ title: `${isDeposit ? "Deposit" : "Withdrawal"} deleted` });
        },
        onError: (err) =>
          toast({
            title: "Could not delete",
            description: apiErrorMessage(err),
            variant: "destructive",
          }),
      },
    );
  };

  return (
    <tr className="border-b border-border hover:bg-muted/30 transition-colors">
      <td className="px-4 py-3 whitespace-nowrap">
        {format(new Date(t.date), "MMM d, yyyy HH:mm")}
      </td>
      <td className="px-4 py-3">
        <span
          className={`px-2 py-0.5 rounded-sm text-xs font-bold uppercase ${isDeposit ? "bg-primary/20 text-primary" : "bg-destructive/20 text-destructive"}`}
        >
          {t.kind}
        </span>
      </td>
      <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">
        {t.note || "-"}
      </td>
      <td
        className={`px-4 py-3 text-right font-bold tabular-nums ${isDeposit ? "text-primary" : "text-destructive"}`}
      >
        {isDeposit ? "+" : "-"}
        {formatMoney(t.amount)}
      </td>
      <td className="px-4 py-3 text-right">
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-xs text-destructive hover:text-destructive"
          disabled={mutation.isPending}
          onClick={handleDelete}
        >
          Del
        </Button>
      </td>
    </tr>
  );
}
