import { useState, useEffect, ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  ChartBarIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  TagIcon,
  UserGroupIcon,
  CalendarIcon,
  LinkIcon,
  BeakerIcon,
  SparklesIcon,
  FolderOpenIcon,
  DocumentArrowDownIcon,
  ChevronDownIcon,
  ArrowTopRightOnSquareIcon,
  InformationCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { analyticsApi, filesApi, type AnalyticsResponse, type FileInfo } from '@/services/api'
import { useSearchContext } from '@/contexts/SearchContext'

const FADE_UP = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }

function pct(v: number, n: number) { return n ? Math.round((v / n) * 100) : 0 }

export function AnalyticsPage() {
  const { csvFilename } = useSearchContext()

  const [selectedFile,   setSelectedFile]   = useState<string>(csvFilename || '')
  const [analytics,      setAnalytics]      = useState<AnalyticsResponse | null>(null)
  const [isLoading,      setIsLoading]      = useState(false)
  const [error,          setError]          = useState('')
  const [filesList,      setFilesList]      = useState<FileInfo[]>([])
  const [kwSearch,       setKwSearch]       = useState('')
  const [expandedKw,     setExpandedKw]     = useState<string | null>(null)

  // Load CSV file list
  useEffect(() => {
    filesApi.list()
      .then(files => setFilesList(files.filter(f => f.filename.endsWith('.csv'))))
      .catch(() => {})
  }, [])

  // Auto-select current search's CSV when list loads
  useEffect(() => {
    if (csvFilename && !selectedFile) setSelectedFile(csvFilename)
  }, [csvFilename])

  // Load analytics whenever selected file changes
  useEffect(() => {
    if (!selectedFile) { setAnalytics(null); return }
    setIsLoading(true)
    setError('')
    setAnalytics(null)
    setExpandedKw(null)
    analyticsApi.get(selectedFile)
      .then(data => { setAnalytics(data); setIsLoading(false) })
      .catch((err: any) => {
        setError(err.error || err.detail || 'Failed to load analytics')
        setIsLoading(false)
      })
  }, [selectedFile])

  const maxYear   = analytics ? Math.max(...analytics.year_distribution.map(y => y.count), 1) : 1
  const maxKw     = analytics?.keyword_analysis.top_keywords[0]?.count ?? 1
  const filteredKwMap = analytics?.keyword_paper_map.filter(e =>
    !kwSearch || e.keyword.toLowerCase().includes(kwSearch.toLowerCase())
  ) ?? []

  return (
    <div className="space-y-8 pb-8">

      {/* Header */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show" className="text-center pt-2">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full
                        bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800
                        shadow-sm text-xs font-medium mb-4">
          <SparklesIcon className="w-3.5 h-3.5 text-violet-500" />
          <span className="text-slate-500 dark:text-slate-400">
            Real analysis · from your saved research CSV
          </span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold gradient-text mb-3">Research Analytics</h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
          Select any saved collection to see year trends, keyword frequency, author stats, and more.
        </p>
      </motion.div>

      {/* File selector */}
      <motion.div
        variants={FADE_UP} initial="hidden" animate="show"
        transition={{ delay: 0.07 }}
        className="relative rounded-2xl p-px
                   bg-gradient-to-br from-violet-400/30 via-indigo-400/20 to-blue-400/30"
      >
        <div className="rounded-[15px] bg-white dark:bg-slate-900 px-5 py-4
                        flex flex-wrap items-center gap-3">
          <FolderOpenIcon className="w-4 h-4 text-violet-500 flex-shrink-0" />
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300 flex-shrink-0">
            Analyze collection:
          </span>
          <select
            value={selectedFile}
            onChange={e => setSelectedFile(e.target.value)}
            className="flex-1 min-w-[200px] text-sm rounded-xl border border-slate-200 dark:border-slate-700
                       bg-white dark:bg-slate-900 px-3 py-2
                       text-slate-700 dark:text-slate-200
                       focus:outline-none focus:ring-2 focus:ring-violet-500/30"
          >
            <option value="">— Choose a CSV file —</option>
            {filesList.map(f => (
              <option key={f.filename} value={f.filename}>{f.filename}</option>
            ))}
          </select>
          {selectedFile && analytics && (
            <span className="text-xs text-slate-400 dark:text-slate-500 flex-shrink-0">
              {analytics.total_papers} papers ·{' '}
              {(filesList.find(f => f.filename === selectedFile)?.size ?? 0 / 1024).toFixed(1)} KB
            </span>
          )}
        </div>
      </motion.div>

      {/* Empty state */}
      {!selectedFile && !isLoading && (
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="premium-card p-12 text-center max-w-md mx-auto"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100
                          dark:from-violet-900/30 dark:to-indigo-900/30
                          flex items-center justify-center mx-auto mb-5
                          border border-violet-200/60 dark:border-violet-700/30">
            <BeakerIcon className="w-8 h-8 text-violet-500" />
          </div>
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-2">
            No collection selected
          </h3>
          <p className="text-sm text-slate-400 dark:text-slate-500 mb-6">
            {filesList.length > 0
              ? 'Select a CSV file above to view its analytics.'
              : 'Run a search first to generate a research collection.'}
          </p>
          {filesList.length === 0 && (
            <Link to="/search">
              <Button variant="premium" size="sm" className="gap-1.5">
                <MagnifyingGlassIcon className="w-3.5 h-3.5" />
                Go to Search
              </Button>
            </Link>
          )}
        </motion.div>
      )}

      {/* Loading skeleton */}
      {isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="premium-card p-5">
                <div className="skeleton h-3 w-24 mb-3" />
                <div className="skeleton h-8 w-16 mb-2" />
                <div className="skeleton h-2.5 w-32" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="premium-card p-6">
                <div className="skeleton h-4 w-40 mb-2" />
                <div className="skeleton h-3 w-56 mb-6" />
                <div className="skeleton h-40 w-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="flex items-center gap-3 px-4 py-3 rounded-xl
                       bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800
                       text-rose-700 dark:text-rose-300 text-sm"
          >
            <XMarkIcon className="w-4 h-4 shrink-0" />
            <span>{error}</span>
            <button onClick={() => setError('')} className="ml-auto">
              <XMarkIcon className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main analytics content ─────────────────────────────────── */}
      {analytics && !isLoading && (
        <>
          {/* NLP notice */}
          {!analytics.has_keyword_report && analytics.with_keywords > 0 && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="flex items-start gap-3 px-4 py-3 rounded-xl
                         bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800
                         text-amber-700 dark:text-amber-300 text-xs"
            >
              <InformationCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Keyword stats are based on the paper metadata in this CSV.
                For deep NLP analysis (frequency across full abstracts), run a search —
                it auto-generates a keyword report alongside the CSV.
              </span>
            </motion.div>
          )}

          {/* Summary cards */}
          <motion.div
            initial="hidden" animate="show"
            variants={{ show: { transition: { staggerChildren: 0.07 } } }}
            className="grid grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <MetricCard
              title="Total Papers"
              value={String(analytics.total_papers)}
              sub={`Avg. ${analytics.avg_abstract_length.toLocaleString()} chars / abstract`}
              icon={DocumentTextIcon}
              gradient="from-violet-500 to-indigo-500"
            />
            <MetricCard
              title="Have Keywords"
              value={String(analytics.with_keywords)}
              sub={`${pct(analytics.with_keywords, analytics.total_papers)}% of all papers`}
              icon={TagIcon}
              gradient="from-emerald-500 to-teal-500"
            />
            <MetricCard
              title="With DOI Links"
              value={String(analytics.with_doi)}
              sub={`${pct(analytics.with_doi, analytics.total_papers)}% are linkable`}
              icon={LinkIcon}
              gradient="from-amber-500 to-orange-500"
            />
            <MetricCard
              title="Full-Text Links"
              value={String(analytics.with_full_text)}
              sub={`${pct(analytics.with_full_text, analytics.total_papers)}% downloadable`}
              icon={DocumentArrowDownIcon}
              gradient="from-rose-500 to-pink-500"
            />
          </motion.div>

          {/* Year chart + Source / Completeness */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Year distribution */}
            <motion.div
              variants={FADE_UP} initial="hidden" whileInView="show"
              viewport={{ once: true }} transition={{ delay: 0.1 }}
            >
              <div className="premium-card p-6 h-[340px] flex flex-col">
                <div className="flex items-center gap-2 mb-0.5 flex-shrink-0">
                  <CalendarIcon className="w-4 h-4 text-violet-500" />
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Publication Year Distribution</p>
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-4 flex-shrink-0">
                  Papers published per year in this collection
                </p>

                {analytics.year_distribution.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-10">No year data in this CSV</p>
                ) : (
                  <>
                    <div className="h-44 flex items-end gap-1 flex-shrink-0">
                      {analytics.year_distribution.map(({ year, count }, i) => (
                        <div
                          key={year}
                          className="flex flex-col items-center flex-1 gap-1.5 min-w-0 group/bar h-full justify-end"
                        >
                          <span className="text-[9px] font-semibold text-violet-600 dark:text-violet-400
                                           opacity-0 group-hover/bar:opacity-100 transition-opacity whitespace-nowrap">
                            {count}
                          </span>
                          <motion.div
                            title={`${year}: ${count} paper${count !== 1 ? 's' : ''}`}
                            initial={{ height: 0 }}
                            whileInView={{ height: `${(count / maxYear) * 176}px` }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.12 + i * 0.03, duration: 0.45, ease: 'easeOut' }}
                            className="w-full rounded-t-md bg-gradient-to-t from-violet-600 to-indigo-400
                                       min-h-[4px] cursor-default
                                       group-hover/bar:from-violet-700 group-hover/bar:to-violet-400
                                       transition-colors"
                          />
                          <span className="text-[9px] text-slate-400 truncate w-full text-center">
                            {year.length === 4 ? `'${year.slice(2)}` : year}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 text-right mt-2 flex-shrink-0">Hover bar for count</p>
                  </>
                )}
              </div>
            </motion.div>

            {/* Source distribution + Completeness */}
            <motion.div
              variants={FADE_UP} initial="hidden" whileInView="show"
              viewport={{ once: true }} transition={{ delay: 0.2 }}
            >
              <div className="premium-card p-6 h-[340px] flex flex-col gap-5 overflow-y-auto custom-scrollbar">

                {/* Source */}
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <ChartBarIcon className="w-4 h-4 text-violet-500" />
                    <p className="font-semibold text-slate-800 dark:text-slate-100">Source Distribution</p>
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mb-4">Papers by data provider</p>
                  <div className="space-y-3">
                    {analytics.source_distribution.map(({ source, count }, i) => {
                      const p = pct(count, analytics.total_papers)
                      const grad = source === 'PUBMED'
                        ? 'from-emerald-500 to-teal-500'
                        : 'from-violet-500 to-indigo-500'
                      return (
                        <div key={source}>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full bg-gradient-to-r ${grad}`} />
                              <span className="font-medium text-slate-700 dark:text-slate-200">{source}</span>
                            </div>
                            <span className="text-slate-400">
                              {count.toLocaleString()} papers · {p}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              whileInView={{ width: `${p}%` }}
                              viewport={{ once: true }}
                              transition={{ delay: 0.2 + i * 0.1, duration: 0.55, ease: 'easeOut' }}
                              className={`h-full rounded-full bg-gradient-to-r ${grad}`}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Completeness */}
                <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
                    Data Completeness
                  </p>
                  <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                    {([
                      { label: 'Abstracts',  value: analytics.with_abstract,   color: 'bg-violet-500'  },
                      { label: 'Keywords',   value: analytics.with_keywords,    color: 'bg-indigo-500'  },
                      { label: 'DOI Links',  value: analytics.with_doi,         color: 'bg-emerald-500' },
                      { label: 'Full Text',  value: analytics.with_full_text,   color: 'bg-amber-500'   },
                    ] as const).map(({ label, value, color }) => {
                      const p = pct(value, analytics.total_papers)
                      return (
                        <div key={label}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">{label}</span>
                            <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                              {value} <span className="text-slate-400 font-normal">({p}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              whileInView={{ width: `${p}%` }}
                              viewport={{ once: true }}
                              transition={{ duration: 0.5 }}
                              className={`h-full rounded-full ${color}`}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

              </div>
            </motion.div>
          </div>

          {/* Top keywords + Top authors */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Keywords */}
            <motion.div
              variants={FADE_UP} initial="hidden" whileInView="show"
              viewport={{ once: true }} transition={{ delay: 0.1 }}
            >
              <div className="premium-card p-6 h-[420px] flex flex-col">
                <div className="flex items-center gap-2 mb-0.5 flex-shrink-0">
                  <TagIcon className="w-4 h-4 text-violet-500" />
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Top Keywords</p>
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-4 flex-shrink-0">
                  {analytics.keyword_analysis.from_nlp_report
                    ? `NLP analysis · ${analytics.keyword_analysis.unique_keywords.toLocaleString()} unique terms · ${analytics.keyword_analysis.total_occurrences.toLocaleString()} total occurrences`
                    : `From keyword metadata · ${analytics.keyword_analysis.unique_keywords.toLocaleString()} unique terms`}
                </p>

                {analytics.keyword_analysis.top_keywords.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-10">No keyword data in this collection</p>
                ) : (
                  <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar pr-1 space-y-2.5">
                    {analytics.keyword_analysis.top_keywords.map(({ keyword, count }, i) => (
                      <motion.div
                        key={keyword}
                        initial={{ opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.04 + i * 0.04 }}
                        className="flex items-center gap-3"
                      >
                        <span className="text-[10px] font-bold text-slate-300 dark:text-slate-600 w-4 text-right flex-shrink-0">
                          {i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-200 capitalize truncate">
                              {keyword}
                            </span>
                            <span className="text-[10px] text-slate-400 flex-shrink-0 ml-2 tabular-nums">
                              {count}×
                            </span>
                          </div>
                          <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              whileInView={{ width: `${Math.round((count / maxKw) * 100)}%` }}
                              viewport={{ once: true }}
                              transition={{ delay: 0.08 + i * 0.04, duration: 0.4 }}
                              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                            />
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>

            {/* Authors */}
            <motion.div
              variants={FADE_UP} initial="hidden" whileInView="show"
              viewport={{ once: true }} transition={{ delay: 0.2 }}
            >
              <div className="premium-card p-6 h-[420px] flex flex-col">
                <div className="flex items-center gap-2 mb-0.5 flex-shrink-0">
                  <UserGroupIcon className="w-4 h-4 text-violet-500" />
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Most Prolific Authors</p>
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-4 flex-shrink-0">
                  Authors appearing most in this result set
                </p>

                {analytics.top_authors.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-10">No author metadata in this CSV</p>
                ) : (
                  <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar pr-1 space-y-1.5">
                    {analytics.top_authors.map(({ author, count }, i) => (
                      <motion.div
                        key={author}
                        initial={{ opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.05 + i * 0.04 }}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl
                                   bg-slate-50 dark:bg-slate-800/60
                                   hover:bg-violet-50 dark:hover:bg-violet-900/20 transition-colors"
                      >
                        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600
                                        flex items-center justify-center flex-shrink-0
                                        text-[9px] font-bold text-white">
                          {i + 1}
                        </div>
                        <span className="flex-1 text-sm text-slate-700 dark:text-slate-200 truncate">
                          {author}
                        </span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0
                                         bg-violet-100 dark:bg-violet-900/30
                                         text-violet-700 dark:text-violet-400">
                          {count} paper{count !== 1 ? 's' : ''}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          {/* Keyword-Paper Explorer */}
          {analytics.keyword_paper_map.length > 0 && (
            <motion.div
              variants={FADE_UP} initial="hidden" whileInView="show"
              viewport={{ once: true }} transition={{ delay: 0.1 }}
            >
              <div className="premium-card p-6 h-[520px] flex flex-col">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4 flex-shrink-0">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <MagnifyingGlassIcon className="w-4 h-4 text-violet-500" />
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        Keyword–Paper Explorer
                      </p>
                    </div>
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      {analytics.has_paper_map
                        ? 'Cross-reference from NLP analysis — click any keyword to see which papers contain it'
                        : 'Built from paper keyword metadata — click any keyword to see which papers contain it'}
                    </p>
                  </div>
                  {/* Search bar */}
                  <div className="relative w-full sm:w-56">
                    <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                    <Input
                      placeholder="Filter keywords…"
                      value={kwSearch}
                      onChange={e => setKwSearch(e.target.value)}
                      className="pl-9 h-8 text-xs"
                    />
                    {kwSearch && (
                      <button
                        onClick={() => setKwSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <XMarkIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Keyword rows */}
                <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar pr-1 space-y-2">
                  {filteredKwMap.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-6">
                      No keywords match "{kwSearch}"
                    </p>
                  ) : (
                    filteredKwMap.map((entry, i) => {
                      const isOpen = expandedKw === entry.keyword
                      return (
                        <motion.div
                          key={entry.keyword}
                          initial={{ opacity: 0, y: 6 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true }}
                          transition={{ delay: Math.min(i * 0.03, 0.3) }}
                          className="rounded-xl border border-slate-200 dark:border-slate-700
                                     bg-white dark:bg-slate-900 overflow-hidden"
                        >
                          {/* Keyword header row */}
                          <button
                            onClick={() => setExpandedKw(isOpen ? null : entry.keyword)}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left
                                       hover:bg-violet-50 dark:hover:bg-violet-900/10 transition-colors"
                          >
                            <span className="flex-1 text-sm font-medium text-slate-800 dark:text-slate-100 capitalize">
                              {entry.keyword}
                            </span>
                            <span className="text-xs text-slate-400 flex-shrink-0 tabular-nums">
                              {entry.total_count} occurrence{entry.total_count !== 1 ? 's' : ''}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0
                                             bg-violet-100 dark:bg-violet-900/30
                                             text-violet-700 dark:text-violet-400">
                              {entry.paper_count} paper{entry.paper_count !== 1 ? 's' : ''}
                            </span>
                            <motion.span
                              animate={{ rotate: isOpen ? 180 : 0 }}
                              transition={{ duration: 0.2 }}
                              className="flex-shrink-0 text-slate-400"
                            >
                              <ChevronDownIcon className="w-4 h-4" />
                            </motion.span>
                          </button>

                          {/* Expanded paper list */}
                          <AnimatePresence initial={false}>
                            {isOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.25, ease: 'easeInOut' }}
                                className="overflow-hidden"
                              >
                                <div className="divide-y divide-slate-100 dark:divide-slate-800
                                                border-t border-slate-100 dark:border-slate-800
                                                bg-slate-50 dark:bg-slate-800/40 px-4 py-2">
                                  {entry.papers.map((paper, pi) => (
                                    <div key={pi} className="py-2.5 flex items-start gap-3">
                                      <span className="text-[10px] text-slate-400 font-bold mt-0.5 w-4 flex-shrink-0 text-right">
                                        {pi + 1}
                                      </span>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-snug">
                                          {paper.title || '—'}
                                        </p>
                                        <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-400">
                                          {paper.year && <span>{paper.year}</span>}
                                          {paper.source && (
                                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                              paper.source.toUpperCase() === 'PUBMED'
                                                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                                                : 'bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-400'
                                            }`}>
                                              {paper.source}
                                            </span>
                                          )}
                                          {paper.doi && (
                                            <a
                                              href={`https://doi.org/${paper.doi}`}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={e => e.stopPropagation()}
                                              className="flex items-center gap-0.5 text-violet-500 hover:text-violet-700
                                                         dark:text-violet-400 dark:hover:text-violet-300 transition-colors"
                                            >
                                              <LinkIcon className="w-3 h-3" />
                                              DOI
                                              <ArrowTopRightOnSquareIcon className="w-2.5 h-2.5" />
                                            </a>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                  {entry.paper_count > entry.papers.length && (
                                    <p className="py-2 text-[10px] text-slate-400 text-center">
                                      + {entry.paper_count - entry.papers.length} more paper{entry.paper_count - entry.papers.length !== 1 ? 's' : ''}
                                    </p>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      )
                    })
                  )}
                </div>
              </div>
            </motion.div>
          )}

        </>
      )}

      {/* Sessions list — always shown */}
      {filesList.length > 0 && (
        <motion.div
          variants={FADE_UP} initial="hidden" whileInView="show"
          viewport={{ once: true }} transition={{ delay: 0.1 }}
        >
          <div className="premium-card p-6">
            <div className="flex items-center gap-2 mb-0.5">
              <FolderOpenIcon className="w-4 h-4 text-violet-500" />
              <p className="font-semibold text-slate-800 dark:text-slate-100">All Research Collections</p>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-4">
              {filesList.length} saved CSV file{filesList.length !== 1 ? 's' : ''} — click to analyze
            </p>
            <div className="max-h-[220px] overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800">
              {filesList.map((file, i) => {
                const isCurrent = file.filename === selectedFile
                const kb   = (file.size / 1024).toFixed(1)
                const date = new Date(Number(file.created_at) * 1000).toLocaleDateString(undefined, {
                  month: 'short', day: 'numeric', year: 'numeric',
                })
                return (
                  <motion.button
                    key={file.filename}
                    initial={{ opacity: 0, x: -6 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.03 + i * 0.04 }}
                    onClick={() => setSelectedFile(file.filename)}
                    className="w-full flex items-center gap-3 py-3 text-left
                               hover:bg-violet-50 dark:hover:bg-violet-900/10 rounded-lg px-2 -mx-2
                               transition-colors"
                  >
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      isCurrent ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                    }`} />
                    <span className={`flex-1 text-sm truncate font-medium ${
                      isCurrent
                        ? 'text-violet-600 dark:text-violet-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}>
                      {file.filename}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full flex-shrink-0
                                       bg-emerald-100 dark:bg-emerald-900/30
                                       text-emerald-700 dark:text-emerald-400 font-medium">
                        Analyzing
                      </span>
                    )}
                    <span className="text-xs text-slate-400 flex-shrink-0">{kb} KB</span>
                    <span className="text-xs text-slate-400 flex-shrink-0 hidden sm:block">{date}</span>
                  </motion.button>
                )
              })}
            </div>
          </div>
        </motion.div>
      )}

    </div>
  )
}

/* ── MetricCard ────────────────────────────────────────────────────── */
interface MetricCardProps {
  title:    string
  value:    string
  sub:      string
  icon:     ComponentType<{ className?: string }>
  gradient: string
}

function MetricCard({ title, value, sub, icon: Icon, gradient }: MetricCardProps) {
  return (
    <motion.div variants={FADE_UP}>
      <div className="premium-card hover-lift p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{title}</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 leading-snug">{sub}</p>
          </div>
          <div className={`flex-shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br ${gradient}
                           flex items-center justify-center shadow-sm`}>
            <Icon className="w-5 h-5 text-white" />
          </div>
        </div>
      </div>
    </motion.div>
  )
}
