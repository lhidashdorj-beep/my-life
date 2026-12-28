import { useQuery } from '@tanstack/react-query'
import { PiggyBank } from 'lucide-react'
import { signedUrl } from '@/services/storage'

/** Private-bucket image shown through a short-lived signed URL. */
export function GoalImage({ path, color, className }: { path: string | null; color: string; className?: string }) {
  const url = useQuery({
    queryKey: ['signed-url', 'savings-images', path],
    queryFn: () => signedUrl('savings-images', path!, 3600),
    enabled: !!path,
    staleTime: 50 * 60_000,
  })
  if (path && url.data) return <img src={url.data} alt="" className={`object-cover ${className ?? ''}`} loading="lazy" />
  return (
    <div className={`flex items-center justify-center ${className ?? ''}`} style={{ backgroundColor: `${color}1a` }}>
      <PiggyBank className="size-8" style={{ color }} />
    </div>
  )
}
