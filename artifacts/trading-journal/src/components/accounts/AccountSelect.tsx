'use client'
import { useListAccounts, getListAccountsQueryKey } from '@workspace/api-client-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** The user's accounts, shared by every account picker. */
export function useAccounts() {
  return useListAccounts({ query: { queryKey: getListAccountsQueryKey() } })
}

interface AccountSelectProps {
  value: string
  onValueChange: (value: string) => void
  /** Adds an "All accounts" option with value "all" (for filters). */
  includeAll?: boolean
  placeholder?: string
  className?: string
}

export function AccountSelect({
  value,
  onValueChange,
  includeAll,
  placeholder = 'Select account',
  className,
}: AccountSelectProps) {
  const { data: accounts } = useAccounts()
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {includeAll && <SelectItem value="all">All Accounts</SelectItem>}
        {accounts?.map((a) => (
          <SelectItem key={a.id} value={a.id.toString()}>
            {a.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
