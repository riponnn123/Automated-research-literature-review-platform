import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  MagnifyingGlassIcon,
  DocumentArrowDownIcon,
  CpuChipIcon,
  CalendarIcon,
  TagIcon,
  LinkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowTopRightOnSquareIcon,
  XMarkIcon,
  BookOpenIcon,
  SparklesIcon,
  BeakerIcon,
} from '@heroicons/react/24/outline'
import type { Paper } from '@/types'
import { searchApi, filesApi, embeddingsApi, type SearchRequest, type SearchProgress } from '@/services/api'
import { useSearchContext } from '@/contexts/SearchContext'

const EXAMPLE_QUERIES = [
  'cancer immunotherapy',
  'quantum computing applications',
  'CRISPR gene editing',
  'COVID-19 mRNA vaccines',
  'deep learning NLP',
  'Alzheimer disease biomarkers',
]

const SOURCES = [
  { value: 'core',   label: 'CORE'   },
  { value: 'pubmed', label: 'PubMed' },
]

const RESULT_COUNTS = [25, 50, 100]

const PROGRESS_STEPS = ['Init', 'Query API', 'Process', 'Save', 'Done']

/* ── Page ─────────────────────────────────────────────────────────── */
export function SearchPage() {
  const {
    query,            setQuery,
    allResults,       setAllResults,
    displayedResults, setDisplayedResults,
    filters,          setFilters,
    currentPage,      setCurrentPage,
    totalResults,     setTotalResults,
    totalPages,       setTotalPages,
    perPage,          setPerPage,
    csvFilename,      setCsvFilename,
  } = useSearchContext()

  const [isLoading, setIsLoading]           = useState(false)
  const [searchProgress, setSearchProgress] = useState<SearchProgress | null>(null)
  const [error, setError]                   = useState<string>('')
  const [showCustomMax, setShowCustomMax]   = useState(false)
  const [customMaxInput, setCustomMaxInput] = useState('')

  /* ── Pagination ────────────────────────────────────────────────── */
  useEffect(() => {
    if (allResults.length === 0) return
    const start = (currentPage - 1) * perPage
    setDisplayedResults(allResults.slice(start, start + perPage))
    const pages = Math.ceil(allResults.length / perPage)
    setTotalPages(pages)
    if (currentPage > pages && pages > 0) setCurrentPage(pages)
  }, [allResults, currentPage, perPage])

  /* ── Progress polling ──────────────────────────────────────────── */
  useEffect(() => {
    if (!isLoading) return
    const id = setInterval(async () => {
      try {
        const p = await searchApi.getProgress()
        setSearchProgress(p)
        if (p.status === 'completed' || p.status === 'error') {
          setIsLoading(false)
          clearInterval(id)
        }
      } catch { /* ignore */ }
    }, 800)
    return () => clearInterval(id)
  }, [isLoading])

  /* ── Search ────────────────────────────────────────────────────── */
  const handleSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim()
    if (!q) return
    if (overrideQuery) setQuery(overrideQuery)
    setIsLoading(true)
    setError('')
    setAllResults([])
    setDisplayedResults([])
    setCurrentPage(1)
    setSearchProgress(null)
    try {
      const req: SearchRequest = {
        query: q,
        page: 1,
        per_page: filters.maxResults || 100,
        max_results: filters.maxResults || 100,
        search_source: filters.source,
        ...(filters.startYear && { start_year: filters.startYear }),
        ...(filters.endYear   && { end_year:   filters.endYear }),
      }
      const res = await searchApi.search(req)
      setAllResults(res.results)
      setCsvFilename(res.csv_filename)
      setTotalResults(res.results.length)
      setTotalPages(Math.ceil(res.results.length / perPage))
      setDisplayedResults(res.results.slice(0, perPage))
    } catch (err: any) {
      setError(err.error || err.detail || 'An error occurred during search')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDownload = async () => {
    if (!csvFilename) return
    try {
      const blob = await filesApi.download(csvFilename)
      const url  = URL.createObjectURL(blob)
      const a    = Object.assign(document.createElement('a'), { href: url, download: csvFilename })
      document.body.appendChild(a); a.click()
      URL.revokeObjectURL(url); a.remove()
    } catch (err: any) { setError(err.error || 'Failed to download') }
  }

  const handleCreateEmbeddings = async () => {
    if (!csvFilename) return
    try {
      await embeddingsApi.create(csvFilename)
      alert(`Embeddings creation started for ${csvFilename}.`)
    } catch (err: any) { setError(err.error || 'Failed to create embeddings') }
  }

  const hasActiveFilters = filters.startYear || filters.endYear

  return (
    <div className="space-y-6 pb-8">

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        className="text-center pt-2"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full
                        bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800
                        shadow-sm text-xs font-medium mb-4">
          <SparklesIcon className="w-3.5 h-3.5 text-violet-500" />
          <span className="text-slate-500 dark:text-slate-400">
            PubMed · CORE · Auto spell-correct · Relevance ranked
          </span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold gradient-text mb-3">
          Search Research Papers
        </h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
          Access millions of peer-reviewed papers across medicine, science, and technology.
        </p>
      </motion.div>

      {/* ── Command Center ────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
      >
        {/* Gradient-border wrapper */}
        <div className="relative rounded-2xl p-px
                        bg-gradient-to-br from-violet-400/30 via-indigo-400/20 to-blue-400/30
                        shadow-xl shadow-violet-500/5">
          <div className="rounded-[15px] bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">

            {/* Search bar */}
            <div className="flex gap-2 sm:gap-3">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5
                                                text-slate-400 pointer-events-none z-10" />
                <Input
                  placeholder="e.g. cancer diagnosis using machine learning…"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSearch()}
                  className="pl-11 h-12 text-base rounded-xl border-slate-200 dark:border-slate-700
                             search-input-glow focus-visible:ring-0"
                />
              </div>
              <Button
                onClick={() => handleSearch()}
                disabled={isLoading || !query.trim()}
                variant="premium"
                size="lg"
                className="h-12 rounded-xl px-5 sm:px-7 shrink-0 gap-2 font-semibold"
              >
                {isLoading ? (
                  <>
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
                      className="inline-block w-4 h-4 rounded-full border-2 border-white/40 border-t-white"
                    />
                    <span className="hidden sm:inline">Searching…</span>
                  </>
                ) : (
                  <>
                    <MagnifyingGlassIcon className="w-4 h-4" />
                    <span className="hidden sm:inline">Search</span>
                  </>
                )}
              </Button>
            </div>

            {/* Always-visible filters */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3
                            pt-4 border-t border-slate-100 dark:border-slate-800">

              {/* Source toggle */}
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0">Source</span>
                <div className="flex rounded-xl border border-slate-200 dark:border-slate-700
                                bg-slate-50 dark:bg-slate-800/50 p-1 gap-1">
                  {SOURCES.map(s => (
                    <button
                      key={s.value}
                      onClick={() => setFilters(f => ({ ...f, source: s.value as any }))}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200
                                  ${filters.source === s.value
                                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-500/20'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Year range */}
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <Input
                  type="number" placeholder="From"
                  value={filters.startYear || ''}
                  onChange={e => setFilters(f => ({ ...f, startYear: parseInt(e.target.value) || undefined }))}
                  className="h-8 w-20 text-xs rounded-lg text-center"
                />
                <span className="text-slate-400 text-xs">—</span>
                <Input
                  type="number" placeholder="To"
                  value={filters.endYear || ''}
                  onChange={e => setFilters(f => ({ ...f, endYear: parseInt(e.target.value) || undefined }))}
                  className="h-8 w-20 text-xs rounded-lg text-center"
                />
              </div>

              {/* Max results */}
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0">Max</span>
                <div className="flex rounded-xl border border-slate-200 dark:border-slate-700
                                bg-slate-50 dark:bg-slate-800/50 p-1 gap-1">
                  {RESULT_COUNTS.map(n => (
                    <button
                      key={n}
                      onClick={() => { setFilters(f => ({ ...f, maxResults: n })); setShowCustomMax(false) }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200
                                  ${filters.maxResults === n && !showCustomMax
                                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-500/20'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                    >
                      {n}
                    </button>
                  ))}
                  {/* Custom pill */}
                  <button
                    onClick={() => {
                      setShowCustomMax(v => !v)
                      setCustomMaxInput(
                        !showCustomMax && !RESULT_COUNTS.includes(filters.maxResults ?? 0)
                          ? String(filters.maxResults ?? '')
                          : ''
                      )
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200
                                ${showCustomMax || (!RESULT_COUNTS.includes(filters.maxResults ?? 0) && (filters.maxResults ?? 0) > 0)
                                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-500/20'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                  >
                    Custom
                  </button>
                </div>

                {/* Custom number input — slides in when Custom is active */}
                <AnimatePresence>
                  {showCustomMax && (
                    <motion.div
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: 'auto' }}
                      exit={{ opacity: 0, width: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <input
                        type="number"
                        min={1}
                        placeholder="e.g. 250"
                        value={customMaxInput}
                        onChange={e => setCustomMaxInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            const n = parseInt(customMaxInput)
                            if (n > 0) { setFilters(f => ({ ...f, maxResults: n })); setShowCustomMax(false) }
                          }
                          if (e.key === 'Escape') setShowCustomMax(false)
                        }}
                        onBlur={() => {
                          const n = parseInt(customMaxInput)
                          if (n > 0) setFilters(f => ({ ...f, maxResults: n }))
                          setShowCustomMax(false)
                        }}
                        autoFocus
                        className="h-8 w-20 text-xs rounded-lg border border-violet-300 dark:border-violet-700
                                   bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200
                                   px-2 text-center
                                   focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Show current custom value when input is closed */}
                {!showCustomMax && !RESULT_COUNTS.includes(filters.maxResults ?? 0) && (filters.maxResults ?? 0) > 0 && (
                  <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                    {filters.maxResults}
                  </span>
                )}
              </div>

              {/* Active filter chips */}
              <div className="flex items-center gap-2 flex-wrap">
                {hasActiveFilters && (
                  <button
                    onClick={() => setFilters(f => ({ ...f, startYear: undefined, endYear: undefined }))}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs
                               bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-400
                               border border-violet-200 dark:border-violet-800/50 hover:opacity-80 transition-opacity"
                  >
                    Clear years
                    <XMarkIcon className="w-3 h-3" />
                  </button>
                )}
                {totalResults > 0 && (
                  <span className="ml-auto text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    {totalResults} papers · p.{currentPage}/{totalPages}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Error ──────────────────────────────────────────────────── */}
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
            <button onClick={() => setError('')} className="ml-auto opacity-60 hover:opacity-100">
              <XMarkIcon className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Progress ───────────────────────────────────────────────── */}
      <AnimatePresence>
        {isLoading && searchProgress && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-4">
                {PROGRESS_STEPS.map((s, i) => {
                  const done   = (searchProgress.stage ?? 0) > i
                  const active = (searchProgress.stage ?? 0) === i
                  return (
                    <div key={s} className="flex flex-col items-center gap-1 flex-1">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center
                                       text-[11px] font-bold transition-all duration-300
                                       ${done   ? 'bg-emerald-500 text-white'
                                                : active ? 'bg-gradient-to-br from-violet-600 to-indigo-600 text-white ring-4 ring-violet-200 dark:ring-violet-900/50'
                                                         : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                        {done ? '✓' : i + 1}
                      </div>
                      <span className={`text-[10px] hidden sm:block font-medium
                                        ${active ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400'}`}>
                        {s}
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-3">
                <motion.div
                  className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full"
                  initial={{ width: '0%' }}
                  animate={{ width: `${searchProgress.progress ?? 0}%` }}
                  transition={{ duration: 0.4 }}
                />
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <div className="w-3.5 h-3.5 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
                <span>{searchProgress.message}</span>
                <span className="ml-auto text-xs font-semibold text-violet-600 dark:text-violet-400">
                  {searchProgress.progress ?? 0}%
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Skeleton loading ──────────────────────────────────────── */}
      <AnimatePresence>
        {isLoading && allResults.length === 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07 }}
                className="premium-card p-5"
              >
                <div className="flex gap-4">
                  <div className="skeleton w-8 h-8 rounded-xl flex-shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div className="skeleton h-4 w-4/5" />
                    <div className="flex gap-3">
                      <div className="skeleton h-3 w-24" />
                      <div className="skeleton h-3 w-16" />
                      <div className="skeleton h-3 w-12" />
                    </div>
                    <div className="skeleton h-3 w-full" />
                    <div className="skeleton h-3 w-5/6" />
                    <div className="flex gap-2">
                      <div className="skeleton h-5 w-16 rounded-full" />
                      <div className="skeleton h-5 w-20 rounded-full" />
                      <div className="skeleton h-5 w-14 rounded-full" />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Results ────────────────────────────────────────────────── */}
      {displayedResults.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">Results</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium
                               bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300">
                {totalResults} papers
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium
                               bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                {filters.source === 'core' ? 'CORE' : 'PubMed'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleDownload}
                      disabled={!csvFilename} className="gap-1.5 h-8 text-xs">
                <DocumentArrowDownIcon className="w-3.5 h-3.5" />
                Export CSV
              </Button>
              <Button variant="outline" size="sm" onClick={handleCreateEmbeddings}
                      disabled={!csvFilename} className="gap-1.5 h-8 text-xs">
                <CpuChipIcon className="w-3.5 h-3.5" />
                Embed for AI
              </Button>
            </div>
          </div>

          {/* Cards */}
          <div className="space-y-2.5">
            {displayedResults.map((paper, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
              >
                <PaperCard paper={paper} index={(currentPage - 1) * perPage + idx + 1} />
              </motion.div>
            ))}
          </div>

          {/* Pagination + Per-page */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Per page</span>
              <div className="flex rounded-xl border border-slate-200 dark:border-slate-700
                              bg-slate-50 dark:bg-slate-800/50 p-0.5 gap-0.5">
                {[5, 10, 20, 50].map(n => (
                  <button
                    key={n}
                    onClick={() => { setPerPage(n); setCurrentPage(1) }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all
                                ${perPage === n
                                  ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="h-8 w-8 p-0 rounded-xl">
                  <ChevronLeftIcon className="w-4 h-4" />
                </Button>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                  const start = Math.max(1, Math.min(currentPage - 3, totalPages - 6))
                  const pg = start + i
                  if (pg > totalPages) return null
                  return (
                    <Button key={pg} size="sm"
                      variant={currentPage === pg ? 'premium' : 'outline'}
                      onClick={() => setCurrentPage(pg)}
                      className="h-8 w-8 p-0 rounded-xl text-xs">
                      {pg}
                    </Button>
                  )
                })}
                <Button variant="outline" size="sm"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="h-8 w-8 p-0 rounded-xl">
                  <ChevronRightIcon className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ── Initial state (no search yet) ────────────────────────── */}
      {!isLoading && allResults.length === 0 && !query && (
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-center py-12"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100
                          dark:from-violet-900/30 dark:to-indigo-900/30
                          flex items-center justify-center mx-auto mb-5
                          border border-violet-200/60 dark:border-violet-700/30">
            <BeakerIcon className="w-8 h-8 text-violet-500" />
          </div>
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
            Start your research
          </h3>
          <p className="text-sm text-slate-400 dark:text-slate-500 mb-6">
            Try one of these popular topics to get started
          </p>
          <div className="flex flex-wrap gap-2 justify-center max-w-lg mx-auto">
            {EXAMPLE_QUERIES.map(q => (
              <motion.button
                key={q}
                onClick={() => handleSearch(q)}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                className="px-3.5 py-1.5 rounded-full text-sm
                           border border-slate-200 dark:border-slate-700
                           bg-white dark:bg-slate-900
                           text-slate-600 dark:text-slate-300
                           hover:border-violet-300 dark:hover:border-violet-700
                           hover:text-violet-600 dark:hover:text-violet-400
                           hover:bg-violet-50/50 dark:hover:bg-violet-900/20
                           transition-all duration-150 shadow-sm"
              >
                {q}
              </motion.button>
            ))}
          </div>
        </motion.div>
      )}

      {/* ── Empty state (searched, no results) ───────────────────── */}
      {!isLoading && allResults.length === 0 && query && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-14">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800
                          flex items-center justify-center mx-auto mb-4">
            <BookOpenIcon className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
            No papers found
          </h3>
          <p className="text-sm text-slate-400 dark:text-slate-500 mb-4">
            Try rephrasing your query, widening the year range, or switching between CORE and PubMed.
          </p>
          <Button variant="outline" size="sm" onClick={() => setQuery('')} className="gap-1.5">
            <XMarkIcon className="w-3.5 h-3.5" />
            Clear search
          </Button>
        </motion.div>
      )}

    </div>
  )
}

/* ── PaperCard ─────────────────────────────────────────────────────── */
function PaperCard({ paper, index }: { paper: Paper; index: number }) {
  const [expanded, setExpanded] = useState(false)

  const sourceColor =
    paper.source?.toLowerCase() === 'pubmed'
      ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40'
      : 'bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-800/40'

  return (
    <div className="group relative flex gap-3 rounded-2xl
                    border border-slate-200 dark:border-slate-800
                    bg-white dark:bg-slate-900
                    hover:border-violet-200 dark:hover:border-violet-800/60
                    hover:shadow-md hover:shadow-violet-500/6
                    transition-all duration-200 overflow-hidden p-4 sm:p-5">

      {/* Left accent bar — appears on hover */}
      <div className="absolute left-0 top-0 bottom-0 w-[3px]
                      bg-gradient-to-b from-violet-500 to-indigo-500
                      opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

      {/* Index badge */}
      <div className="flex-shrink-0 w-8 h-8 rounded-xl mt-0.5
                      bg-gradient-to-br from-slate-100 to-slate-50
                      dark:from-slate-800 dark:to-slate-800/50
                      border border-slate-200 dark:border-slate-700
                      group-hover:from-violet-50 group-hover:to-indigo-50
                      dark:group-hover:from-violet-900/30 dark:group-hover:to-indigo-900/30
                      group-hover:border-violet-200 dark:group-hover:border-violet-800/40
                      flex items-center justify-center
                      text-xs font-bold text-slate-400 dark:text-slate-500
                      group-hover:text-violet-500 dark:group-hover:text-violet-400
                      transition-all duration-200">
        {index}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">

        {/* Title + source + link */}
        <div className="flex items-start gap-2 mb-2">
          <h3 className="flex-1 text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug
                         group-hover:text-violet-700 dark:group-hover:text-violet-300 transition-colors">
            {paper.title}
          </h3>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {paper.source && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${sourceColor}`}>
                {paper.source}
              </span>
            )}
            {paper.download_url && (
              <a href={paper.download_url} target="_blank" rel="noopener noreferrer"
                 title="Open paper"
                 className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600
                            hover:text-violet-500 dark:hover:text-violet-400
                            hover:bg-violet-50 dark:hover:bg-violet-900/20 transition-all">
                <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Meta row */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 dark:text-slate-500 mb-2.5">
          {paper.authors && paper.authors.length > 0 && (
            <span className="font-medium text-slate-500 dark:text-slate-400">
              {paper.authors.slice(0, 2).join(', ')}
              {paper.authors.length > 2 && ` +${paper.authors.length - 2} more`}
            </span>
          )}
          {paper.year && (
            <span className="flex items-center gap-1">
              <CalendarIcon className="w-3 h-3" />{paper.year}
            </span>
          )}
          {paper.doi && (
            <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noopener noreferrer"
               className="flex items-center gap-1 truncate max-w-[180px]
                          hover:text-violet-500 dark:hover:text-violet-400 transition-colors">
              <LinkIcon className="w-3 h-3 shrink-0" />
              <span className="truncate">{paper.doi}</span>
            </a>
          )}
        </div>

        {/* Abstract */}
        {paper.abstract && (
          <>
            <p className={`text-xs text-slate-500 dark:text-slate-400 leading-relaxed
                           ${expanded ? '' : 'line-clamp-2'}`}>
              {paper.abstract}
            </p>
            {paper.abstract.length > 180 && (
              <button
                onClick={() => setExpanded(v => !v)}
                className="text-[11px] font-medium text-violet-500 dark:text-violet-400
                           hover:text-violet-700 dark:hover:text-violet-300
                           mt-1 mb-2 transition-colors"
              >
                {expanded ? '↑ Show less' : '↓ Read more'}
              </button>
            )}
          </>
        )}

        {/* Keywords */}
        {paper.keywords && paper.keywords.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap mt-2">
            <TagIcon className="w-3 h-3 text-slate-300 dark:text-slate-600 shrink-0" />
            {paper.keywords.slice(0, 5).map((kw, i) => (
              <span key={i}
                className="px-2 py-0.5 rounded-full text-[10px] font-medium
                           bg-slate-100 dark:bg-slate-800
                           text-slate-500 dark:text-slate-400
                           border border-slate-200 dark:border-slate-700
                           group-hover:bg-violet-50 dark:group-hover:bg-violet-900/20
                           group-hover:border-violet-200 dark:group-hover:border-violet-800/30
                           group-hover:text-violet-600 dark:group-hover:text-violet-400
                           transition-all duration-200">
                {kw}
              </span>
            ))}
            {paper.keywords.length > 5 && (
              <span className="text-[10px] text-slate-400">+{paper.keywords.length - 5}</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
