import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/EmptyState'

export function NotFoundPage() {
  return (
    <div className="py-16">
      <EmptyState
        icon={Compass}
        title="Хуудас олдсонгүй"
        description="Таны хайсан хуудас байхгүй эсвэл зөөгдсөн байна."
        action={
          <Button asChild>
            <Link to="/">Хянах самбар руу буцах</Link>
          </Button>
        }
      />
    </div>
  )
}
