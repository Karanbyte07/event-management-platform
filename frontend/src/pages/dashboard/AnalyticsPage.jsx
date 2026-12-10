import { BarChart3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Select an event to review registration breakdown and ticket capacity utilization."
      />

      <Card>
        <CardContent>
          <EmptyState
            icon={BarChart3}
            title="Event analytics workspace"
            description="Per-event registration analytics and category seat summaries are available from each event workspace."
            action={
              <Link to="/events">
                <Button size="sm">Browse Events</Button>
              </Link>
            }
          />
        </CardContent>
      </Card>
    </div>
  )
}
