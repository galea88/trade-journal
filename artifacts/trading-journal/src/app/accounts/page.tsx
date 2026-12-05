'use client'
import { ProtectedLayout } from '@/components/layout/ProtectedLayout'
import Accounts from '@/views/accounts'

export default function AccountsPage() {
  return (
    <ProtectedLayout>
      <Accounts />
    </ProtectedLayout>
  )
}
