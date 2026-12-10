import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-4">
      <div className="w-full max-w-md">
        <Card>
          <CardContent>
            <EmptyState
              icon={Compass}
              title="Page not found"
              description="The page you requested does not exist or may have moved."
              action={
                <Link to="/dashboard">
                  <Button size="sm">Go to Dashboard</Button>
                </Link>
              }
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
