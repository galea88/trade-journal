'use client'
import { useState } from 'react'
import {
  useCreateAccount,
  useUpdateAccount,
  useGetBrokers,
  getGetBrokersQueryKey,
  type Account,
} from '@workspace/api-client-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { apiErrorMessage } from '@/lib/format'
import { invalidateMoneyQueries } from '@/lib/invalidateMoneyQueries'

interface AccountFormProps {
  initialData?: Account
  onSuccess: () => void
}

export function AccountForm({ initialData, onSuccess }: AccountFormProps) {
  const [name, setName] = useState(initialData?.name ?? '')
  const [type, setType] = useState<'bank' | 'broker'>(initialData?.type ?? 'broker')
  const [brokerId, setBrokerId] = useState(initialData?.brokerId?.toString() ?? 'none')

  const { data: brokers } = useGetBrokers({ query: { queryKey: getGetBrokersQueryKey() } })
  const createAccount = useCreateAccount()
  const updateAccount = useUpdateAccount()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const data = {
      name: name.trim(),
      type,
      brokerId: type === 'broker' && brokerId !== 'none' ? parseInt(brokerId, 10) : null,
    }
    const callbacks = {
      onSuccess: () => {
        invalidateMoneyQueries(queryClient)
        toast({ title: initialData ? 'Account updated' : 'Account created' })
        onSuccess()
      },
      onError: (err: unknown) =>
        toast({
          title: 'Could not save account',
          description: apiErrorMessage(err),
          variant: 'destructive',
        }),
    }

    if (initialData) {
      updateAccount.mutate({ id: initialData.id, data }, callbacks)
    } else {
      createAccount.mutate({ data }, callbacks)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-4">
      <div className="space-y-2">
        <label className="text-xs font-medium">
          Name <span className="text-destructive">*</span>
        </label>
        <Input
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. IBKR Margin, Revolut"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="text-xs font-medium">Type</label>
          <Select value={type} onValueChange={(v) => setType(v as 'bank' | 'broker')}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="broker">Broker</SelectItem>
              <SelectItem value="bank">Bank</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {type === 'broker' && (
          <div className="space-y-2">
            <label className="text-xs font-medium">Broker</label>
            <Select value={brokerId} onValueChange={setBrokerId}>
              <SelectTrigger>
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {brokers?.map((b) => (
                  <SelectItem key={b.brokerId} value={b.brokerId.toString()}>
                    {b.brokerName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div className="flex justify-end pt-4 gap-2">
        <Button type="button" variant="ghost" onClick={onSuccess}>
          Cancel
        </Button>
        <Button type="submit" disabled={createAccount.isPending || updateAccount.isPending}>
          {initialData ? 'Save Changes' : 'Create Account'}
        </Button>
      </div>
    </form>
  )
}
