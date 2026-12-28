import { useState } from 'react'
import { z } from 'zod'
import { Undo2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { SimpleSelect } from '@/components/ui/select'
import { FormField } from '@/components/FormField'
import { AmountInput } from '@/components/AmountInput'
import { ColorPicker } from '@/components/ColorPicker'
import { Spinner } from '@/components/LoadingState'
import { Money } from '@/components/Money'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { useLookups } from '@/hooks/useReferenceData'
import { savingsApi, type SavingsGoalInput } from '@/services/budgets'
import { acceptFor, checkFile, removeFile, uploadFile } from '@/services/storage'
import { FINANCE_KEYS } from '@/lib/queryKeys'
import { SAVINGS_ENTRY_LABELS } from '@/lib/labels'
import { optionalDate, optionalId, optionalText, positiveAmount, requiredDate, requiredText } from '@/lib/validation'
import { formatDate, formatDateTime, todayISO } from '@/utils/date'
import { formatMoney, formatNumber } from '@/utils/format'
import type { SavingsEntry, SavingsGoal } from '@/types/database'

// ------------------------------------------------------------------ goal form
const goalSchema = z
  .object({
    name: requiredText(100, 'Нэр'),
    target_amount: positiveAmount,
    start_date: requiredDate,
    target_date: optionalDate,
    description: optionalText(2000),
    color: z.string(),
    account_id: optionalId,
  })
  .refine((v) => !v.target_date || v.target_date >= v.start_date, { path: ['target_date'], message: 'Зорилтот огноо эхлэх огнооноос хойш байна.' })

export function SavingsGoalDialog({ goal, onClose }: { goal: SavingsGoal | null; onClose: () => void }) {
  const lookups = useLookups()
  const { values, set, errors, submit } = useZodForm(goalSchema, {
    name: goal?.name ?? '',
    target_amount: goal ? formatNumber(goal.target_amount) : '',
    start_date: goal?.start_date ?? todayISO(),
    target_date: goal?.target_date ?? '',
    description: goal?.description ?? '',
    color: goal?.color ?? '#16a34a',
    account_id: goal?.account_id ?? '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [removeImage, setRemoveImage] = useState(false)

  const m = useAppMutation(
    async (d: z.output<typeof goalSchema>) => {
      const uploaded = file ? await uploadFile('savings-images', file) : null
      const old = goal?.image_path ?? null
      const image_path = uploaded ?? (removeImage ? null : old)
      const payload: SavingsGoalInput = { ...d, image_path }
      try {
        if (goal) await savingsApi.update(goal.id, payload)
        else await savingsApi.create(payload)
      } catch (e) {
        if (uploaded) await removeFile('savings-images', uploaded)
        throw e
      }
      if (old && old !== image_path) await removeFile('savings-images', old)
    },
    { invalidate: FINANCE_KEYS, success: goal ? 'Зорилго шинэчлэгдлээ.' : 'Хуримтлалын зорилго үүслээ.', onSuccess: onClose },
  )

  const savingsAccounts = lookups.accountOptions(goal?.account_id).filter((o) => lookups.accountById.get(o.value)?.type !== 'liability')

  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{goal ? 'Зорилго засах' : 'Шинэ хуримтлалын зорилго'}</DialogTitle>
          <DialogDescription>Жишээ: Байр авах, Машин авах, Компьютер авах, Аялал</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Нэр" error={errors.name} required>
              <Input value={values.name} maxLength={100} onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} autoFocus />
            </FormField>
            <FormField label="Зорилтот дүн" error={errors.target_amount} required>
              <AmountInput value={values.target_amount} onChange={(v) => set('target_amount', v)} invalid={!!errors.target_amount} />
            </FormField>
            <FormField label="Эхлэх огноо" error={errors.start_date} required>
              <Input type="date" value={values.start_date} onChange={(e) => set('start_date', e.target.value)} />
            </FormField>
            <FormField label="Зорилтот огноо" error={errors.target_date}>
              <Input type="date" value={values.target_date} min={values.start_date} onChange={(e) => set('target_date', e.target.value)} />
            </FormField>
          </div>
          <FormField
            label="Холбох хадгаламжийн данс"
            hint="Сонговол хуримтлал нэмэхэд эх данснаас энэ данс руу шилжүүлэг автоматаар бүртгэгдэнэ (орлого/зарлагад тооцогдохгүй)."
          >
            <SimpleSelect value={values.account_id || 'none'} onValueChange={(v) => set('account_id', v)} options={[{ value: 'none', label: 'Холбохгүй (зөвхөн тэмдэглэл)' }, ...savingsAccounts]} />
          </FormField>
          <FormField label="Тайлбар" error={errors.description}>
            <Textarea rows={2} maxLength={2000} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <FormField label="Зураг" error={fileError ?? undefined} hint="JPG, PNG, WEBP — 3MB хүртэл">
            {goal?.image_path && !removeImage && !file ? (
              <div className="flex items-center gap-2 text-sm">
                Зурагтай
                <Button type="button" variant="ghost" size="sm" onClick={() => setRemoveImage(true)}>Зураг устгах</Button>
              </div>
            ) : (
              <Input
                type="file"
                accept={acceptFor('savings-images')}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  const p = f ? checkFile('savings-images', f) : null
                  setFileError(p)
                  setFile(p ? null : f)
                  if (p) e.target.value = ''
                }}
              />
            )}
          </FormField>
          <FormField label="Өнгө">
            <ColorPicker value={values.color} onChange={(c) => set('color', c)} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Болих</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- entry form
const entrySchema = z.object({
  amount: positiveAmount,
  date: requiredDate,
  account_id: optionalId,
  note: optionalText(500),
})

export function SavingsEntryDialog({ goal, mode, onClose }: { goal: SavingsGoal; mode: 'contribution' | 'withdrawal'; onClose: () => void }) {
  const lookups = useLookups()
  const { values, set, errors, setErrors, submit } = useZodForm(entrySchema, { amount: '', date: todayISO(), account_id: '', note: '' })
  const linked = goal.account_id ? lookups.accountById.get(goal.account_id) : undefined
  const m = useAppMutation(
    (d: z.output<typeof entrySchema>) =>
      savingsApi.addEntry({ goalId: goal.id, amount: mode === 'contribution' ? d.amount : -d.amount, date: d.date, accountId: d.account_id, note: d.note }),
    { invalidate: FINANCE_KEYS, success: mode === 'contribution' ? 'Хуримтлал нэмэгдлээ.' : 'Хуримтлалаас гаргалаа.', onSuccess: onClose },
  )
  const accountOptions = lookups.accountOptions().filter((o) => o.value !== goal.account_id && lookups.accountById.get(o.value)?.currency === (linked?.currency ?? 'MNT'))

  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'contribution' ? 'Хуримтлал нэмэх' : 'Хуримтлалаас гаргах'}</DialogTitle>
          <DialogDescription>
            {goal.name} · Одоо: {formatMoney(goal.current_amount)} / {formatMoney(goal.target_amount)}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={submit((d) => {
            if (mode === 'withdrawal' && d.amount > goal.current_amount) {
              setErrors({ amount: `Хамгийн ихдээ ${formatMoney(goal.current_amount)} гаргах боломжтой.` })
              return
            }
            m.mutate(d)
          })}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Дүн" error={errors.amount} required>
              <AmountInput value={values.amount} onChange={(v) => set('amount', v)} invalid={!!errors.amount} autoFocus />
            </FormField>
            <FormField label="Огноо" error={errors.date} required>
              <Input type="date" value={values.date} onChange={(e) => set('date', e.target.value)} />
            </FormField>
          </div>
          {linked ? (
            <FormField
              label={mode === 'contribution' ? 'Аль данснаас' : 'Аль данс руу'}
              hint={`Сонговол “${linked.name}” данстай хооронд шилжүүлэг бүртгэгдэнэ. Сонгохгүй бол зөвхөн зорилгын дүн өөрчлөгдөнө.`}
            >
              <SimpleSelect value={values.account_id || 'none'} onValueChange={(v) => set('account_id', v)} options={[{ value: 'none', label: 'Шилжүүлэг бүртгэхгүй' }, ...accountOptions]} />
            </FormField>
          ) : (
            <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              Энэ зорилгод данс холбогдоогүй тул зөвхөн зорилгын дүн өөрчлөгдөнө, дансны үлдэгдэлд нөлөөлөхгүй.
            </p>
          )}
          <FormField label="Тэмдэглэл" error={errors.note}>
            <Input value={values.note} maxLength={500} onChange={(e) => set('note', e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Болих</Button>
            <Button type="submit" variant={mode === 'contribution' ? 'income' : 'default'} disabled={m.isPending}>
              {m.isPending && <Spinner />} Хадгалах
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------- history & reversal
export function SavingsHistoryDialog({ goal, entries, onClose }: { goal: SavingsGoal; entries: SavingsEntry[]; onClose: () => void }) {
  const lookups = useLookups()
  const [reversing, setReversing] = useState<SavingsEntry | null>(null)
  const [reason, setReason] = useState('')
  const reversedIds = new Set(entries.filter((e) => e.reverses_entry_id).map((e) => e.reverses_entry_id))
  const rev = useAppMutation((e: SavingsEntry) => savingsApi.reverseEntry(e.id, reason.trim() || null), {
    invalidate: FINANCE_KEYS,
    success: 'Буцаалт бүртгэгдлээ. Түүх хадгалагдсан.',
    onSuccess: () => {
      setReversing(null)
      setReason('')
    },
  })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Хуримтлалын түүх — {goal.name}</DialogTitle>
          <DialogDescription>Бүртгэлийг устгах боломжгүй; алдаатай бүртгэлийг буцаалтаар засна (аудит түүх хадгалагдана).</DialogDescription>
        </DialogHeader>
        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Бүртгэл алга.</p>
        ) : (
          <ul className="max-h-[55vh] divide-y overflow-y-auto">
            {entries.map((e) => {
              const isReversed = reversedIds.has(e.id)
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge variant={e.entry_type === 'contribution' ? 'success' : e.entry_type === 'withdrawal' ? 'warning' : 'secondary'}>
                        {SAVINGS_ENTRY_LABELS[e.entry_type]}
                      </Badge>
                      <span className="text-muted-foreground">{formatDate(e.entry_date)}</span>
                      {isReversed && <Badge variant="outline">Буцаагдсан</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {e.account_id ? `Данс: ${lookups.accountById.get(e.account_id)?.name ?? '—'} · ` : ''}
                      {e.note ?? ''} {e.transaction_id ? '· шилжүүлэгтэй' : ''} · {formatDateTime(e.created_at)}
                    </div>
                  </div>
                  <Money value={e.amount} colored signed className="text-sm font-medium" />
                  {e.entry_type !== 'reversal' && !isReversed && (
                    <Button variant="ghost" size="sm" onClick={() => setReversing(e)}>
                      <Undo2 /> Буцаах
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {reversing && (
          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="text-sm">
              <strong>{formatMoney(Math.abs(reversing.amount))}</strong> бүртгэлийг буцаах уу?
              {reversing.transaction_id && ' Холбоотой шилжүүлгийн эсрэг шилжүүлэг өнөөдрийн огноогоор бүртгэгдэнэ.'}
            </div>
            <Input placeholder="Шалтгаан (заавал биш)" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setReversing(null)}>Болих</Button>
              <Button variant="destructive" size="sm" disabled={rev.isPending} onClick={() => rev.mutate(reversing)}>
                {rev.isPending && <Spinner />} Буцаах
              </Button>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Хаах</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
