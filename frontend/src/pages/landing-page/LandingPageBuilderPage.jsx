import { ArrowLeft, LayoutTemplate } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function LandingPageBuilderPage() {
  const { eventId } = useParams()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Landing Page Builder"
        description={`Design theme colors, fonts, and section order for Event #${eventId}.`}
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
            icon={LayoutTemplate}
            title="Landing page builder workspace"
            description="Theme editor, section ordering, and draft preview controls will be connected to /api/events/{eventId}/landing-page in an upcoming lesson."
          />
        </CardContent>
      </Card>
    </div>
  )
}
