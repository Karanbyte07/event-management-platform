import { ArrowLeft, CalendarPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function EventCreatePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Event"
        description="Set up core details, schedule, venue, and registration capacity."
        actions={
          <Link to="/events">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Events
            </Button>
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Event Creation Form</CardTitle>
            <CardDescription>
              Structural workspace for creating new draft events
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={CalendarPlus}
            title="Event form placeholder"
            description="Multi-section event creation connected to POST /api/events will be built in the Event Management frontend lesson."
          />
        </CardContent>
      </Card>
    </div>
  )
}
