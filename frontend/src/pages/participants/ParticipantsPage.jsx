import { ArrowLeft, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function ParticipantsPage() {
  const { eventId } = useParams()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Participants"
        description={`Search, filter, and export registered participants for Event #${eventId}.`}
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
            icon={Users}
            title="Participant management workspace"
            description="Searchable attendee directory, individual answer drawer, and CSV export will connect to /api/events/{eventId}/registrations in an upcoming lesson."
          />
        </CardContent>
      </Card>
    </div>
  )
}
