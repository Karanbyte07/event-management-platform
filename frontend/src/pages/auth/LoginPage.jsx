import { Building2, LockKeyhole } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'

export function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-[var(--color-canvas)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sign in to EventFlow
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Access your organization workspace to manage events and registrations.
          </p>
        </div>

        <Card>
          <CardContent className="space-y-5">
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-lg border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-900"
            >
              <LockKeyhole
                className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                aria-hidden="true"
              />
              <span>
                Organization authentication UI and JWT session sign-in will be
                connected in Lesson 16.
              </span>
            </div>

            <form
              className="space-y-4"
              onSubmit={(event) => event.preventDefault()}
            >
              <Input
                id="login-email"
                label="Organization Email"
                type="email"
                autoComplete="email"
                placeholder="org@example.com"
              />
              <Input
                id="login-password"
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
              />
              <Button type="submit" className="w-full" disabled>
                Sign In (Coming in Lesson 16)
              </Button>
            </form>

            <p className="text-center text-sm text-slate-500">
              Need an organization account?{' '}
              <Link
                to="/signup"
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                Create one
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
