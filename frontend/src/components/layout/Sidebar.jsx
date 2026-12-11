import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  LayoutTemplate,
  Settings,
  Ticket,
  Users,
  X,
} from 'lucide-react'
import { NavLink, useLocation, useParams } from 'react-router-dom'

export function Sidebar({
  organization,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) {
  const { eventId } = useParams()
  const location = useLocation()

  const navItems = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      to: '/dashboard',
      icon: LayoutDashboard,
      isActive: location.pathname === '/dashboard',
    },
    {
      key: 'events',
      label: 'Events',
      to: '/events',
      icon: CalendarDays,
      isActive:
        location.pathname === '/events' ||
        location.pathname === '/events/new' ||
        /^\/events\/\d+(?:\/edit)?$/.test(location.pathname),
    },
    {
      key: 'landing-pages',
      label: 'Landing Pages',
      to: eventId ? `/events/${eventId}/landing-page` : '/events',
      icon: LayoutTemplate,
      isActive: location.pathname.endsWith('/landing-page'),
    },
    {
      key: 'registration-forms',
      label: 'Registration Forms',
      to: eventId ? `/events/${eventId}/registration-form` : '/events',
      icon: ClipboardList,
      isActive: location.pathname.endsWith('/registration-form'),
    },
    {
      key: 'tickets',
      label: 'Tickets',
      to: eventId ? `/events/${eventId}/tickets` : '/events',
      icon: Ticket,
      isActive: location.pathname.endsWith('/tickets'),
    },
    {
      key: 'participants',
      label: 'Participants',
      to: eventId ? `/events/${eventId}/participants` : '/events',
      icon: Users,
      isActive: location.pathname.endsWith('/participants'),
    },
    {
      key: 'analytics',
      label: 'Analytics',
      to: eventId ? `/events/${eventId}/analytics` : '/analytics',
      icon: BarChart3,
      isActive:
        location.pathname === '/analytics' ||
        location.pathname.endsWith('/analytics'),
    },
    {
      key: 'settings',
      label: 'Settings',
      to: '/settings',
      icon: Settings,
      isActive: location.pathname === '/settings',
    },
  ]

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--color-sidebar)] text-[var(--color-sidebar-text)]">
      {/* Brand / Organization Header */}
      <div className="flex h-16 items-center justify-between border-b border-[var(--color-sidebar-border)] px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                EventFlow
              </p>
              <p className="truncate text-xs text-slate-400">
                Event Platform
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Primary organizer navigation"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {navItems.map((item) => {
          const IconComponent = item.icon
          return (
            <NavLink
              key={item.key}
              to={item.to}
              onClick={onCloseMobile}
              title={isCollapsed ? item.label : undefined}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                item.isActive
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-[var(--color-sidebar-surface)] hover:text-white'
              } ${isCollapsed ? 'justify-center px-2' : ''}`}
            >
              <IconComponent
                className={`h-5 w-5 shrink-0 ${
                  item.isActive
                    ? 'text-white'
                    : 'text-slate-400 group-hover:text-white'
                }`}
                aria-hidden="true"
              />
              {!isCollapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          )
        })}
      </nav>

      {/* Bottom Organization Profile Summary */}
      <div className="border-t border-[var(--color-sidebar-border)] p-3">
        <div
          className={`flex items-center gap-3 rounded-lg bg-slate-800/60 px-3 py-2.5 ${
            isCollapsed ? 'justify-center px-2' : ''
          }`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300">
            {(organization?.name?.[0] || 'O').toUpperCase()}
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">
                {organization?.name || 'Organization Account'}
              </p>
              <p className="truncate text-xs text-slate-400">
                {organization?.email || 'Not signed in'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-200 ease-in-out lg:hidden ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>
    </>
  )
}
