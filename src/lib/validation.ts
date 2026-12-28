import { z } from 'zod'
import { parseAmount } from '@/utils/format'

/** Shared zod building blocks with Mongolian messages. Inputs are raw strings from form fields. */

export const MAX_AMOUNT = 9_999_999_999_999

export const requiredText = (max: number, label = 'Энэ талбар') =>
  z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1, `${label} хоосон байж болохгүй.`).max(max, `${label} ${max} тэмдэгтээс ихгүй байна.`))

export const optionalText = (max: number) =>
  z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().max(max, `${max} тэмдэгтээс ихгүй байна.`))
    .transform((s) => (s === '' ? null : s))

export const positiveAmount = z
  .string()
  .transform((s, ctx) => {
    const n = parseAmount(s)
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: 'custom', message: 'Дүнгээ зөв оруулна уу.' })
      return z.NEVER
    }
    return Math.round(n * 100) / 100
  })
  .pipe(z.number().positive('Дүн 0-ээс их байх ёстой.').max(MAX_AMOUNT, 'Дүн хэт их байна.'))

export const signedAmount = z
  .string()
  .transform((s, ctx) => {
    const n = parseAmount(s === '' ? '0' : s)
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: 'custom', message: 'Дүнгээ зөв оруулна уу.' })
      return z.NEVER
    }
    return Math.round(n * 100) / 100
  })
  .pipe(z.number().min(-MAX_AMOUNT, 'Дүн хэт бага байна.').max(MAX_AMOUNT, 'Дүн хэт их байна.'))

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export const requiredDate = z
  .string()
  .refine((s) => ISO_DATE.test(s) && !Number.isNaN(Date.parse(s)), 'Огноо сонгоно уу.')

export const optionalDate = z
  .string()
  .refine((s) => s === '' || (ISO_DATE.test(s) && !Number.isNaN(Date.parse(s))), 'Огноо буруу байна.')
  .transform((s) => (s === '' ? null : s))

export const requiredId = (msg = 'Сонгоно уу.') => z.string().uuid(msg)

export const optionalId = z
  .string()
  .transform((s) => (s === '' || s === 'none' ? null : s))
  .pipe(z.string().uuid().nullable())

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Өнгө буруу байна.')

export const percent = z
  .union([z.string(), z.number()])
  .transform((v) => Number(v))
  .pipe(z.number().int('Бүхэл тоо оруулна уу.').min(0, '0-100 хооронд.').max(100, '0-100 хооронд.'))
