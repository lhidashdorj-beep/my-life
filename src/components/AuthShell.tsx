import type { ReactNode } from 'react'

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary font-bold text-white shadow">ML</div>
          <h1 className="text-xl font-semibold tracking-wide">MY LIFE</h1>
          <p className="text-sm text-muted-foreground">Хувийн санхүү ба амьдралын төлөвлөгөө</p>
        </div>
        {children}
      </div>
    </div>
  )
}
