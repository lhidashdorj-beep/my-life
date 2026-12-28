import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { accountsApi, categoriesApi } from '@/services/finance'
import { qk } from '@/lib/queryKeys'
import { ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import type { Account, Category, CategoryType } from '@/types/database'
import type { SimpleOption } from '@/components/ui/select'

export function useAccounts() {
  return useQuery({ queryKey: qk.accounts, queryFn: accountsApi.list })
}

export function useCategories() {
  return useQuery({ queryKey: qk.categories, queryFn: categoriesApi.list })
}

/** Lookup maps + select options built from accounts & categories. */
export function useLookups() {
  const accounts = useAccounts()
  const categories = useCategories()

  return useMemo(() => {
    const accountList = accounts.data ?? []
    const categoryList = categories.data ?? []
    const accountById = new Map<string, Account>(accountList.map((a) => [a.id, a]))
    const categoryById = new Map<string, Category>(categoryList.map((c) => [c.id, c]))

    /** Active accounts as options (plus `includeId` even if archived, so edit forms keep their value). */
    const accountOptions = (includeId?: string | null): SimpleOption[] =>
      accountList
        .filter((a) => !a.is_archived || a.id === includeId)
        .map((a) => ({ value: a.id, label: `${a.name}${a.currency !== 'MNT' ? ` (${a.currency})` : ''}`, group: ACCOUNT_TYPE_LABELS[a.type] }))

    const categoryOptions = (type: CategoryType, includeId?: string | null): SimpleOption[] =>
      categoryList.filter((c) => c.type === type && (!c.is_archived || c.id === includeId)).map((c) => ({ value: c.id, label: c.name }))

    return {
      loading: accounts.isLoading || categories.isLoading,
      error: accounts.error ?? categories.error,
      accounts: accountList,
      categories: categoryList,
      accountById,
      categoryById,
      accountOptions,
      categoryOptions,
    }
  }, [accounts.data, categories.data, accounts.isLoading, categories.isLoading, accounts.error, categories.error])
}
