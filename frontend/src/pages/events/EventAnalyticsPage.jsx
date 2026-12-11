import { useParams } from 'react-router-dom'
import { EventAnalytics } from '../../components/analytics/EventAnalytics'

export function EventAnalyticsPage() {
  const { eventId } = useParams()
  return <EventAnalytics eventId={eventId} />
}
