import type { QueryClient } from '@tanstack/react-query'
import {
  getGetDashboardSummaryQueryKey,
  getListAccountsQueryKey,
  getListTradesQueryKey,
} from '@workspace/api-client-react'

/**
 * Refetch everything derived from trades, deposits or withdrawals:
 * account balances (and each account's transaction list), the dashboard
 * summary and the trade list. Call after any of those change.
 */
export function invalidateMoneyQueries(queryClient: QueryClient) {
  const accountsKey = getListAccountsQueryKey()[0]
  return Promise.all([
    // Matches /api/accounts and /api/accounts/:id/transactions.
    queryClient.invalidateQueries({
      predicate: (q) =>
        typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith(accountsKey),
    }),
    queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getListTradesQueryKey() }),
  ])
}
