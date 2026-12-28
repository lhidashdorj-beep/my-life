import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/PageHeader'
import { FormField } from '@/components/FormField'
import { Spinner } from '@/components/LoadingState'
import { CategoriesSettings } from '@/features/settings/CategoriesSettings'
import { BackupSettings } from '@/features/settings/BackupSettings'
import { useAuth } from '@/features/auth/authContext'
import { supabase } from '@/lib/supabase'
import { unwrap } from '@/services/db'
import { errorMessage } from '@/lib/errors'
import { qk } from '@/lib/queryKeys'
import { passwordProblem } from '@/utils/password'
import { formatDateTime } from '@/utils/date'
import type { Profile } from '@/types/database'

function ProfileCard() {
  const { user } = useAuth()
  const profile = useQuery({ queryKey: qk.profile, queryFn: async () => unwrap(await supabase.from('profiles').select('*').single()) as Profile })
  const [name, setName] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const value = name ?? profile.data?.full_name ?? ''

  async function save(e: FormEvent) {
    e.preventDefault()
    const v = value.trim()
    if (v.length > 120) return toast.error('Нэр 120 тэмдэгтээс ихгүй.')
    setSaving(true)
    try {
      const { error } = await supabase.from('profiles').update({ full_name: v }).eq('user_id', user!.id)
      if (error) throw error
      const { error: e2 } = await supabase.auth.updateUser({ data: { full_name: v } })
      if (e2) throw e2
      await profile.refetch()
      setName(null)
      toast.success('Профайл хадгалагдлаа.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2"><UserRound className="size-4" /> Профайл</CardTitle>
          <CardDescription>{user?.email} · Сүүлд нэвтэрсэн: {formatDateTime(user?.last_sign_in_at)}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <FormField label="Нэр" className="flex-1">
            <Input value={value} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <Button type="submit" disabled={saving || name === null}>{saving && <Spinner />} Хадгалах</Button>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">Үндсэн валют: ₮ (MNT). Нийт дүн, тайланд зөвхөн төгрөгийн данс тооцогдоно.</p>
      </CardContent>
    </Card>
  )
}

function PasswordCard() {
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    const p = passwordProblem(pw, confirm)
    if (p) return setError(p)
    setError(null)
    setSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
      setPw('')
      setConfirm('')
      toast.success('Нууц үг солигдлоо.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="size-4" /> Нууц үг солих</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" noValidate>
          <FormField label="Шинэ нууц үг"><Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></FormField>
          <FormField label="Дахин оруулах"><Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></FormField>
          <Button type="submit" disabled={saving || !pw}>{saving && <Spinner />} Солих</Button>
        </form>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        <p className="mt-2 text-xs text-muted-foreground">Дор хаяж 10 тэмдэгт, үсэг ба тоо агуулсан байна.</p>
      </CardContent>
    </Card>
  )
}

function SecurityCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4" /> Аюулгүй байдал</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Хувийн, нэг эзэмшигчтэй апп: мэдээллийн сан анхны хэрэглэгчээс бусад бүртгэлийг хүлээн авахгүй.</li>
          <li>Бүх хүснэгтэд Row Level Security идэвхтэй — өгөгдөл зөвхөн таны бүртгэлд харагдана.</li>
          <li>Дансны үлдэгдэл, хуримтлалын дүнг зөвхөн мэдээллийн сан тооцно; хуримтлалын түүхийг засах боломжгүй.</li>
          <li>Хавсралт, зургууд хувийн Storage bucket-д хадгалагдаж, богино хугацааны холбоосоор харагдана.</li>
          <li>Supabase хяналтын самбарт “Allow new users to sign up”-ийг унтраасан эсэхээ шалгаарай.</li>
        </ul>
      </CardContent>
    </Card>
  )
}

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Тохиргоо" description="Профайл, ангилал, нөөцлөлт ба аюулгүй байдал." />
      <div className="grid gap-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <ProfileCard />
          <PasswordCard />
        </div>
        <CategoriesSettings />
        <BackupSettings />
        <SecurityCard />
      </div>
    </>
  )
}
