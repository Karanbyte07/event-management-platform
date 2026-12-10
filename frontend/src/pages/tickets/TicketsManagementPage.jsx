import { ArrowLeft, Ticket } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function TicketsManagementPage() {
  const { eventId } = useParams()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ticket Categories & Capacity"
        description={`Manage free ticket tiers and registration limits for Event #${eventId}.`}
        actions={
          <Link to={`/events/${eventId}`}>
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Event
            </Button>
          </Link>
        }
      />

      <Card>
        <CardContent>
          <EmptyState
            icon={Ticket}
            title="Ticket management workspace"
            description="Free ticket category configuration and real-time seat availability will connect to /api/events/{eventId}/tickets in an upcoming lesson."
          />
        </CardContent>
      </Card>
    </div>
  )
}
