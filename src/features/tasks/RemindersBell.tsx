import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Bell, BellRing, Check } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { remindersApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { formatDateTime } from '@/utils/date'
import type { Reminder } from '@/types/database'

/**
 * In-app reminders. While the app is open it checks every 30 s and shows a toast
 * (and a browser notification if the user allowed it). There is no push service:
 * reminders do not fire when the app is closed.
 */
export function RemindersBell() {
  const navigate = useNavigate()
  const [now, setNow] = useState(() => Date.now())
  const notified = useRef(new Set<string>())
  const query = useQuery({ queryKey: [...qk.reminders, 'active'], queryFn: remindersApi.active, refetchInterval: 5 * 60_000 })

  const dismiss = useAppMutation((r: Reminder) => remindersApi.update(r.id, { is_dismissed: true }), { invalidate: [qk.reminders] })

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  const due = (query.data ?? []).filter((r) => new Date(r.remind_at).getTime() <= now)

  useEffect(() => {
    for (const r of due) {
      if (notified.current.has(r.id)) continue
      notified.current.add(r.id)
      toast.info(`Сануулга: ${r.title}`, { description: r.note ?? undefined, duration: 10_000 })
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        new Notification('MY LIFE — сануулга', { body: r.title, tag: r.id })
      }
    }
  }, [due])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Сануулга${due.length ? ` (${due.length})` : ''}`}>
          {due.length ? <BellRing className="text-warning" /> : <Bell />}
          {due.length > 0 && (
            <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-expense text-[10px] font-semibold text-white">{due.length}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>Хугацаа болсон сануулга</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {due.length === 0 ? (
          <div className="px-2 py-4 text-center text-sm text-muted-foreground">Одоогоор сануулга алга</div>
        ) : (
          due.map((r) => (
            <div key={r.id} className="flex items-start gap-2 rounded-md px-2 py-2 hover:bg-muted">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{r.title}</div>
                <div className="text-xs text-muted-foreground">{formatDateTime(r.remind_at)}</div>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label="Хаах" onClick={() => dismiss.mutate(r)}>
                <Check />
              </Button>
            </div>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/planner?tab=reminders')}>Бүх сануулга</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
