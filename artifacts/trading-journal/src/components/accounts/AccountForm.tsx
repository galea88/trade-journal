'use client'
import { useRef, useState } from 'react'
import {
  useCreateAccount,
  useUpdateAccount,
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
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import { apiErrorMessage } from '@/lib/format'
import { invalidateMoneyQueries } from '@/lib/invalidateMoneyQueries'

const NAME_SUGGESTIONS: Record<'bank' | 'broker', string[]> = {
  bank: ['Nationwide', 'Barclays'],
  broker: ['eToro', 'IBKR'],
}

interface NameComboboxProps {
  id?: string
  value: string
  onChange: (value: string) => void
  suggestions: string[]
  placeholder?: string
}

function NameCombobox({ id, value, onChange, suggestions, placeholder }: NameComboboxProps) {
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)

  const query = value.trim().toLowerCase()
  const filtered = suggestions.filter(
    (s) => s.toLowerCase().includes(query) && s.toLowerCase() !== query,
  )
  const showList = open && filtered.length > 0

  const select = (s: string) => {
    onChange(s)
    setOpen(false)
    setHighlighted(-1)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) {
      if (e.key === 'ArrowDown') setOpen(true)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlighted((h) => (h + 1) % filtered.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlighted((h) => (h <= 0 ? filtered.length - 1 : h - 1))
    } else if (e.key === 'Enter' && highlighted >= 0) {
      e.preventDefault()
      select(filtered[highlighted])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation() // keep the dialog open
      setOpen(false)
    }
  }

  return (
    <Popover open={showList} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          ref={inputRef}
          id={id}
          required
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls={id ? `${id}-listbox` : undefined}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value)
            setOpen(true)
            setHighlighted(-1)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        // The input is only the anchor, so Radix counts clicks/focus on it as "outside"
        // and would close the list right before our onClick/onFocus reopens it (flicker).
        // Let the input's own handlers control open state instead.
        onInteractOutside={(e) => {
          if (inputRef.current?.contains(e.target as Node)) e.preventDefault()
        }}
      >
        <ul id={id ? `${id}-listbox` : undefined} role="listbox">
          {filtered.map((s, i) => (
            <li
              key={s}
              role="option"
              aria-selected={i === highlighted}
              // mousedown + preventDefault so the input doesn't blur before selection
              onMouseDown={(e) => {
                e.preventDefault()
                select(s)
              }}
              onMouseEnter={() => setHighlighted(i)}
              className={cn(
                'cursor-pointer rounded-sm px-2 py-1.5 text-sm',
                i === highlighted && 'bg-accent text-accent-foreground',
              )}
            >
              {s}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

interface AccountFormProps {
  initialData?: Account
  onSuccess: () => void
}

export function AccountForm({ initialData, onSuccess }: AccountFormProps) {
  const [name, setName] = useState(initialData?.name ?? '')
  const [type, setType] = useState<'bank' | 'broker'>(initialData?.type ?? 'broker')
  const createAccount = useCreateAccount()
  const updateAccount = useUpdateAccount()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const data = {
      name: name.trim(),
      type,
      // No broker picker in the form; keep any existing link when editing a broker account.
      brokerId: type === 'broker' ? (initialData?.brokerId ?? null) : null,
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
        <div className="space-y-2">
          <label className="text-xs font-medium" htmlFor="account-name">
            Name <span className="text-destructive">*</span>
          </label>
          <NameCombobox
            id="account-name"
            value={name}
            onChange={setName}
            suggestions={NAME_SUGGESTIONS[type]}
            placeholder={type === 'bank' ? 'e.g. Nationwide, Barclays' : 'e.g. eToro, IBKR'}
          />
        </div>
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
