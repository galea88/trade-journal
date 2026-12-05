'use client'
import { useState } from 'react'
import { useCreateDeposit, useCreateWithdrawal } from '@workspace/api-client-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { apiErrorMessage, formatMoney } from '@/lib/format'
import { invalidateMoneyQueries } from '@/lib/invalidateMoneyQueries'

export type TransactionKind = 'deposit' | 'withdrawal'

interface TransactionFormProps {
  accountId: number
  kind: TransactionKind
  onSuccess: () => void
}

/** Current local time in the format a datetime-local input expects. */
function nowLocal(): string {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

export function TransactionForm({ accountId, kind, onSuccess }: TransactionFormProps) {
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(nowLocal)
  const [note, setNote] = useState('')

  const createDeposit = useCreateDeposit()
  const createWithdrawal = useCreateWithdrawal()
  const mutation = kind === 'deposit' ? createDeposit : createWithdrawal
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const label = kind === 'deposit' ? 'Deposit' : 'Withdrawal'

  const handleBlur = () => {
    const parsed = parseFloat(amount)
    if (!isNaN(parsed)) setAmount(parsed.toFixed(2))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = parseFloat(amount)
    if (isNaN(parsed) || parsed <= 0) {
      toast({ title: 'Enter an amount greater than 0', variant: 'destructive' })
      return
    }
    mutation.mutate(
      {
        data: {
          accountId,
          amount: parsed.toFixed(2),
          date: new Date(date).toISOString(),
          note: note.trim() || null,
        },
      },
      {
        onSuccess: (result) => {
          invalidateMoneyQueries(queryClient)
          toast({ title: `${label} added`, description: formatMoney(result.amount) })
          onSuccess()
        },
        onError: (err) =>
          toast({
            title: `${label} failed`,
            description: apiErrorMessage(err),
            variant: 'destructive',
          }),
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="text-xs font-medium">
            Amount <span className="text-destructive">*</span>
          </label>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            required
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={handleBlur}
            placeholder="0.00"
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-medium">
            Date <span className="text-destructive">*</span>
          </label>
          <Input
            type="datetime-local"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <label className="text-xs font-medium">Note</label>
        <Textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional"
        />
      </div>
      <div className="flex justify-end pt-4 gap-2">
        <Button type="button" variant="ghost" onClick={onSuccess}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          Add {label}
        </Button>
      </div>
    </form>
  )
}
