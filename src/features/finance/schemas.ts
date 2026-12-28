import { z } from 'zod'
import { optionalDate, optionalId, optionalText, positiveAmount, requiredDate, requiredText } from '@/lib/validation'

export const transactionSchema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    amount: positiveAmount,
    account_id: z.string().uuid('Данс сонгоно уу.'),
    destination_account_id: optionalId,
    category_id: optionalId,
    transaction_date: requiredDate,
    description: optionalText(200),
    notes: optionalText(2000),
    recurring: z.boolean(),
    frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    interval_count: z
      .string()
      .transform((s) => Number(s))
      .pipe(z.number().int('Бүхэл тоо.').min(1, '1-ээс багагүй.').max(365, '365-аас ихгүй.')),
    end_date: optionalDate,
  })
  .superRefine((v, ctx) => {
    if (v.type === 'transfer') {
      if (!v.destination_account_id) ctx.addIssue({ code: 'custom', path: ['destination_account_id'], message: 'Хүлээн авах данс сонгоно уу.' })
      else if (v.destination_account_id === v.account_id)
        ctx.addIssue({ code: 'custom', path: ['destination_account_id'], message: 'Өөр данс сонгоно уу.' })
    }
    if (v.recurring && v.end_date && v.end_date < v.transaction_date)
      ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'Дуусах огноо эхлэх огнооноос хойш байна.' })
  })

export type TransactionFormValues = z.input<typeof transactionSchema>

export const accountSchema = z.object({
  name: requiredText(100, 'Нэр'),
  type: z.enum(['cash', 'bank', 'savings', 'other_asset', 'liability']),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Валют сонгоно уу.'),
  initial_balance: z.string(),
  description: optionalText(1000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
})

export type AccountFormValues = z.input<typeof accountSchema>

export const categorySchema = z.object({
  name: requiredText(60, 'Нэр'),
  type: z.enum(['income', 'expense']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
})
