import type { Account, Category, Transaction } from '@/types/database'
import { TRANSACTION_TYPE_LABELS } from '@/lib/labels'
import { toCSV, type CsvColumn } from '@/utils/csv'

export function transactionsCsv(
  rows: Transaction[],
  accountById: Map<string, Account>,
  categoryById: Map<string, Category>,
  excel: boolean,
): string {
  const cols: CsvColumn<Transaction>[] = [
    { header: 'Огноо', value: (t) => t.transaction_date },
    { header: 'Төрөл', value: (t) => TRANSACTION_TYPE_LABELS[t.type] },
    { header: 'Дүн', value: (t) => t.amount },
    { header: 'Валют', value: (t) => accountById.get(t.account_id)?.currency ?? 'MNT' },
    { header: 'Ангилал', value: (t) => (t.category_id ? categoryById.get(t.category_id)?.name : '') },
    { header: 'Данс', value: (t) => accountById.get(t.account_id)?.name },
    { header: 'Хүлээн авах данс', value: (t) => (t.destination_account_id ? accountById.get(t.destination_account_id)?.name : '') },
    { header: 'Тайлбар', value: (t) => t.description },
    { header: 'Тэмдэглэл', value: (t) => t.notes },
    { header: 'Хавсралттай', value: (t) => (t.attachment_url ? 'Тийм' : '') },
    { header: 'Давтагдах', value: (t) => (t.recurring_id ? 'Тийм' : '') },
    { header: 'ID', value: (t) => t.id },
  ]
  return toCSV(rows, cols, excel)
}
