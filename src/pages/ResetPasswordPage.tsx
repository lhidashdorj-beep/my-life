import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/FormField'
import { FullPageSpinner, Spinner } from '@/components/LoadingState'
import { useAuth } from '@/features/auth/authContext'
import { supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { passwordProblem } from '@/utils/password'
import { AuthShell } from '@/components/AuthShell'

/** Landing page of the password-recovery e-mail link (Supabase signs the user in via the URL). */
export function ResetPasswordPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (loading) return <FullPageSpinner />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const p = passwordProblem(pw, confirm)
    if (p) return setError(p)
    setPending(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
      toast.success('Нууц үг шинэчлэгдлээ.')
      navigate('/', { replace: true })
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
          {!session ? (
            <div className="space-y-3 text-sm">
              <p>Холбоос хүчингүй эсвэл хугацаа нь дууссан байна.</p>
              <Button variant="outline" onClick={() => navigate('/login')}>Нэвтрэх хуудас</Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="grid gap-4" noValidate>
              <div className="text-sm font-medium">Шинэ нууц үг тохируулах</div>
              <FormField label="Шинэ нууц үг" htmlFor="pw">
                <Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
              </FormField>
              <FormField label="Дахин оруулах" htmlFor="pw2">
                <Input id="pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </FormField>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={pending}>{pending && <Spinner />} Хадгалах</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  )
}
