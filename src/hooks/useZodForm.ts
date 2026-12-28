import { useCallback, useState, type FormEvent } from 'react'
import type { z } from 'zod'

export type FieldErrors = Record<string, string | undefined>

/** Validate raw form values with a zod schema; returns parsed output or field errors (first message per field). */
export function validate<S extends z.ZodType>(
  schema: S,
  values: unknown,
): { ok: true; data: z.output<S> } | { ok: false; errors: FieldErrors } {
  const r = schema.safeParse(values)
  if (r.success) return { ok: true, data: r.data }
  const errors: FieldErrors = {}
  for (const issue of r.error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : '_form'
    if (!errors[key]) errors[key] = issue.message
  }
  return { ok: false, errors }
}

/**
 * Minimal controlled-form state backed by a zod schema.
 * Values are kept as raw input (strings / booleans); the schema converts them on submit.
 */
export function useZodForm<S extends z.ZodType, V extends Record<string, unknown>>(schema: S, initial: V) {
  const [values, setValues] = useState<V>(initial)
  const [errors, setErrors] = useState<FieldErrors>({})

  const set = useCallback(<K extends keyof V>(key: K, value: V[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => (prev[key as string] ? { ...prev, [key as string]: undefined } : prev))
  }, [])

  const reset = useCallback((next: V) => {
    setValues(next)
    setErrors({})
  }, [])

  const submit = useCallback(
    (onValid: (data: z.output<S>) => void | Promise<void>) => (e?: FormEvent) => {
      e?.preventDefault()
      const r = validate(schema, values)
      if (!r.ok) {
        setErrors(r.errors)
        return
      }
      setErrors({})
      return onValid(r.data)
    },
    [schema, values],
  )

  return { values, set, errors, setErrors, reset, submit }
}
