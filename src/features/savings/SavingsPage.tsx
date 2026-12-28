import { useState } from 'react'
import { useSavingsData } from './useSavingsData'
import { Archive, ArchiveRestore, History, Minus, MoreHorizontal, Pencil, PiggyBank, Plus, Target, Trash2, TrendingUp, Wallet } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/StatCard'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { useLookups } from '@/hooks/useReferenceData'
import { savingsApi } from '@/services/budgets'
import { removeFile } from '@/services/storage'
import { FINANCE_KEYS, qk } from '@/lib/queryKeys'
import { SAVINGS_STATUS_LABELS } from '@/lib/labels'
import { formatDate, todayISO } from '@/utils/date'
import { formatMoney, formatPercent } from '@/utils/format'
import { projectSavings } from '@/utils/finance'
import { cn } from '@/lib/utils'
import type { SavingsGoal } from '@/types/database'
import { GoalImage } from './GoalImage'
import { SavingsEntryDialog, SavingsGoalDialog, SavingsHistoryDialog } from './SavingsDialogs'

export function SavingsPage() {
  const lookups = useLookups()
  const query = useSavingsData()
  const [goalDialog, setGoalDialog] = useState<{ goal: SavingsGoal | null } | null>(null)
  const [entryDialog, setEntryDialog] = useState<{ goal: SavingsGoal; mode: 'contribution' | 'withdrawal' } | null>(null)
  const [history, setHistory] = useState<SavingsGoal | null>(null)
  const [deleting, setDeleting] = useState<SavingsGoal | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const archive = useAppMutation((g: SavingsGoal) => savingsApi.update(g.id, { status: g.status === 'archived' ? 'active' : 'archived' }), {
    invalidate: [qk.savings],
    success: (g) => (g.status === 'archived' ? 'Архивлагдлаа.' : 'Сэргээгдлээ.'),
  })
  const del = useAppMutation(
    async (g: SavingsGoal) => {
      await savingsApi.remove(g.id)
      await removeFile('savings-images', g.image_path)
    },
    { invalidate: FINANCE_KEYS, success: 'Зорилго устгагдлаа.', onSuccess: () => setDeleting(null) },
  )

  const today = todayISO()
  const goals = query.data?.goals ?? []
  const entries = query.data?.entries ?? []
  const visible = goals.filter((g) => (showArchived ? g.status === 'archived' : g.status !== 'archived'))
  const activeGoals = goals.filter((g) => g.status !== 'archived')
  const totalSaved = activeGoals.reduce((s, g) => s + Number(g.current_amount), 0)
  const totalTarget = activeGoals.reduce((s, g) => s + Number(g.target_amount), 0)
  const archivedCount = goals.length - activeGoals.length

  return (
    <>
      <PageHeader
        title="Хуримтлал"
        description="Байр, машин, аялал — зорилгодоо хүрэх замаа хянаарай."
        actions={<Button onClick={() => setGoalDialog({ goal: null })}><Plus /> Зорилго нэмэх</Button>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Нийт хуримтлагдсан" value={formatMoney(totalSaved)} icon={PiggyBank} tone="income" loading={query.isLoading} />
        <StatCard label="Нийт зорилт" value={formatMoney(totalTarget)} icon={Target} loading={query.isLoading} />
        <StatCard
          label="Ерөнхий явц"
          value={formatPercent(totalTarget ? (totalSaved / totalTarget) * 100 : 0)}
          icon={TrendingUp}
          tone="neutral"
          loading={query.isLoading}
          hint={`${activeGoals.filter((g) => g.status === 'completed').length} / ${activeGoals.length} зорилго биелсэн`}
        />
      </div>

      {archivedCount > 0 && (
        <div className="mb-4">
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Идэвхтэй зорилгууд' : `Архивласан (${archivedCount})`}
          </Button>
        </div>
      )}

      {query.isLoading ? (
        <ListSkeleton rows={3} />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={showArchived ? 'Архивласан зорилго алга' : 'Хуримтлалын зорилго алга'}
          description="Жишээ: Байр авах — 80,000,000₮, Аялал — 3,000,000₮"
          action={!showArchived && <Button onClick={() => setGoalDialog({ goal: null })}><Plus /> Зорилго нэмэх</Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((g) => {
            const goalEntries = entries.filter((e) => e.goal_id === g.id)
            const p = projectSavings(g, goalEntries, today)
            const account = g.account_id ? lookups.accountById.get(g.account_id) : undefined
            return (
              <Card key={g.id} className="gap-0 overflow-hidden py-0">
                <GoalImage path={g.image_path} color={g.color} className="h-28 w-full" />
                <div className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-semibold">{g.name}</h3>
                        {g.status !== 'active' && <Badge variant={g.status === 'completed' ? 'success' : 'secondary'}>{SAVINGS_STATUS_LABELS[g.status]}</Badge>}
                      </div>
                      {account && (
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Wallet className="size-3" /> {account.name}
                        </div>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд"><MoreHorizontal /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setHistory(g)}><History /> Түүх / буцаалт</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setGoalDialog({ goal: g })}><Pencil /> Засах</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => archive.mutate(g)}>
                          {g.status === 'archived' ? <ArchiveRestore /> : <Archive />} {g.status === 'archived' ? 'Сэргээх' : 'Архивлах'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(g)}><Trash2 /> Устгах</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xl font-semibold tabular-nums">{formatMoney(g.current_amount)}</span>
                      <span className="text-sm text-muted-foreground tabular-nums">/ {formatMoney(g.target_amount)}</span>
                    </div>
                    <Progress value={p.progress} className="mt-2 h-2.5" indicatorClassName="bg-[var(--bar)]" style={{ ['--bar' as string]: g.color }} />
                    <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                      <span>{formatPercent(p.progress)}</span>
                      <span>Үлдсэн: {formatMoney(p.remaining)}</span>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Зорилтот огноо</dt>
                      <dd className="font-medium">{formatDate(g.target_date)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Тооцоолсон дуусах</dt>
                      <dd className={cn('font-medium', p.onTrack === false && 'text-warning')}>{p.remaining === 0 ? 'Биелсэн' : p.estimatedDate ? formatDate(p.estimatedDate) : 'Тодорхойгүй'}</dd>
                    </div>
                    {p.monthlyNeeded !== null && (
                      <div className="col-span-2">
                        <dt className="text-muted-foreground">Хугацаандаа хүрэхэд сард</dt>
                        <dd className="font-medium">{formatMoney(p.monthlyNeeded)}</dd>
                      </div>
                    )}
                  </dl>

                  {g.status !== 'archived' && (
                    <div className="flex gap-2">
                      <Button variant="income" size="sm" className="flex-1" onClick={() => setEntryDialog({ goal: g, mode: 'contribution' })}>
                        <Plus /> Нэмэх
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1" disabled={Number(g.current_amount) <= 0} onClick={() => setEntryDialog({ goal: g, mode: 'withdrawal' })}>
                        <Minus /> Гаргах
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {goalDialog && <SavingsGoalDialog goal={goalDialog.goal} onClose={() => setGoalDialog(null)} />}
      {entryDialog && <SavingsEntryDialog goal={entryDialog.goal} mode={entryDialog.mode} onClose={() => setEntryDialog(null)} />}
      {history && <SavingsHistoryDialog goal={history} entries={entries.filter((e) => e.goal_id === history.id)} onClose={() => setHistory(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.name}” зорилгыг устгах уу?`}
        description="Зорилго болон түүний хуримтлалын түүх устна. Дансны шилжүүлгүүд хэвээр үлдэнэ. Түүхийг хадгалах бол архивлана уу."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
