import { useMemo, useState, type ReactNode } from 'react'
import type { Transaction, TransactionType } from '@/types/database'
import { QuickAddContext } from './quickAddContext'
import { TransactionFormDialog } from './TransactionFormDialog'

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; type: TransactionType; tx: Transaction | null; key: number }>({
    open: false,
    type: 'expense',
    tx: null,
    key: 0,
  })

  const api = useMemo(
    () => ({
      open: (type: TransactionType) => setState((s) => ({ open: true, type, tx: null, key: s.key + 1 })),
      edit: (tx: Transaction) => setState((s) => ({ open: true, type: tx.type, tx, key: s.key + 1 })),
    }),
    [],
  )

  return (
    <QuickAddContext.Provider value={api}>
      {children}
      <TransactionFormDialog
        key={state.key}
        open={state.open}
        onOpenChange={(open) => setState((s) => ({ ...s, open }))}
        initialType={state.type}
        transaction={state.tx}
      />
    </QuickAddContext.Provider>
  )
}
