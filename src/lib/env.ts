export interface EnvCheck {
  ok: boolean
  url: string
  anonKey: string
  problems: string[]
}

/** Decode the payload of a legacy JWT-style key without verifying it, to detect a service_role key. */
function jwtRole(key: string): string | null {
  const parts = key.split('.')
  if (parts.length !== 3) return null
  try {
    const json = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
    const payload = JSON.parse(json) as { role?: string }
    return payload.role ?? null
  } catch {
    return null
  }
}

export function checkEnv(url: string | undefined, anonKey: string | undefined): EnvCheck {
  const problems: string[] = []
  const u = (url ?? '').trim()
  const k = (anonKey ?? '').trim()

  if (!u) problems.push('VITE_SUPABASE_URL тохируулагдаагүй байна.')
  else if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(u) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(u))
    problems.push('VITE_SUPABASE_URL буруу хэлбэртэй байна (жишээ: https://xxxx.supabase.co).')

  if (!k) problems.push('VITE_SUPABASE_ANON_KEY тохируулагдаагүй байна.')
  else if (k.startsWith('sb_secret_') || jwtRole(k) === 'service_role')
    problems.push('АЮУЛ: service_role / secret түлхүүр илэрлээ. Фронтенд дээр зөвхөн anon / publishable түлхүүр ашиглана. Түлхүүрээ нэн даруй солино уу.')

  return { ok: problems.length === 0, url: u, anonKey: k, problems }
}

export const env = checkEnv(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
