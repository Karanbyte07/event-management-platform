import { CalendarX2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../ui/Button'
import { Card, CardContent } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'

export function PublicEventNotFound({ slug }) {
  return (
    <div className="mx-auto max-w-xl py-12">
      <Card>
        <CardContent className="p-8">
          <EmptyState
            icon={CalendarX2}
            title="Event Not Found or Unavailable"
            description={`The event page "/event/${slug}" could not be found. It may be unpublished, cancelled, or the link might be incorrect.`}
            action={
              <Link to="/login">
                <Button variant="secondary" size="sm">
                  Organizer Portal Sign In
                </Button>
              </Link>
            }
          />
        </CardContent>
      </Card>
    </div>
  )
}
