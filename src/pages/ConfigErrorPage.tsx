import { AlertTriangle } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

/** Shown instead of the app when Supabase environment variables are missing or unsafe. */
export function ConfigErrorPage({ problems }: { problems: string[] }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-lg">
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 font-semibold text-destructive">
            <AlertTriangle className="size-5" /> Тохиргоо дутуу байна
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <div className="rounded-lg bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
            Төслийн үндсэн хавтсанд <code>.env.local</code> файл үүсгээд дараах хоёр утгыг Supabase → Project Settings → API хэсгээс хуулж тавина:
            <pre className="mt-2 overflow-x-auto rounded bg-white p-2 text-[11px] text-slate-700">
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=anon-эсвэл-publishable-түлхүүр`}
            </pre>
            Cloudflare Pages дээр эдгээрийг Settings → Environment variables хэсэгт тохируулаад дахин build хийнэ. Дэлгэрэнгүйг README.md-с үзнэ үү.
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
