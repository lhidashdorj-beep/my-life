import { addMonths } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { firstOfMonthISO, formatMonthLong, fromISODate } from '@/utils/date'

/** Value is the first day of a month (YYYY-MM-01). */
export function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const d = fromISODate(value)
  const isCurrent = value === firstOfMonthISO(new Date())
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon-sm" onClick={() => onChange(firstOfMonthISO(addMonths(d, -1)))} aria-label="Өмнөх сар">
        <ChevronLeft />
      </Button>
      <span className="min-w-36 text-center text-sm font-medium">{formatMonthLong(value)}</span>
      <Button variant="outline" size="icon-sm" onClick={() => onChange(firstOfMonthISO(addMonths(d, 1)))} aria-label="Дараах сар">
        <ChevronRight />
      </Button>
      {!isCurrent && (
        <Button variant="ghost" size="sm" onClick={() => onChange(firstOfMonthISO(new Date()))}>
          Энэ сар
        </Button>
      )}
    </div>
  )
}
