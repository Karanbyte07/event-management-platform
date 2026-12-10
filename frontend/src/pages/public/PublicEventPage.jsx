import { CalendarDays, Globe, Ticket } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function PublicEventPage() {
  const { slug } = useParams()

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold text-slate-900">
              EventFlow
            </span>
          </div>
          <Link to="/login">
            <Button variant="secondary" size="sm">
              Organizer Sign In
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <Card>
          <CardHeader>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="info">Public Event Route</Badge>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  /event/{slug}
                </span>
              </div>
              <CardTitle className="text-xl">
                Public Event Landing &amp; Registration Shell
              </CardTitle>
              <CardDescription>
                Accessible to visitors without authentication.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Ticket}
              title={`Event slug: ${slug}`}
              description="Live published event details, landing sections, ticket availability, and dynamic registration submission will be connected to GET /api/public/events/{slug} in the public registration frontend lesson."
            />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
