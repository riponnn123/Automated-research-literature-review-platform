import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/components/theme-provider'
import { MoonIcon, SunIcon } from '@heroicons/react/24/outline'
import { motion } from 'framer-motion'

const NAV_LINKS = [
  { label: 'Home',      to: '/' },
  { label: 'Search',    to: '/search' },
  { label: 'AI Chat',   to: '/chat' },
  { label: 'Analytics', to: '/analytics' },
]

export function Navbar() {
  const { theme, setTheme } = useTheme()
  const location = useLocation()

  return (
    <motion.header
      initial={{ y: -64, opacity: 0 }}
      animate={{ y: 0,   opacity: 1 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="fixed top-0 left-0 right-0 z-50
                 bg-white/80 dark:bg-slate-950/80
                 backdrop-blur-xl
                 border-b border-slate-200/80 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">

        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600
                          flex items-center justify-center shadow-md shadow-violet-500/30
                          group-hover:shadow-violet-500/50 transition-shadow duration-200">
            <span className="text-white font-bold text-sm tracking-tight">RR</span>
          </div>
          <span className="text-base font-semibold gradient-text hidden sm:block">
            Research Rover
          </span>
        </Link>

        {/* Nav links */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map(({ label, to }) => {
            const active = location.pathname === to
            return (
              <Link
                key={to}
                to={to}
                className={`relative px-3.5 py-2 rounded-lg text-sm font-medium transition-colors duration-150
                  ${active
                    ? 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
              >
                {label}
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-lg bg-violet-50 dark:bg-violet-900/20 -z-10"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
              </Link>
            )
          })}
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="rounded-lg"
            aria-label="Toggle theme"
          >
            {theme === 'dark'
              ? <SunIcon  className="h-4.5 w-4.5" />
              : <MoonIcon className="h-4.5 w-4.5" />
            }
          </Button>

          <Link to="/settings">
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg text-xs font-medium border-slate-200 dark:border-slate-700"
            >
              Settings
            </Button>
          </Link>
        </div>
      </div>

      {/* Mobile nav */}
      <div className="md:hidden border-t border-slate-200/60 dark:border-slate-800/60 bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl">
        <div className="flex items-center gap-1 px-4 py-2 overflow-x-auto scrollbar-hide">
          {NAV_LINKS.map(({ label, to }) => {
            const active = location.pathname === to
            return (
              <Link
                key={to}
                to={to}
                className={`flex-shrink-0 px-3 py-1.5 rounded-md text-xs font-medium transition-colors
                  ${active
                    ? 'bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
              >
                {label}
              </Link>
            )
          })}
        </div>
      </div>
    </motion.header>
  )
}
