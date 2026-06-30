import { createContext, useContext, useState, ReactNode } from 'react'
import type { Paper, SearchFilters } from '@/types'

interface SearchState {
  query:               string
  setQuery:            (v: string) => void
  allResults:          Paper[]
  setAllResults:       (v: Paper[]) => void
  displayedResults:    Paper[]
  setDisplayedResults: (v: Paper[]) => void
  filters:             SearchFilters
  setFilters:          (v: SearchFilters | ((prev: SearchFilters) => SearchFilters)) => void
  currentPage:         number
  setCurrentPage:      (v: number | ((prev: number) => number)) => void
  totalResults:        number
  setTotalResults:     (v: number) => void
  totalPages:          number
  setTotalPages:       (v: number) => void
  perPage:             number
  setPerPage:          (v: number) => void
  csvFilename:         string
  setCsvFilename:      (v: string) => void
}

const SearchContext = createContext<SearchState | null>(null)

export function SearchProvider({ children }: { children: ReactNode }) {
  const [query,            setQuery]            = useState('')
  const [allResults,       setAllResults]       = useState<Paper[]>([])
  const [displayedResults, setDisplayedResults] = useState<Paper[]>([])
  const [filters,          setFilters]          = useState<SearchFilters>({ source: 'core', maxResults: 100 })
  const [currentPage,      setCurrentPage]      = useState(1)
  const [totalResults,     setTotalResults]     = useState(0)
  const [totalPages,       setTotalPages]       = useState(0)
  const [perPage,          setPerPage]          = useState(10)
  const [csvFilename,      setCsvFilename]      = useState('')

  return (
    <SearchContext.Provider value={{
      query,            setQuery,
      allResults,       setAllResults,
      displayedResults, setDisplayedResults,
      filters,          setFilters,
      currentPage,      setCurrentPage,
      totalResults,     setTotalResults,
      totalPages,       setTotalPages,
      perPage,          setPerPage,
      csvFilename,      setCsvFilename,
    }}>
      {children}
    </SearchContext.Provider>
  )
}

export function useSearchContext(): SearchState {
  const ctx = useContext(SearchContext)
  if (!ctx) throw new Error('useSearchContext must be used within SearchProvider')
  return ctx
}
