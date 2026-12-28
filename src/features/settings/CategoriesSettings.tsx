import { useState } from 'react'
import { z } from 'zod'
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormField } from '@/components/FormField'
import { ColorPicker } from '@/components/ColorPicker'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ListSkeleton, Spinner } from '@/components/LoadingState'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { useCategories } from '@/hooks/useReferenceData'
import { categoriesApi } from '@/services/finance'
import { FINANCE_KEYS, qk } from '@/lib/queryKeys'
import { categorySchema } from '@/features/finance/schemas'
import { cn } from '@/lib/utils'
import type { Category, CategoryType } from '@/types/database'

function CategoryDialog({ category, type, onClose }: { category: Category | null; type: CategoryType; onClose: () => void }) {
  const { values, set, errors, submit } = useZodForm(categorySchema, { name: category?.name ?? '', type: category?.type ?? type, color: category?.color ?? '#64748b' })
  const m = useAppMutation((d: z.output<typeof categorySchema>) => (category ? categoriesApi.update(category.id, { name: d.name, color: d.color }) : categoriesApi.create(d)), {
    invalidate: [qk.categories, qk.reports, qk.budgets],
    success: category ? 'Ангилал шинэчлэгдлээ.' : 'Ангилал нэмэгдлээ.',
    onSuccess: onClose,
  })
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{category ? 'Ангилал засах' : `Шинэ ${type === 'income' ? 'орлогын' : 'зарлагын'} ангилал`}</DialogTitle></DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <FormField label="Нэр" error={errors.name} required>
            <Input value={values.name} maxLength={60} onChange={(e) => set('name', e.target.value)} autoFocus aria-invalid={!!errors.name} />
          </FormField>
          <FormField label="Өнгө"><ColorPicker value={values.color} onChange={(c) => set('color', c)} /></FormField>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Болих</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CategoriesSettings() {
  const categories = useCategories()
  const [type, setType] = useState<CategoryType>('expense')
  const [dialog, setDialog] = useState<{ category: Category | null } | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const archive = useAppMutation((c: Category) => categoriesApi.update(c.id, { is_archived: !c.is_archived }), { invalidate: [qk.categories] })
  const del = useAppMutation((c: Category) => categoriesApi.remove(c.id), {
    invalidate: [...FINANCE_KEYS, qk.categories],
    success: 'Ангилал устгагдлаа.',
    onSuccess: () => setDeleting(null),
  })

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Ангилал</CardTitle>
          <CardDescription>Орлого, зарлагын ангиллаа өөрийн хэрэгцээнд тохируулна.</CardDescription>
        </div>
        <Button size="sm" onClick={() => setDialog({ category: null })}><Plus /> Нэмэх</Button>
      </CardHeader>
      <CardContent>
        <Tabs value={type} onValueChange={(v) => setType(v as CategoryType)}>
          <TabsList>
            <TabsTrigger value="expense">Зарлага</TabsTrigger>
            <TabsTrigger value="income">Орлого</TabsTrigger>
          </TabsList>
          {(['expense', 'income'] as const).map((t) => (
            <TabsContent key={t} value={t}>
              {categories.isLoading ? <ListSkeleton rows={4} /> : (
                <ul className="divide-y">
                  {(categories.data ?? []).filter((c) => c.type === t).map((c) => (
                    <li key={c.id} className={cn('flex items-center gap-3 py-2', c.is_archived && 'opacity-60')}>
                      <span className="size-3 rounded-full" style={{ backgroundColor: c.color }} />
                      <span className="flex-1 text-sm">{c.name}</span>
                      {c.is_archived && <Badge variant="secondary">Архив</Badge>}
                      <Button variant="ghost" size="icon-sm" onClick={() => setDialog({ category: c })} aria-label="Засах"><Pencil /></Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => archive.mutate(c)} aria-label={c.is_archived ? 'Сэргээх' : 'Архивлах'}>{c.is_archived ? <ArchiveRestore /> : <Archive />}</Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(c)} aria-label="Устгах"><Trash2 /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
      {dialog && <CategoryDialog category={dialog.category} type={type} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.name}” ангиллыг устгах уу?`}
        description="Энэ ангилалтай гүйлгээнүүд “Ангилалгүй” болж, холбогдох төсөв устна. Түүхийг хадгалах бол архивлана уу."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </Card>
  )
}
