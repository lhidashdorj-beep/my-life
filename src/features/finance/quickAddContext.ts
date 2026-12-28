import { createContext, useContext } from 'react'
import type { Transaction, TransactionType } from '@/types/database'

export interface QuickAddApi {
  /** Open the transaction dialog for a new transaction of this type. */
  open: (type: TransactionType) => void
  /** Open the dialog to edit an existing transaction. */
  edit: (tx: Transaction) => void
}

export const QuickAddContext = createContext<QuickAddApi | null>(null)

export function useQuickAdd(): QuickAddApi {
  const ctx = useContext(QuickAddContext)
  if (!ctx) throw new Error('useQuickAdd must be used inside <QuickAddProvider>')
  return ctx
}
