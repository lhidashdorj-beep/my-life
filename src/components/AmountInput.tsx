import { Input } from '@/components/ui/input'
import { formatNumber, parseAmount } from '@/utils/format'

/** Money input: free typing, grouped on blur (500000 → 500,000). Value stays a raw string for zod. */
export function AmountInput({
  value,
  onChange,
  id,
  invalid,
  placeholder = '0',
  allowNegative = false,
  currency = '₮',
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  id?: string
  invalid?: boolean
  placeholder?: string
  allowNegative?: boolean
  currency?: string
  autoFocus?: boolean
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        aria-invalid={invalid || undefined}
        className="pr-8 tabular-nums"
        onChange={(e) => {
          const re = allowNegative ? /[^\d.,\s-]/g : /[^\d.,\s]/g
          onChange(e.target.value.replace(re, ''))
        }}
        onBlur={() => {
          const n = parseAmount(value)
          if (Number.isFinite(n)) onChange(formatNumber(n))
        }}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{currency}</span>
    </div>
  )
}
