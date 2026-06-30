import { Link } from 'react-router-dom'

export function Footer() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-slate-950/50 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
              <span className="text-white font-bold text-xs">RR</span>
            </div>
            <span className="text-sm font-semibold gradient-text">Research Rover</span>
            <span className="text-slate-400 dark:text-slate-600 text-xs hidden sm:inline">
              — AI-powered academic research
            </span>
          </div>

          {/* Links */}
          <nav className="flex items-center gap-5 text-xs text-slate-500 dark:text-slate-500">
            <Link to="/search"    className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors">Search</Link>
            <Link to="/chat"      className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors">AI Chat</Link>
            <Link to="/analytics" className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors">Analytics</Link>
            <Link to="/settings"  className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors">Settings</Link>
          </nav>

          <p className="text-xs text-slate-400 dark:text-slate-600">
            © {new Date().getFullYear()} Research Rover
          </p>
        </div>
      </div>
    </footer>
  )
}
