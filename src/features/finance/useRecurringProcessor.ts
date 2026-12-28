import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { recurringApi } from '@/services/finance'
import { FINANCE_KEYS } from '@/lib/queryKeys'
import { todayISO } from '@/utils/date'

/**
 * Generates due recurring transactions once per app session (and again when the
 * tab regains focus on a new day). The database function is idempotent.
 */
export function useRecurringProcessor() {
  const qc = useQueryClient()
  const lastRun = useRef<string | null>(null)

  useEffect(() => {
    async function run() {
      const today = todayISO()
      if (lastRun.current === today) return
      lastRun.current = today
      try {
        const n = await recurringApi.process(today)
        if (n > 0) {
          toast.success(`${n} давтагдах гүйлгээ автоматаар бүртгэгдлээ.`)
          await Promise.all(FINANCE_KEYS.map((key) => qc.invalidateQueries({ queryKey: key })))
        }
      } catch {
        lastRun.current = null // retry on next focus
      }
    }
    void run()
    const onFocus = () => void run()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [qc])
}
