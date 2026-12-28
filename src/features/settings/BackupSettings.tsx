import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { DatabaseBackup, Download, RefreshCcw, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/LoadingState'
import { useLookups } from '@/hooks/useReferenceData'
import { BACKUP_TABLES, backupCounts, checkBackup, exportAll, importBackup, type BackupFile } from '@/services/backup'
import { reportsApi } from '@/services/finance'
import { errorMessage } from '@/lib/errors'
import { todayISO } from '@/utils/date'
import { downloadText, toCSV } from '@/utils/csv'
import { transactionsCsv } from '@/features/finance/exportTransactions'
import type { Transaction } from '@/types/database'

const CONFIRM_WORD = 'СЭРГЭЭХ'

export function BackupSettings() {
  const qc = useQueryClient()
  const lookups = useLookups()
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, setPending] = useState<{ data: BackupFile; counts: Record<string, number>; name: string } | null>(null)
  const [confirm, setConfirm] = useState('')

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const exportJson = () =>
    run('json', async () => {
      const data = await exportAll()
      downloadText(`my-life-backup-${todayISO()}.json`, JSON.stringify(data, null, 2), 'application/json')
      toast.success('JSON нөөц татагдлаа. Аюулгүй газар хадгална уу.')
    })

  const exportCsvAll = () =>
    run('csv', async () => {
      const data = await exportAll()
      downloadText(`my-life-guilgee-${todayISO()}-excel.csv`, transactionsCsv(data.transactions as Transaction[], lookups.accountById, lookups.categoryById, true))
      for (const t of BACKUP_TABLES) {
        if (t === 'transactions') continue
        const rows = data[t] as Record<string, unknown>[]
        if (!rows.length) continue
        const cols = Object.keys(rows[0]).filter((k) => k !== 'user_id')
        downloadText(`my-life-${t}-${todayISO()}.csv`, toCSV(rows, cols.map((k) => ({ header: k, value: (r) => {
          const v = r[k]
          return v === null || v === undefined ? '' : typeof v === 'number' ? v : String(v)
        } })), true))
      }
      toast.success('CSV файлууд татагдлаа.')
    })

  async function onFile(file: File | undefined) {
    if (!file) return
    if (file.size > 50 * 1024 * 1024) return toast.error('Файл хэт том байна (50MB хүртэл).')
    try {
      const data = JSON.parse(await file.text()) as unknown
      const problem = checkBackup(data)
      if (problem) return toast.error(problem)
      setPending({ data: data as BackupFile, counts: backupCounts(data as Record<string, unknown>), name: file.name })
      setConfirm('')
    } catch {
      toast.error('Файлыг уншиж чадсангүй. Зөв JSON файл эсэхийг шалгана уу.')
    }
  }

  const restore = () =>
    run('restore', async () => {
      if (!pending) return
      const counts = await importBackup(pending.data)
      await qc.invalidateQueries()
      setPending(null)
      toast.success(`Сэргээлт амжилттай: ${counts.transactions ?? 0} гүйлгээ, ${counts.accounts ?? 0} данс.`)
    })

  const recalc = () =>
    run('recalc', async () => {
      const n = await reportsApi.recalculate()
      await qc.invalidateQueries()
      toast.success(n === 0 ? 'Бүх үлдэгдэл зөв байна.' : `${n} үлдэгдэл засагдлаа.`)
    })

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2"><DatabaseBackup className="size-4" /> Нөөцлөлт ба сэргээлт</CardTitle>
          <CardDescription>
            Supabase-ийн үнэгүй багцад автомат нөөцлөлт байхгүй. Сар бүр (эсвэл их өөрчлөлтийн дараа) JSON нөөцөө татаж, өөр газар (USB, хувийн cloud) хадгална уу.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportJson} disabled={!!busy}>{busy === 'json' ? <Spinner /> : <Download />} JSON нөөц татах</Button>
          <Button variant="outline" onClick={exportCsvAll} disabled={!!busy}>{busy === 'csv' ? <Spinner /> : <Download />} CSV (Excel) татах</Button>
          <Button variant="outline" asChild disabled={!!busy}>
            <label className="cursor-pointer">
              <Upload /> JSON-оос сэргээх
              <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </Button>
          <Button variant="ghost" onClick={recalc} disabled={!!busy}>{busy === 'recalc' ? <Spinner /> : <RefreshCcw />} Үлдэгдлийг дахин тооцох</Button>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>JSON нөөц бүх өгөгдлийг (данс, гүйлгээ, төсөв, хуримтлал, зорилго, ажил, дадал, тэмдэглэл) агуулна. Сэргээхэд зөвхөн JSON ашиглана.</li>
          <li>Хавсралт файл, зургууд (Storage) нөөцөд орохгүй — хэрэгтэй бол Supabase Storage-оос тусад нь татна.</li>
          <li>Сэргээлт нь одоогийн бүх өгөгдлийг нөөцөөр <strong>бүрэн солино</strong>; нэг транзакцаар хийгдэх тул алдаа гарвал юу ч өөрчлөгдөхгүй.</li>
        </ul>
      </CardContent>

      {pending && (
        <Dialog open onOpenChange={(o) => !o && busy !== 'restore' && setPending(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Нөөцөөс сэргээх үү?</DialogTitle>
              <DialogDescription>
                “{pending.name}” ({pending.data.exported_at ? new Date(pending.data.exported_at).toLocaleString('mn-MN') : 'огноогүй'}). Одоогийн БҮХ өгөгдөл устаж, нөөцөөр солигдоно.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-muted/50 p-3 text-xs">
              {Object.entries(pending.counts).map(([t, n]) => (
                <div key={t} className="flex justify-between"><span className="text-muted-foreground">{t}</span><span className="tabular-nums">{n}</span></div>
              ))}
            </div>
            <label className="grid gap-1.5 text-sm">
              Баталгаажуулахын тулд <strong>{CONFIRM_WORD}</strong> гэж бичнэ үү
              <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPending(null)} disabled={busy === 'restore'}>Болих</Button>
              <Button variant="destructive" onClick={restore} disabled={confirm.trim() !== CONFIRM_WORD || busy === 'restore'}>
                {busy === 'restore' && <Spinner />} Сэргээх
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  )
}
