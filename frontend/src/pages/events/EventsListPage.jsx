import { CalendarDays, CalendarPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function EventsListPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Events"
        description="Manage draft, published, and cancelled events for your organization."
        actions={
          <Link to="/events/new">
            <Button>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Button>
          </Link>
        }
      />

      <Card>
        <CardContent>
          <EmptyState
            icon={CalendarDays}
            title="Events workspace ready"
            description="Event listing, filtering, and lifecycle actions will be integrated with GET /api/events in the upcoming frontend milestone."
            action={
              <Link to="/events/new">
                <Button size="sm">New Event Layout</Button>
              </Link>
            }
          />
        </CardContent>
      </Card>
    </div>
  )
}
