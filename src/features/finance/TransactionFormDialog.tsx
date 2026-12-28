import { useState } from 'react'
import { Link } from 'react-router'
import { Paperclip, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { SimpleSelect } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FormField } from '@/components/FormField'
import { AmountInput } from '@/components/AmountInput'
import { Spinner } from '@/components/LoadingState'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { useLookups } from '@/hooks/useReferenceData'
import { recurringApi, transactionsApi, type TransactionInput } from '@/services/finance'
import { acceptFor, checkFile, removeFile, uploadFile } from '@/services/storage'
import { FINANCE_KEYS } from '@/lib/queryKeys'
import { FREQUENCY_LABELS, TRANSACTION_TYPE_LABELS, toOptions } from '@/lib/labels'
import { formatNumber } from '@/utils/format'
import { formatDate, fromISODate, todayISO } from '@/utils/date'
import type { Transaction, TransactionType } from '@/types/database'
import { transactionSchema, type TransactionFormValues } from './schemas'

function initialValues(type: TransactionType, tx: Transaction | null): TransactionFormValues {
  return {
    type: tx?.type ?? type,
    amount: tx ? formatNumber(tx.amount) : '',
    account_id: tx?.account_id ?? '',
    destination_account_id: tx?.destination_account_id ?? '',
    category_id: tx?.category_id ?? '',
    transaction_date: tx?.transaction_date ?? todayISO(),
    description: tx?.description ?? '',
    notes: tx?.notes ?? '',
    recurring: false,
    frequency: 'monthly',
    interval_count: '1',
    end_date: '',
  }
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  initialType,
  transaction,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialType: TransactionType
  transaction: Transaction | null
}) {
  const isEdit = !!transaction
  const lookups = useLookups()
  const { values, set, errors, submit } = useZodForm(transactionSchema, initialValues(initialType, transaction))
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [removeExisting, setRemoveExisting] = useState(false)

  const mutation = useAppMutation(
    async (input: { data: ReturnType<typeof transactionSchema.parse> }) => {
      const d = input.data
      const base = {
        type: d.type,
        amount: d.amount,
        account_id: d.account_id,
        destination_account_id: d.type === 'transfer' ? d.destination_account_id : null,
        category_id: d.type === 'transfer' ? null : d.category_id,
        description: d.description,
        notes: d.notes,
      }

      if (!isEdit && d.recurring) {
        await recurringApi.create({
          ...base,
          frequency: d.frequency,
          interval_count: d.interval_count,
          start_date: d.transaction_date,
          end_date: d.end_date,
          next_run_date: d.transaction_date,
          anchor_day: fromISODate(d.transaction_date).getDate(),
          is_active: true,
        })
        const created = await recurringApi.process(todayISO())
        return created > 0 ? 'Давтагдах гүйлгээ үүсч, анхны гүйлгээ бүртгэгдлээ.' : `Давтагдах гүйлгээ үүслээ. Анхны гүйлгээ ${formatDate(d.transaction_date)}-нд бүртгэгдэнэ.`
      }

      let uploaded: string | null = null
      if (file) uploaded = await uploadFile('attachments', file)
      const oldPath = transaction?.attachment_url ?? null
      const attachment_url = uploaded ?? (removeExisting ? null : oldPath)
      const payload: TransactionInput = { ...base, transaction_date: d.transaction_date, attachment_url }
      try {
        if (isEdit) await transactionsApi.update(transaction.id, payload)
        else await transactionsApi.create(payload)
      } catch (e) {
        if (uploaded) await removeFile('attachments', uploaded)
        throw e
      }
      if (oldPath && oldPath !== attachment_url) await removeFile('attachments', oldPath)
      return isEdit ? 'Гүйлгээ шинэчлэгдлээ.' : `${TRANSACTION_TYPE_LABELS[d.type]} бүртгэгдлээ.`
    },
    {
      invalidate: FINANCE_KEYS,
      success: (msg) => msg,
      onSuccess: () => onOpenChange(false),
    },
  )

  const type = values.type
  const account = lookups.accountById.get(values.account_id)
  const currencySymbol = account && account.currency !== 'MNT' ? account.currency : '₮'
  const noAccounts = !lookups.loading && lookups.accounts.filter((a) => !a.is_archived).length === 0

  const onSubmit = submit((data) => mutation.mutate({ data }))

  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Гүйлгээ засах' : 'Шинэ гүйлгээ'}</DialogTitle>
          <DialogDescription>
            {type === 'transfer'
              ? 'Данс хоорондын шилжүүлэг орлого, зарлагад тооцогдохгүй.'
              : 'Дансны үлдэгдэл автоматаар шинэчлэгдэнэ.'}
          </DialogDescription>
        </DialogHeader>

        {noAccounts ? (
          <div className="rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm">
            Гүйлгээ бүртгэхийн өмнө дор хаяж нэг данс үүсгэнэ үү.{' '}
            <Link to="/accounts" className="font-medium text-primary underline" onClick={() => onOpenChange(false)}>
              Данс үүсгэх
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <Tabs
              value={type}
              onValueChange={(v) => {
                set('type', v as TransactionType)
                set('category_id', '')
              }}
            >
              <TabsList className="w-full">
                <TabsTrigger value="expense" className="data-[state=active]:text-expense">Зарлага</TabsTrigger>
                <TabsTrigger value="income" className="data-[state=active]:text-income">Орлого</TabsTrigger>
                <TabsTrigger value="transfer">Шилжүүлэг</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Дүн" htmlFor="tx-amount" error={errors.amount} required>
                <AmountInput id="tx-amount" value={values.amount} onChange={(v) => set('amount', v)} invalid={!!errors.amount} currency={currencySymbol} autoFocus />
              </FormField>
              <FormField label="Огноо" htmlFor="tx-date" error={errors.transaction_date} required>
                <Input id="tx-date" type="date" value={values.transaction_date} onChange={(e) => set('transaction_date', e.target.value)} aria-invalid={!!errors.transaction_date} />
              </FormField>

              <FormField label={type === 'transfer' ? 'Илгээх данс' : 'Данс'} error={errors.account_id} required>
                <SimpleSelect
                  value={values.account_id}
                  onValueChange={(v) => set('account_id', v)}
                  options={lookups.accountOptions(transaction?.account_id)}
                  placeholder="Данс сонгох"
                  invalid={!!errors.account_id}
                />
              </FormField>

              {type === 'transfer' ? (
                <FormField label="Хүлээн авах данс" error={errors.destination_account_id} required>
                  <SimpleSelect
                    value={values.destination_account_id}
                    onValueChange={(v) => set('destination_account_id', v)}
                    options={lookups.accountOptions(transaction?.destination_account_id).filter((o) => o.value !== values.account_id)}
                    placeholder="Данс сонгох"
                    invalid={!!errors.destination_account_id}
                  />
                </FormField>
              ) : (
                <FormField label="Ангилал" error={errors.category_id} hint={<Link to="/settings" className="underline" onClick={() => onOpenChange(false)}>Ангилал нэмэх</Link>}>
                  <SimpleSelect
                    value={values.category_id}
                    onValueChange={(v) => set('category_id', v)}
                    options={[{ value: 'none', label: 'Ангилалгүй' }, ...lookups.categoryOptions(type, transaction?.category_id)]}
                    placeholder="Ангилал сонгох"
                  />
                </FormField>
              )}
            </div>

            <FormField label="Тайлбар" htmlFor="tx-desc" error={errors.description}>
              <Input id="tx-desc" value={values.description} maxLength={200} onChange={(e) => set('description', e.target.value)} placeholder="Жишээ: Сарын цалин, Номин супермаркет" />
            </FormField>
            <FormField label="Тэмдэглэл" htmlFor="tx-notes" error={errors.notes}>
              <Textarea id="tx-notes" rows={2} value={values.notes} maxLength={2000} onChange={(e) => set('notes', e.target.value)} />
            </FormField>

            {!values.recurring && (
              <FormField label="Хавсралт (баримт)" error={fileError ?? undefined} hint="JPG, PNG, WEBP эсвэл PDF, 5MB хүртэл">
                {transaction?.attachment_url && !removeExisting && !file ? (
                  <div className="flex items-center gap-2 text-sm">
                    <Paperclip className="size-4 text-muted-foreground" /> Хавсралттай
                    <Button type="button" variant="ghost" size="sm" onClick={() => setRemoveExisting(true)}>
                      <X /> Устгах
                    </Button>
                  </div>
                ) : (
                  <Input
                    type="file"
                    accept={acceptFor('attachments')}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null
                      const problem = f ? checkFile('attachments', f) : null
                      setFileError(problem)
                      setFile(problem ? null : f)
                      if (problem) e.target.value = ''
                    }}
                  />
                )}
              </FormField>
            )}

            {!isEdit && (
              <div className="rounded-lg border bg-muted/30 p-3">
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Давтагдах гүйлгээ
                  <Switch checked={values.recurring} onCheckedChange={(c) => set('recurring', c)} />
                </label>
                {values.recurring && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <FormField label="Давтамж">
                      <SimpleSelect value={values.frequency} onValueChange={(v) => set('frequency', v as TransactionFormValues['frequency'])} options={toOptions(FREQUENCY_LABELS)} />
                    </FormField>
                    <FormField label="Тутамд" htmlFor="tx-interval" error={errors.interval_count}>
                      <Input id="tx-interval" type="number" min={1} max={365} value={values.interval_count} onChange={(e) => set('interval_count', e.target.value)} />
                    </FormField>
                    <FormField label="Дуусах огноо" htmlFor="tx-end" error={errors.end_date}>
                      <Input id="tx-end" type="date" value={values.end_date} onChange={(e) => set('end_date', e.target.value)} />
                    </FormField>
                    <p className="text-xs text-muted-foreground sm:col-span-3">
                      Эхлэх огноо нь дээрх огноо. Хугацаа нь болсон гүйлгээг апп нээгдэх үед автоматаар бүртгэнэ.
                    </p>
                  </div>
                )}
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
                Болих
              </Button>
              <Button type="submit" disabled={mutation.isPending} variant={type === 'income' ? 'income' : type === 'expense' ? 'expense' : 'default'}>
                {mutation.isPending && <Spinner />} Хадгалах
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
