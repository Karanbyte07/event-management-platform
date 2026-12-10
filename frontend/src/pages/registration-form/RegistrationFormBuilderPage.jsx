import { ArrowLeft, ClipboardList } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function RegistrationFormBuilderPage() {
  const { eventId } = useParams()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registration Form Builder"
        description={`Configure custom attendee fields for Event #${eventId}.`}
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
            icon={ClipboardList}
            title="Dynamic form builder workspace"
            description="Custom field definitions (text, dropdown, radio, checkbox, date) will connect to /api/events/{eventId}/registration-form in an upcoming lesson."
          />
        </CardContent>
      </Card>
    </div>
  )
}
