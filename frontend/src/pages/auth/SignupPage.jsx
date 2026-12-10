import { Building2, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'

export function SignupPage() {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-[var(--color-canvas)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Create Organization Account
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Set up your organizer profile to publish events and track attendees.
          </p>
        </div>

        <Card>
          <CardContent className="space-y-5">
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-lg border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-900"
            >
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                aria-hidden="true"
              />
              <span>
                Organization registration integration will be connected in Lesson
                16.
              </span>
            </div>

            <form
              className="space-y-4"
              onSubmit={(event) => event.preventDefault()}
            >
              <Input
                id="signup-name"
                label="Organization Name"
                type="text"
                autoComplete="organization"
                placeholder="Tech Club"
              />
              <Input
                id="signup-email"
                label="Work Email"
                type="email"
                autoComplete="email"
                placeholder="contact@organization.org"
              />
              <Input
                id="signup-phone"
                label="Phone Number"
                type="tel"
                autoComplete="tel"
                placeholder="+91 9876543210"
              />
              <Input
                id="signup-password"
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
              />
              <Button type="submit" className="w-full" disabled>
                Create Organization (Coming in Lesson 16)
              </Button>
            </form>

            <p className="text-center text-sm text-slate-500">
              Already registered?{' '}
              <Link
                to="/login"
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
