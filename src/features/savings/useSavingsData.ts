import { useQuery } from '@tanstack/react-query'
import { savingsApi } from '@/services/budgets'
import { qk } from '@/lib/queryKeys'

export function useSavingsData() {
  return useQuery({
    queryKey: [...qk.savings, 'all'],
    queryFn: async () => {
      const [goals, entries] = await Promise.all([savingsApi.list(), savingsApi.entries()])
      return { goals, entries }
    },
  })
}
