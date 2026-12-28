import { supabase } from '@/lib/supabase'

export type Bucket = 'attachments' | 'savings-images'

const RULES: Record<Bucket, { maxBytes: number; types: string[] }> = {
  attachments: { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  'savings-images': { maxBytes: 3 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

/** Client-side check (the bucket enforces the same limits server-side). Returns an error message or null. */
export function checkFile(bucket: Bucket, file: File): string | null {
  const rule = RULES[bucket]
  if (!rule.types.includes(file.type)) {
    return bucket === 'attachments' ? 'Зөвхөн JPG, PNG, WEBP зураг эсвэл PDF файл оруулна.' : 'Зөвхөн JPG, PNG, WEBP зураг оруулна.'
  }
  if (file.size > rule.maxBytes) return `Файлын хэмжээ ${rule.maxBytes / 1024 / 1024}MB-аас ихгүй байна.`
  return null
}

export function acceptFor(bucket: Bucket): string {
  return RULES[bucket].types.join(',')
}

/** Upload into <bucket>/<uid>/<random>.<ext>; the original file name is never used in the path. */
export async function uploadFile(bucket: Bucket, file: File): Promise<string> {
  const problem = checkFile(bucket, file)
  if (problem) throw new Error(problem)
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Нэвтрэх шаардлагатай.')
  const path = `${auth.user.id}/${crypto.randomUUID()}.${EXT[file.type]}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return path
}

export async function signedUrl(bucket: Bucket, path: string, seconds = 300): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, seconds)
  if (error) throw error
  return data.signedUrl
}

/** Best-effort removal; a missing file is not an error for the caller. */
export async function removeFile(bucket: Bucket, path: string | null | undefined): Promise<void> {
  if (!path) return
  await supabase.storage.from(bucket).remove([path])
}
