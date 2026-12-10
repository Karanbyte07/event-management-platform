import {
  ArrowLeft,
  ClipboardList,
  LayoutTemplate,
  Ticket,
  Users,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'

export function EventDetailPage() {
  const { eventId } = useParams()

  const workspaceModules = [
    {
      title: 'Landing Page Builder',
      description: 'Customize theme colors, typography, and ordered sections.',
      to: `/events/${eventId}/landing-page`,
      icon: LayoutTemplate,
    },
    {
      title: 'Registration Form Builder',
      description: 'Configure custom dynamic participant questions.',
      to: `/events/${eventId}/registration-form`,
      icon: ClipboardList,
    },
    {
      title: 'Ticket Categories',
      description: 'Manage free ticket tiers and capacity constraints.',
      to: `/events/${eventId}/tickets`,
      icon: Ticket,
    },
    {
      title: 'Participants & CSV Export',
      description: 'Search, filter, inspect, and export registered attendees.',
      to: `/events/${eventId}/participants`,
      icon: Users,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Event #${eventId}`}
        description="Configure event modules, review analytics, and control publication."
        actions={
          <Link to="/events">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All Events
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {workspaceModules.map((mod) => {
          const IconComponent = mod.icon
          return (
            <Link key={mod.to} to={mod.to} className="group block">
              <Card className="h-full transition-colors group-hover:border-indigo-300">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <IconComponent className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <CardTitle className="group-hover:text-indigo-600">
                        {mod.title}
                      </CardTitle>
                      <CardDescription>{mod.description}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  <span className="text-xs font-medium text-indigo-600">
                    Open module &rarr;
                  </span>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
