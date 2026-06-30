import { ComponentType, ReactNode, useState } from 'react'
import { motion } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTheme } from '@/components/theme-provider'
import {
  CogIcon,
  MoonIcon,
  SunIcon,
  ComputerDesktopIcon,
  BellIcon,
  ShieldCheckIcon,
  CircleStackIcon,
  CheckIcon,
} from '@heroicons/react/24/outline'

const FADE_UP = {
  hidden: { opacity: 0, y: 18 },
  show:   { opacity: 1, y: 0 },
}

export function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const [saved, setSaved] = useState(false)
  const [settings, setSettings] = useState({
    defaultSearchSource: 'core',
    defaultMaxResults: 10,
    autoSaveResults: true,
    enableAnalytics: true,
    notifications: {
      searchComplete: true,
      embeddingReady: true,
      systemUpdates: false,
    },
    apiSettings: {
      baseUrl: 'http://localhost:8000',
      timeout: 120000,
    },
  })

  const handleSave = () => {
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-8">

      {/* Header */}
      <motion.div
        variants={FADE_UP} initial="hidden" animate="show"
        className="text-center pt-2"
      >
        <h1 className="text-4xl sm:text-5xl font-bold gradient-text mb-3">Settings</h1>
        <p className="text-slate-500 dark:text-slate-400">
          Customize your Research Rover experience.
        </p>
      </motion.div>

      {/* Appearance */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show" transition={{ delay: 0.08 }}>
        <Section icon={CogIcon} title="Appearance" desc="Choose light, dark, or follow system preference">
          <div>
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3 block">
              Theme
            </label>
            <div className="grid grid-cols-3 gap-3">
              <ThemeOption theme="light"  currentTheme={theme} onSelect={setTheme} icon={SunIcon}              label="Light"  />
              <ThemeOption theme="dark"   currentTheme={theme} onSelect={setTheme} icon={MoonIcon}             label="Dark"   />
              <ThemeOption theme="system" currentTheme={theme} onSelect={setTheme} icon={ComputerDesktopIcon}  label="System" />
            </div>
          </div>
        </Section>
      </motion.div>

      {/* Search preferences */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show" transition={{ delay: 0.16 }}>
        <Section icon={CircleStackIcon} title="Search Preferences" desc="Configure default search behaviour">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2 block">
                Default Source
              </label>
              <select
                value={settings.defaultSearchSource}
                onChange={e => setSettings({ ...settings, defaultSearchSource: e.target.value })}
                className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700
                           bg-white dark:bg-slate-900 px-3 py-2
                           text-slate-700 dark:text-slate-200
                           focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              >
                <option value="core">CORE</option>
                <option value="pubmed">PubMed</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2 block">
                Default Max Results
              </label>
              <Input
                type="number"
                value={settings.defaultMaxResults}
                onChange={e => setSettings({ ...settings, defaultMaxResults: parseInt(e.target.value) || 10 })}
                min="1"
                max="1000"
              />
            </div>
          </div>
          <div className="space-y-2">
            <ToggleSetting
              label="Auto-save results"
              description="Automatically save search results as CSV"
              checked={settings.autoSaveResults}
              onChange={v => setSettings({ ...settings, autoSaveResults: v })}
            />
            <ToggleSetting
              label="Analytics tracking"
              description="Track search patterns for usage insights"
              checked={settings.enableAnalytics}
              onChange={v => setSettings({ ...settings, enableAnalytics: v })}
            />
          </div>
        </Section>
      </motion.div>

      {/* Notifications */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show" transition={{ delay: 0.24 }}>
        <Section icon={BellIcon} title="Notifications" desc="Choose what alerts you want to receive">
          <div className="space-y-2">
            <ToggleSetting
              label="Search complete"
              description="Notify when a search operation finishes"
              checked={settings.notifications.searchComplete}
              onChange={v => setSettings({ ...settings, notifications: { ...settings.notifications, searchComplete: v } })}
            />
            <ToggleSetting
              label="Embeddings ready"
              description="Notify when vector embeddings are created"
              checked={settings.notifications.embeddingReady}
              onChange={v => setSettings({ ...settings, notifications: { ...settings.notifications, embeddingReady: v } })}
            />
            <ToggleSetting
              label="System updates"
              description="Notify about maintenance and updates"
              checked={settings.notifications.systemUpdates}
              onChange={v => setSettings({ ...settings, notifications: { ...settings.notifications, systemUpdates: v } })}
            />
          </div>
        </Section>
      </motion.div>

      {/* API config */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show" transition={{ delay: 0.32 }}>
        <Section icon={ShieldCheckIcon} title="API Configuration" desc="Backend endpoint and connection settings">
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2 block">
                API Base URL
              </label>
              <Input
                value={settings.apiSettings.baseUrl}
                onChange={e => setSettings({ ...settings, apiSettings: { ...settings.apiSettings, baseUrl: e.target.value } })}
                placeholder="http://localhost:8000"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2 block">
                Request Timeout (ms)
              </label>
              <Input
                type="number"
                value={settings.apiSettings.timeout}
                onChange={e => setSettings({ ...settings, apiSettings: { ...settings.apiSettings, timeout: parseInt(e.target.value) || 120000 } })}
                min="1000"
                max="120000"
              />
            </div>
          </div>
        </Section>
      </motion.div>

      {/* Save */}
      <motion.div
        variants={FADE_UP} initial="hidden" animate="show" transition={{ delay: 0.4 }}
        className="flex justify-end"
      >
        <Button onClick={handleSave} size="lg" variant={saved ? 'outline' : 'premium'} className="gap-2 min-w-[140px]">
          {saved
            ? <><CheckIcon className="w-4 h-4 text-emerald-500" /> Saved</>
            : 'Save Settings'
          }
        </Button>
      </motion.div>
    </div>
  )
}

/* ── Sub-components ─────────────────────────────────────── */

interface SectionProps {
  icon:     ComponentType<{ className?: string }>
  title:    string
  desc:     string
  children: ReactNode
}

function Section({ icon: Icon, title, desc, children }: SectionProps) {
  return (
    <div className="premium-card p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
          <Icon className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">{title}</p>
          <p className="text-xs text-slate-400 dark:text-slate-500">{desc}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

interface ThemeOptionProps {
  theme:        'light' | 'dark' | 'system'
  currentTheme: string
  onSelect:     (t: 'light' | 'dark' | 'system') => void
  icon:         ComponentType<{ className?: string }>
  label:        string
}

function ThemeOption({ theme, currentTheme, onSelect, icon: Icon, label }: ThemeOptionProps) {
  const active = currentTheme === theme
  return (
    <button
      onClick={() => onSelect(theme)}
      className={`p-4 rounded-xl border-2 text-center transition-all
                  ${active
                    ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'}`}
    >
      <Icon className={`w-5 h-5 mx-auto mb-1.5 ${
        active ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
      }`} />
      <span className={`text-xs font-medium ${
        active ? 'text-violet-600 dark:text-violet-400' : 'text-slate-600 dark:text-slate-300'
      }`}>
        {label}
      </span>
    </button>
  )
}

interface ToggleSettingProps {
  label:       string
  description: string
  checked:     boolean
  onChange:    (v: boolean) => void
}

function ToggleSetting({ label, description, checked, onChange }: ToggleSettingProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 rounded-xl
                    bg-slate-50 dark:bg-slate-800/50
                    hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
      <div>
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</p>
        <p className="text-xs text-slate-400 dark:text-slate-500">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative flex-shrink-0 inline-flex h-5 w-9 items-center rounded-full transition-colors
                    ${checked
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600'
                      : 'bg-slate-200 dark:bg-slate-700'}`}
      >
        <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform
                          ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </button>
    </div>
  )
}
