import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SimpleSelect } from '@/components/ui/select'
import { FormField } from '@/components/FormField'
import { AmountInput } from '@/components/AmountInput'
import { ColorPicker } from '@/components/ColorPicker'
import { Spinner } from '@/components/LoadingState'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { accountsApi } from '@/services/finance'
import { FINANCE_KEYS } from '@/lib/queryKeys'
import { ACCOUNT_TYPE_LABELS, CURRENCIES, toOptions } from '@/lib/labels'
import { formatNumber, parseAmount } from '@/utils/format'
import type { Account, AccountType } from '@/types/database'
import { accountSchema, type AccountFormValues } from '@/features/finance/schemas'

function initial(a: Account | null): AccountFormValues {
  const ib = a ? Number(a.initial_balance) : 0
  return {
    name: a?.name ?? '',
    type: a?.type ?? 'bank',
    currency: a?.currency ?? 'MNT',
    // liabilities are entered as a positive "amount owed"
    initial_balance: a ? formatNumber(a.type === 'liability' ? -ib : ib) : '',
    description: a?.description ?? '',
    color: a?.color ?? '#2563eb',
  }
}

export function AccountFormDialog({ open, onOpenChange, account }: { open: boolean; onOpenChange: (o: boolean) => void; account: Account | null }) {
  const { values, set, errors, setErrors, submit } = useZodForm(accountSchema, initial(account))
  const isLiability = values.type === 'liability'

  const m = useAppMutation(
    async (d: { name: string; type: AccountType; currency: string; initial_balance: number; description: string | null; color: string }) =>
      account ? accountsApi.update(account.id, d) : accountsApi.create(d),
    { invalidate: FINANCE_KEYS, success: account ? 'Данс шинэчлэгдлээ.' : 'Данс үүслээ.', onSuccess: () => onOpenChange(false) },
  )

  const onSubmit = submit((d) => {
    const raw = d.initial_balance.trim() === '' ? 0 : parseAmount(d.initial_balance)
    if (!Number.isFinite(raw) || Math.abs(raw) > 9_999_999_999_999) {
      setErrors({ initial_balance: 'Дүнгээ зөв оруулна уу.' })
      return
    }
    if (isLiability && raw < 0) {
      setErrors({ initial_balance: 'Өрийн хэмжээг эерэг тоогоор оруулна уу.' })
      return
    }
    const amount = Math.round(raw * 100) / 100
    m.mutate({ ...d, initial_balance: isLiability ? -amount : amount })
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !m.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{account ? 'Данс засах' : 'Шинэ данс'}</DialogTitle>
          <DialogDescription>Одоогийн үлдэгдэл = эхний үлдэгдэл + бүх гүйлгээ. Автоматаар тооцогдоно.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <FormField label="Нэр" htmlFor="acc-name" error={errors.name} required>
            <Input id="acc-name" value={values.name} maxLength={100} onChange={(e) => set('name', e.target.value)} placeholder="Жишээ: Хаан банк, Бэлэн мөнгө" aria-invalid={!!errors.name} autoFocus />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Төрөл" required>
              <SimpleSelect value={values.type} onValueChange={(v) => set('type', v as AccountType)} options={toOptions(ACCOUNT_TYPE_LABELS)} />
            </FormField>
            <FormField label="Валют" error={errors.currency} hint={values.currency !== 'MNT' ? 'Нийт дүнгүүдэд зөвхөн ₮ данс тооцогдоно.' : undefined}>
              <SimpleSelect value={values.currency} onValueChange={(v) => set('currency', v)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
            </FormField>
          </div>
          <FormField
            label={isLiability ? 'Эхний өрийн хэмжээ' : 'Эхний үлдэгдэл'}
            error={errors.initial_balance}
            hint={isLiability ? 'Зээлийн үлдэгдлийг эерэг тоогоор оруулна. Төлөлтийг энэ данс руу шилжүүлгээр бүртгэнэ.' : 'Сөрөг дүн оруулж болно (жишээ нь овердрафт).'}
          >
            <AmountInput
              value={values.initial_balance}
              onChange={(v) => set('initial_balance', v)}
              allowNegative={!isLiability}
              invalid={!!errors.initial_balance}
              currency={values.currency === 'MNT' ? '₮' : values.currency}
            />
          </FormField>
          <FormField label="Тайлбар" error={errors.description}>
            <Textarea rows={2} maxLength={1000} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <FormField label="Өнгө">
            <ColorPicker value={values.color} onChange={(c) => set('color', c)} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={m.isPending}>Болих</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
