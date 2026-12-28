import { Check } from 'lucide-react'
import { COLOR_PALETTE } from '@/lib/labels'
import { cn } from '@/lib/utils'

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Өнгө">
      {COLOR_PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={cn('flex size-7 items-center justify-center rounded-full ring-offset-2 transition', value === c && 'ring-2 ring-slate-400')}
          style={{ backgroundColor: c }}
        >
          {value === c && <Check className="size-3.5 text-white" />}
        </button>
      ))}
    </div>
  )
}
