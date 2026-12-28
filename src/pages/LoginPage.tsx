import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { LockKeyhole } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/FormField'
import { Spinner } from '@/components/LoadingState'
import { useAuth } from '@/features/auth/authContext'
import { supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { AuthShell } from '@/components/AuthShell'

export function LoginPage() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [mode, setMode] = useState<'login' | 'forgot'>('login')

  if (session) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />

  async function onLogin(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Имэйл хаягаа зөв оруулна уу.')
    if (!password) return setError('Нууц үгээ оруулна уу.')
    setPending(true)
    try {
      await signIn(email, password)
      navigate((location.state as { from?: string } | null)?.from ?? '/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPending(false)
    }
  }

  async function onForgot(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Имэйл хаягаа зөв оруулна уу.')
    setPending(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
      if (error) throw error
      toast.success('Хэрэв энэ имэйл бүртгэлтэй бол нууц үг сэргээх холбоос илгээгдлээ.')
      setMode('login')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell>
      <Card>
        <CardContent>
          <form onSubmit={mode === 'login' ? onLogin : onForgot} className="grid gap-4" noValidate>
            <div className="flex items-center gap-2 text-sm font-medium">
              <LockKeyhole className="size-4 text-primary" />
              {mode === 'login' ? 'Нэвтрэх' : 'Нууц үг сэргээх'}
            </div>
            <FormField label="Имэйл" htmlFor="email">
              <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </FormField>
            {mode === 'login' && (
              <FormField label="Нууц үг" htmlFor="password">
                <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </FormField>
            )}
            {error && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={pending} className="w-full">
              {pending && <Spinner />} {mode === 'login' ? 'Нэвтрэх' : 'Холбоос илгээх'}
            </Button>
            <Button type="button" variant="link" size="sm" onClick={() => { setMode(mode === 'login' ? 'forgot' : 'login'); setError(null) }}>
              {mode === 'login' ? 'Нууц үгээ мартсан уу?' : 'Нэвтрэх хуудас руу буцах'}
            </Button>
          </form>
        </CardContent>
      </Card>
      <p className="mt-4 text-center text-xs text-muted-foreground">Энэ бол хувийн апп. Шинээр бүртгүүлэх боломжгүй.</p>
    </AuthShell>
  )
}
