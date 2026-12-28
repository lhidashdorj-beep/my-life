import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { z } from 'zod'
import { NotebookPen, Pencil, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { SimpleSelect } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton, Spinner } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormField } from '@/components/FormField'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { notesApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { optionalText, requiredText } from '@/lib/validation'
import { formatDateTime } from '@/utils/date'
import { cn } from '@/lib/utils'
import type { Note } from '@/types/database'

const noteSchema = z.object({
  title: requiredText(200, 'Гарчиг'),
  category: optionalText(50),
  content: z.string().max(100000, 'Хэт урт байна.'),
  is_pinned: z.boolean(),
})

/** Markdown rendered safely: react-markdown never renders raw HTML. Links open in a new tab. */
function MarkdownView({ content }: { content: string }) {
  return (
    <div className="markdown-body text-sm">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a> }}
      >
        {content || '_Агуулга хоосон_'}
      </Markdown>
    </div>
  )
}

function NoteEditor({ note, categories, onClose }: { note: Note | null; categories: string[]; onClose: () => void }) {
  const { values, set, errors, submit } = useZodForm(noteSchema, {
    title: note?.title ?? '',
    category: note?.category ?? '',
    content: note?.content ?? '',
    is_pinned: note?.is_pinned ?? false,
  })
  const m = useAppMutation((d: z.output<typeof noteSchema>) => (note ? notesApi.update(note.id, d) : notesApi.create(d)), {
    invalidate: [qk.notes],
    success: 'Тэмдэглэл хадгалагдлаа.',
    onSuccess: onClose,
  })
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{note ? 'Тэмдэглэл засах' : 'Шинэ тэмдэглэл'}</DialogTitle>
          <DialogDescription>Markdown дэмжинэ: **тод**, _налуу_, # гарчиг, - жагсаалт, - [ ] шалгах хайрцаг, хүснэгт.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <FormField label="Гарчиг" error={errors.title} required>
              <Input value={values.title} maxLength={200} onChange={(e) => set('title', e.target.value)} autoFocus aria-invalid={!!errors.title} />
            </FormField>
            <FormField label="Ангилал" error={errors.category}>
              <Input value={values.category} maxLength={50} list="note-categories" onChange={(e) => set('category', e.target.value)} placeholder="Жишээ: Санаа" />
              <datalist id="note-categories">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
            </FormField>
          </div>
          <Tabs defaultValue="edit">
            <TabsList>
              <TabsTrigger value="edit">Бичих</TabsTrigger>
              <TabsTrigger value="preview">Харах</TabsTrigger>
            </TabsList>
            <TabsContent value="edit">
              <Textarea rows={14} className="font-mono text-[13px]" value={values.content} onChange={(e) => set('content', e.target.value)} aria-invalid={!!errors.content} />
              {errors.content && <p className="mt-1 text-xs text-destructive">{errors.content}</p>}
            </TabsContent>
            <TabsContent value="preview">
              <div className="min-h-64 rounded-lg border p-4"><MarkdownView content={values.content} /></div>
            </TabsContent>
          </Tabs>
          <DialogFooter className="sm:justify-between">
            <Button type="button" variant="ghost" onClick={() => set('is_pinned', !values.is_pinned)}>
              {values.is_pinned ? <PinOff /> : <Pin />} {values.is_pinned ? 'Тогтоосныг болиулах' : 'Дээр тогтоох'}
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" onClick={onClose}>Болих</Button>
              <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function NotesPage() {
  const query = useQuery({ queryKey: [...qk.notes, 'all'], queryFn: notesApi.list })
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [editing, setEditing] = useState<{ note: Note | null } | null>(null)
  const [viewing, setViewing] = useState<Note | null>(null)
  const [deleting, setDeleting] = useState<Note | null>(null)

  const pin = useAppMutation((n: Note) => notesApi.update(n.id, { is_pinned: !n.is_pinned }), { invalidate: [qk.notes] })
  const del = useAppMutation((n: Note) => notesApi.remove(n.id), {
    invalidate: [qk.notes],
    success: 'Тэмдэглэл устгагдлаа.',
    onSuccess: () => {
      setDeleting(null)
      setViewing(null)
    },
  })

  const notes = useMemo(() => query.data ?? [], [query.data])
  const categories = useMemo(() => Array.from(new Set(notes.map((n) => n.category).filter((c): c is string => !!c))).sort(), [notes])
  const q = search.trim().toLowerCase()
  const filtered = notes.filter((n) => (category === 'all' || n.category === category) && (!q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)))
  const current = viewing ? (notes.find((n) => n.id === viewing.id) ?? viewing) : null

  return (
    <>
      <PageHeader title="Тэмдэглэл" description="Санаа, төлөвлөгөө, бодол — Markdown-аар." actions={<Button onClick={() => setEditing({ note: null })}><Plus /> Тэмдэглэл нэмэх</Button>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Гарчиг, агуулгаар хайх…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Хайх" />
        </div>
        <SimpleSelect className="sm:w-52" value={category} onValueChange={setCategory} options={[{ value: 'all', label: 'Бүх ангилал' }, ...categories.map((c) => ({ value: c, label: c }))]} />
      </div>

      {query.isLoading ? (
        <ListSkeleton rows={4} />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={NotebookPen} title={notes.length ? 'Хайлтад тохирох тэмдэглэл алга' : 'Тэмдэглэл алга'} action={!notes.length && <Button onClick={() => setEditing({ note: null })}><Plus /> Тэмдэглэл нэмэх</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((n) => (
            <Card key={n.id} className={cn('cursor-pointer gap-2 px-5 py-4 transition hover:shadow-md', n.is_pinned && 'border-primary/30 bg-accent/30')} onClick={() => setViewing(n)}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="line-clamp-2 font-semibold">{n.title}</h3>
                {n.is_pinned && <Pin className="size-4 shrink-0 text-primary" aria-label="Тогтоосон" />}
              </div>
              <p className="line-clamp-4 text-sm whitespace-pre-line text-muted-foreground">{n.content.replace(/[#*_`>[\]-]/g, '').slice(0, 300) || 'Агуулга хоосон'}</p>
              <div className="mt-auto flex items-center justify-between pt-1 text-xs text-muted-foreground">
                <span>{formatDateTime(n.updated_at)}</span>
                {n.category && <Badge variant="secondary">{n.category}</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}

      {current && (
        <Dialog open onOpenChange={(o) => !o && setViewing(null)}>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>{current.title}</DialogTitle>
              <DialogDescription>{current.category ? `${current.category} · ` : ''}Шинэчилсэн: {formatDateTime(current.updated_at)}</DialogDescription>
            </DialogHeader>
            <div className="max-h-[60vh] overflow-y-auto"><MarkdownView content={current.content} /></div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => pin.mutate(current)}>{current.is_pinned ? <PinOff /> : <Pin />} {current.is_pinned ? 'Болиулах' : 'Тогтоох'}</Button>
              <Button variant="outline" onClick={() => setDeleting(current)}><Trash2 /> Устгах</Button>
              <Button onClick={() => { setEditing({ note: current }); setViewing(null) }}><Pencil /> Засах</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {editing && <NoteEditor note={editing.note} categories={categories} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.title}” тэмдэглэлийг устгах уу?`}
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
