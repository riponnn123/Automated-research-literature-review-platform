import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  MagnifyingGlassIcon,
  AdjustmentsHorizontalIcon,
  DocumentArrowDownIcon,
  EyeIcon,
  CalendarIcon,
  TagIcon,
  LinkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CpuChipIcon,
} from '@heroicons/react/24/outline'
import type { Paper, SearchFilters } from '@/types'
import { searchApi, filesApi, embeddingsApi, type SearchRequest, type SearchProgress } from '@/services/api'

export function SearchPage() {
  const [query, setQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [allResults, setAllResults] = useState<Paper[]>([]) // Store all fetched results
  const [displayedResults, setDisplayedResults] = useState<Paper[]>([]) // Results shown on current page
  const [showFilters, setShowFilters] = useState(false)
  const [csvFilename, setCsvFilename] = useState<string>('')
  const [searchProgress, setSearchProgress] = useState<SearchProgress | null>(null)
  const [error, setError] = useState<string>('')
  const [filters, setFilters] = useState<SearchFilters>({
    source: 'pubmed',
    maxResults: 100,
  })

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [totalResults, setTotalResults] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [perPage, setPerPage] = useState(10)

  // PDF download state
  const [isDownloadingPDFs, setIsDownloadingPDFs] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)

  // Update displayed results when page or perPage changes
  useEffect(() => {
    if (allResults.length > 0) {
      const startIdx = (currentPage - 1) * perPage
      const endIdx = Math.min(startIdx + perPage, allResults.length)
      setDisplayedResults(allResults.slice(startIdx, endIdx))

      // Recalculate total pages
      const newTotalPages = Math.ceil(allResults.length / perPage)
      setTotalPages(newTotalPages)

      // If current page is beyond new total pages, go to last page
      if (currentPage > newTotalPages && newTotalPages > 0) {
        setCurrentPage(newTotalPages)
      }
    }
  }, [allResults, currentPage, perPage])

  // Poll for search progress
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (isLoading) {
      interval = setInterval(async () => {
        try {
          const progress = await searchApi.getProgress()
          setSearchProgress(progress)
          if (progress.status === 'completed' || progress.status === 'error') {
            setIsLoading(false)
            clearInterval(interval)
          }
        } catch (err) {
          console.error('Error fetching progress:', err)
        }
      }, 1000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [isLoading])

  const handleSearch = async () => {
    if (!query.trim()) return

    setIsLoading(true)
    setError('')
    setAllResults([])
    setDisplayedResults([])
    setCurrentPage(1)
    setSearchProgress(null)

    try {
      const searchRequest: SearchRequest = {
        query: query.trim(),
        page: 1,
        per_page: filters.maxResults || 100, // Fetch all results at once
        max_results: filters.maxResults || 100,
        search_source: filters.source,
        ...(filters.startYear && { start_year: filters.startYear }),
        ...(filters.endYear && { end_year: filters.endYear }),
      }

      const response = await searchApi.search(searchRequest)

      // Store all results for client-side pagination
      setAllResults(response.results)
      setCsvFilename(response.csv_filename)
      // Use actual length of results received, not backend's total_results
      setTotalResults(response.results.length)

      // Calculate pagination based on current perPage setting
      const newTotalPages = Math.ceil(response.results.length / perPage)
      setTotalPages(newTotalPages)

      // Set first page of results
      const firstPageResults = response.results.slice(0, perPage)
      setDisplayedResults(firstPageResults)

      setIsLoading(false)
    } catch (err: any) {
      setError(err.error || 'An error occurred during search')
      setIsLoading(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch()
    }
  }

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages && page !== currentPage) {
      setCurrentPage(page)
      // The useEffect will handle updating displayedResults
    }
  }

  const handleDownload = async () => {
    if (!csvFilename) return

    try {
      const blob = await filesApi.download(csvFilename)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = csvFilename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (err: any) {
      setError(err.error || 'Failed to download file')
    }
  }

  const handleCreateEmbeddings = async () => {
    if (!csvFilename) return

    try {
      setError('')
      const response = await embeddingsApi.create(csvFilename)
      // Show success message or redirect to chat
      alert(`Embeddings creation started for ${csvFilename}. You can now use the chat feature!`)
    } catch (err: any) {
      setError(err.error || 'Failed to create embeddings')
    }
  }

  const handleDownloadAllPDFs = async () => {
    if (!allResults.length) return

    setIsDownloadingPDFs(true)
    setDownloadProgress(0)
    setError('')

    try {
      let successCount = 0
      let failCount = 0

      for (let i = 0; i < allResults.length; i++) {
        const paper = allResults[i]
        setDownloadProgress(i + 1)

        try {
          if (paper.download_url) {
            // Create a safe filename from the paper title
            const safeTitle = paper.title
              .replace(/[^a-zA-Z0-9\s\-_]/g, '') // Remove special characters
              .replace(/\s+/g, '_') // Replace spaces with underscores
              .substring(0, 100) // Limit length

            const filename = `${safeTitle}_${paper.year || 'unknown'}.pdf`

            // Try to download the PDF
            const response = await fetch(paper.download_url, {
              method: 'GET',
              mode: 'cors',
            })

            if (response.ok) {
              const blob = await response.blob()

              // Check if it's actually a PDF
              if (blob.type === 'application/pdf' || paper.download_url.toLowerCase().includes('.pdf')) {
                const url = window.URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = filename
                document.body.appendChild(a)
                a.click()
                window.URL.revokeObjectURL(url)
                document.body.removeChild(a)
                successCount++
              } else {
                // If not a direct PDF, open in new tab
                window.open(paper.download_url, '_blank')
                successCount++
              }
            } else {
              failCount++
            }
          } else {
            failCount++
          }

          // Add a small delay to avoid overwhelming the browser
          if (i < allResults.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500))
          }

        } catch (err) {
          console.error(`Failed to download paper: ${paper.title}`, err)
          failCount++
        }
      }

      // Show completion message
      if (successCount > 0) {
        alert(`Download completed! Successfully processed ${successCount} papers. ${failCount > 0 ? `${failCount} papers could not be downloaded.` : ''}`)
      } else {
        setError('No PDFs could be downloaded. The papers may not have direct PDF links available.')
      }

    } catch (err: any) {
      setError('Failed to download PDFs: ' + (err.message || 'Unknown error'))
    } finally {
      setIsDownloadingPDFs(false)
      setDownloadProgress(0)
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="text-4xl font-bold gradient-text mb-4">
          Search Research Papers
        </h1>
        <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
          Discover millions of research papers from PubMed and other academic databases.
        </p>
      </motion.div>

      {/* Search Interface */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card className="max-w-4xl mx-auto">
          <CardContent className="p-6">
            <div className="flex flex-col space-y-4">
              {/* Search Bar */}
              <div className="flex space-x-4">
                <div className="flex-1 relative">
                  <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <Input
                    placeholder="Enter your research query..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyPress={handleKeyPress}
                    className="pl-10 h-12 text-lg"
                  />
                </div>
                <Button
                  onClick={() => handleSearch()}
                  disabled={isLoading || !query.trim()}
                  size="lg"
                  className="px-8 bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700"
                >
                  {isLoading ? (
                    <div className="loading-dots">Searching</div>
                  ) : (
                    <>
                      <MagnifyingGlassIcon className="w-5 h-5 mr-2" />
                      Search
                    </>
                  )}
                </Button>
              </div>

              {/* Filters Toggle */}
              <div className="flex justify-between items-center">
                <Button
                  variant="ghost"
                  onClick={() => setShowFilters(!showFilters)}
                  className="text-sm"
                >
                  <AdjustmentsHorizontalIcon className="w-4 h-4 mr-2" />
                  Advanced Filters
                </Button>

                {totalResults > 0 && (
                  <div className="text-sm text-gray-600 dark:text-gray-300">
                    Found {totalResults} papers total, showing {displayedResults.length} on page {currentPage} of {totalPages}
                  </div>
                )}
              </div>

              {/* Advanced Filters */}
              {showFilters && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="border-t pt-4 space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Source</label>
                      <select
                        value={filters.source}
                        onChange={(e) => setFilters({ ...filters, source: e.target.value as any })}
                        className="w-full p-2 border rounded-md bg-background"
                      >
                        <option value="pubmed">PubMed</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Max Results
                        <span className="text-xs text-gray-500 ml-1">(minimum 1)</span>
                      </label>
                      <Input
                        type="number"
                        placeholder="100"
                        min="1"
                        value={filters.maxResults || ''}
                        onChange={(e) => {
                          const value = e.target.value
                          if (value === '') {
                            setFilters({ ...filters, maxResults: undefined })
                          } else {
                            const numValue = parseInt(value)
                            if (!isNaN(numValue) && numValue >= 1) {
                              setFilters({ ...filters, maxResults: numValue })
                            }
                          }
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">Start Year</label>
                      <Input
                        type="number"
                        placeholder="YYYY"
                        value={filters.startYear || ''}
                        onChange={(e) => setFilters({ ...filters, startYear: parseInt(e.target.value) || undefined })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">End Year</label>
                      <Input
                        type="number"
                        placeholder="YYYY"
                        value={filters.endYear || ''}
                        onChange={(e) => setFilters({ ...filters, endYear: parseInt(e.target.value) || undefined })}
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Error Display */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-4xl mx-auto"
        >
          <Card className="border-red-200 bg-red-50 dark:bg-red-900/20">
            <CardContent className="p-4">
              <div className="text-red-800 dark:text-red-200">
                <strong>Error:</strong> {error}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Progress Display */}
      {isLoading && searchProgress && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-4xl mx-auto"
        >
          <Card>
            <CardContent className="p-6">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold">Search Progress</span>
                  <span className="text-sm text-gray-600 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full">
                    {Math.round(searchProgress.progress || 0)}%
                  </span>
                </div>

                {/* Step Progress Indicator */}
                <div className="relative">
                  {/* Progress Line */}
                  <div className="absolute top-6 left-6 right-6 h-1 bg-gray-200 dark:bg-gray-700 rounded-full">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${Math.min(100, Math.max(0, (searchProgress.progress || 0)))}%` }}
                    />
                  </div>

                  {/* Progress Steps */}
                  <div className="relative flex justify-between">
                    {[
                      { stage: 0, label: "Initialize", icon: "🚀" },
                      { stage: 1, label: "Query API", icon: "🔍" },
                      { stage: 2, label: "Process", icon: "⚙️" },
                      { stage: 3, label: "Save Data", icon: "💾" },
                      { stage: 4, label: "Complete", icon: "✅" }
                    ].map((step, index) => {
                      const isActive = (searchProgress.stage || 0) >= step.stage
                      const isCurrent = (searchProgress.stage || 0) === step.stage
                      const isCompleted = (searchProgress.stage || 0) > step.stage

                      return (
                        <div key={step.stage} className="flex flex-col items-center">
                          {/* Step Circle */}
                          <motion.div
                            initial={{ scale: 0.8 }}
                            animate={{
                              scale: isCurrent ? 1.2 : 1,
                              backgroundColor: isCompleted ? '#10b981' : isActive ? '#3b82f6' : '#e5e7eb'
                            }}
                            transition={{ duration: 0.3 }}
                            className={`
                              w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg
                              shadow-lg border-4 border-white dark:border-gray-800
                              ${isCompleted ? 'bg-green-500' : isActive ? 'bg-blue-500' : 'bg-gray-300'}
                              ${isCurrent ? 'ring-4 ring-blue-200 dark:ring-blue-800' : ''}
                            `}
                          >
                            {isCompleted ? '✓' : step.icon}
                          </motion.div>

                          {/* Step Label */}
                          <span className={`
                            mt-2 text-xs font-medium text-center
                            ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}
                          `}>
                            {step.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Current Status */}
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                  <div className="flex items-center space-x-3">
                    <div className="flex-shrink-0">
                      {searchProgress.status === 'error' ? (
                        <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
                          <span className="text-white text-sm">❌</span>
                        </div>
                      ) : (
                        <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                        {searchProgress.message}
                      </p>
                      {searchProgress.current_source && (
                        <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                          Source: {searchProgress.current_source}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Results */}
      {displayedResults.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="space-y-6"
        >
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              Search Results
            </h2>
            <div className="flex space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={!csvFilename}
              >
                <DocumentArrowDownIcon className="w-4 h-4 mr-2" />
                Export References
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleCreateEmbeddings()}
                disabled={!csvFilename}
              >
                <CpuChipIcon className="w-4 h-4 mr-2" />
                Create Embeddings
              </Button>
              {/* <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadAllPDFs}
                disabled={!allResults.length || isDownloadingPDFs}
              >
                <DocumentArrowDownIcon className="w-4 h-4 mr-2" />
                {isDownloadingPDFs ? `Downloading... (${downloadProgress}/${totalResults})` : `Download All PDFs (${totalResults})`}
              </Button> */}
            </div>
          </div>

          <div className="grid gap-6">
            {displayedResults.map((paper, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 + index * 0.1 }}
              >
                <PaperCard paper={paper} />
              </motion.div>
            ))}
          </div>

          {/* Results per page selector */}
          {displayedResults.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
              className="flex justify-center items-center space-x-4 mt-6"
            >
              <label className="text-sm font-medium">Results per page:</label>
              <select
                value={perPage}
                onChange={(e) => {
                  const newPerPage = parseInt(e.target.value)
                  setPerPage(newPerPage)
                  setCurrentPage(1) // Reset to first page with new per-page value
                  // The useEffect will handle updating displayedResults and totalPages
                }}
                className="p-1 border rounded-md bg-background text-sm"
                disabled={isLoading}
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
                <option value={500}>500</option>
                <option value={1000}>1000</option>
              </select>
            </motion.div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
              className="flex justify-center items-center space-x-2 mt-4"
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage <= 1 || isLoading}
              >
                <ChevronLeftIcon className="w-4 h-4 mr-1" />
                Previous
              </Button>

              <div className="flex space-x-1">
                {/* Show page numbers */}
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 7) {
                    pageNum = i + 1;
                  } else if (currentPage <= 4) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 3) {
                    pageNum = totalPages - 6 + i;
                  } else {
                    pageNum = currentPage - 3 + i;
                  }

                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => handlePageChange(pageNum)}
                      disabled={isLoading}
                      className="w-10"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage >= totalPages || isLoading}
              >
                Next
                <ChevronRightIcon className="w-4 h-4 ml-1" />
              </Button>

              <div className="ml-4 text-sm text-gray-600 dark:text-gray-300">
                Page {currentPage} of {totalPages}
              </div>
            </motion.div>
          )}
        </motion.div>
      )}

      {/* Empty State */}
      {!isLoading && displayedResults.length === 0 && allResults.length === 0 && query && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12"
        >
          <MagnifyingGlassIcon className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
            No results found
          </h3>
          <p className="text-gray-600 dark:text-gray-300">
            Try adjusting your search terms or filters.
          </p>
        </motion.div>
      )}
    </div>
  )
}

interface PaperCardProps {
  paper: Paper
}

function PaperCard({ paper }: PaperCardProps) {
  const handleDownloadPaper = async () => {
    if (!paper.download_url) return

    try {
      // Create a safe filename from the paper title
      const safeTitle = paper.title
        .replace(/[^a-zA-Z0-9\s\-_]/g, '') // Remove special characters
        .replace(/\s+/g, '_') // Replace spaces with underscores
        .substring(0, 100) // Limit length

      const filename = `${safeTitle}_${paper.year || 'unknown'}.pdf`

      // Try to download the PDF
      const response = await fetch(paper.download_url, {
        method: 'GET',
        mode: 'cors',
      })

      if (response.ok) {
        const blob = await response.blob()

        // Check if it's actually a PDF
        if (blob.type === 'application/pdf' || paper.download_url.toLowerCase().includes('.pdf')) {
          const url = window.URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = filename
          document.body.appendChild(a)
          a.click()
          window.URL.revokeObjectURL(url)
          document.body.removeChild(a)
        } else {
          // If not a direct PDF, open in new tab
          window.open(paper.download_url, '_blank')
        }
      } else {
        // If fetch fails, try opening in new tab
        window.open(paper.download_url, '_blank')
      }
    } catch (err) {
      console.error('Failed to download paper:', err)
      // Fallback: open in new tab
      window.open(paper.download_url, '_blank')
    }
  }

  return (
    <Card className="hover-lift">
      <CardHeader>
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <CardTitle className="text-xl mb-2 line-clamp-2">
              {paper.title}
            </CardTitle>
            <CardDescription className="text-base mb-4 line-clamp-3">
              {paper.abstract}
            </CardDescription>
          </div>
          <div className="ml-4 flex-shrink-0">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
              {paper.source}
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Metadata */}
          <div className="flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-300">
            {paper.authors && paper.authors.length > 0 && (
              <div className="flex items-center">
                <span className="font-medium">Authors:</span>
                <span className="ml-1">{paper.authors.slice(0, 3).join(', ')}</span>
                {paper.authors.length > 3 && <span className="ml-1">+{paper.authors.length - 3} more</span>}
              </div>
            )}
            {paper.year && (
              <div className="flex items-center">
                <CalendarIcon className="w-4 h-4 mr-1" />
                {paper.year}
              </div>
            )}
            {paper.doi && (
              <div className="flex items-center">
                <LinkIcon className="w-4 h-4 mr-1" />
                DOI: {paper.doi}
              </div>
            )}
          </div>

          {/* Keywords */}
          {paper.keywords && paper.keywords.length > 0 && (
            <div className="flex items-center space-x-2">
              <TagIcon className="w-4 h-4 text-gray-400" />
              <div className="flex flex-wrap gap-2">
                {paper.keywords.slice(0, 5).map((keyword, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                  >
                    {keyword}
                  </span>
                ))}
                {paper.keywords.length > 5 && (
                  <span className="text-xs text-gray-500">
                    +{paper.keywords.length - 5} more
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex space-x-3 pt-2">
            {/* {paper.download_url && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadPaper}
              >
                <DocumentArrowDownIcon className="w-4 h-4 mr-2" />
                Download PDF
              </Button>
            )} */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.open(paper.download_url || '#', '_blank')}
            >
              <EyeIcon className="w-4 h-4 mr-2" />
              View Details
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}