import { supabase } from '@/lib/supabase'
import { fetchAll, unwrap, type TableName } from './db'

/** Restore order matters only on the server; this list is also the export order. */
export const BACKUP_TABLES = [
  'accounts',
  'categories',
  'recurring_transactions',
  'transactions',
  'savings_goals',
  'savings_entries',
  'budgets',
  'goals',
  'goal_subtasks',
  'tasks',
  'reminders',
  'habits',
  'habit_logs',
  'notes',
] as const satisfies readonly TableName[]

export type BackupTable = (typeof BACKUP_TABLES)[number]

export interface BackupFile {
  format: 'my-life-backup'
  version: 1
  exported_at: string
  profile: { full_name: string; default_currency: string } | null
  [table: string]: unknown
}

export async function exportAll(): Promise<BackupFile> {
  const profile = unwrap(await supabase.from('profiles').select('full_name, default_currency').maybeSingle()) as BackupFile['profile']
  const out: BackupFile = { format: 'my-life-backup', version: 1, exported_at: new Date().toISOString(), profile }
  for (const t of BACKUP_TABLES) {
    out[t] = await fetchAll((from, to) => supabase.from(t).select('*').order('created_at').order('id').range(from, to) as never)
  }
  return out
}

/** Light structural check before sending to the server (the server validates again inside one transaction). */
export function checkBackup(data: unknown): string | null {
  if (!data || typeof data !== 'object') return 'Файл JSON объект биш байна.'
  const d = data as Record<string, unknown>
  if (d.format !== 'my-life-backup') return 'Энэ файл MY LIFE-ийн нөөц биш байна.'
  if (d.version !== 1) return `Нөөцийн хувилбар (${String(d.version)}) дэмжигдэхгүй.`
  for (const t of BACKUP_TABLES) {
    if (d[t] !== undefined && !Array.isArray(d[t])) return `“${t}” хэсэг буруу хэлбэртэй.`
  }
  return null
}

export function backupCounts(data: Record<string, unknown>): Record<BackupTable, number> {
  return Object.fromEntries(BACKUP_TABLES.map((t) => [t, Array.isArray(data[t]) ? (data[t] as unknown[]).length : 0])) as Record<BackupTable, number>
}

export async function importBackup(data: BackupFile): Promise<Record<string, number>> {
  return unwrap(await supabase.rpc('import_backup', { p_data: data })) as Record<string, number>
}
