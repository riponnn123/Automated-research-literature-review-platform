import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import {
  PaperAirplaneIcon,
  UserIcon,
  CpuChipIcon,
  DocumentTextIcon,
  XMarkIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ChevronDownIcon,
  SparklesIcon,
  ArrowUpTrayIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline'
import type { ChatMessage } from '@/types'
import { chatApi, filesApi, embeddingsApi, type ChatRequest } from '@/services/api'
import { useChatContext } from '@/contexts/ChatContext'
import { MarkdownMessage } from '@/components/chat/MarkdownMessage'

interface EmbeddingProgress {
  stage: number
  message: string
  timestamp: number
}

const FADE_UP = {
  hidden: { opacity: 0, y: 16 },
  show:   { opacity: 1, y: 0 },
}

export function ChatPage() {
  const {
    messages,       setMessages,
    selectedFile,   setSelectedFile,
    availableFiles, setAvailableFiles,
    hasEmbeddings,  setHasEmbeddings,
  } = useChatContext()

  const [inputMessage, setInputMessage]       = useState('')
  const [isLoading, setIsLoading]             = useState(false)
  const [error, setError]                     = useState<string>('')
  const [isCreatingEmbeddings, setIsCreatingEmbeddings] = useState(false)
  const [embeddingProgress, setEmbeddingProgress]       = useState<EmbeddingProgress | null>(null)
  const [sourcesExpandedMap, setSourcesExpandedMap] = useState<Record<string, boolean>>({})
  const [isUploading, setIsUploading]         = useState(false)
  const [isRefreshingFiles, setIsRefreshingFiles] = useState(false)

  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const messagesEndRef       = useRef<HTMLDivElement>(null)
  const fileInputRef         = useRef<HTMLInputElement>(null)
  const textareaRef          = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (availableFiles.length > 0) return
    const loadFiles = async () => {
      try {
        const files = await filesApi.list()
        const csvFiles = files.filter(f => f.filename.endsWith('.csv')).map(f => f.filename)
        setAvailableFiles(csvFiles)
      } catch {}
    }
    loadFiles()
  }, [])

  useEffect(() => {
    if (selectedFile) checkEmbeddingStatus()
  }, [selectedFile])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current)
    }
  }, [])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`
    }
  }, [inputMessage])

  const checkEmbeddingStatus = async () => {
    if (!selectedFile) return
    try {
      const status = await embeddingsApi.getStatus(selectedFile)
      setHasEmbeddings(status.embeddings_exist)
    } catch {
      setHasEmbeddings(false)
    }
  }

  const refreshFiles = async () => {
    try {
      setIsRefreshingFiles(true)
      const files = await filesApi.list()
      const csvFiles = files.filter(f => f.filename.endsWith('.csv')).map(f => f.filename)
      setAvailableFiles(csvFiles)
    } catch {}
    finally { setIsRefreshingFiles(false) }
  }

  const startProgressTracking = () => {
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current)
    progressIntervalRef.current = setInterval(async () => {
      try {
        const progress = await embeddingsApi.getProgress()
        setEmbeddingProgress(progress)
        if (progress.stage === 3 || progress.stage === -1) {
          setIsCreatingEmbeddings(false)
          if (progressIntervalRef.current) {
            clearInterval(progressIntervalRef.current)
            progressIntervalRef.current = null
          }
          if (progress.stage === 3) {
            setHasEmbeddings(true)
            setTimeout(() => setEmbeddingProgress(null), 2000)
          }
        }
      } catch {
        setIsCreatingEmbeddings(false)
        if (progressIntervalRef.current) {
          clearInterval(progressIntervalRef.current)
          progressIntervalRef.current = null
        }
      }
    }, 1000)
  }

  const handleCreateEmbeddings = async () => {
    if (!selectedFile) return
    try {
      setError('')
      setIsCreatingEmbeddings(true)
      setEmbeddingProgress({ stage: 0, message: 'Starting…', timestamp: Date.now() })
      await embeddingsApi.create(selectedFile)
      startProgressTracking()
    } catch (err: any) {
      setError(err.error || 'Failed to create embeddings')
      setIsCreatingEmbeddings(false)
      setEmbeddingProgress(null)
    }
  }

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isCreatingEmbeddings) return
    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: inputMessage,
      timestamp: Date.now(),
    }
    setMessages(prev => [...prev, userMessage])
    setInputMessage('')
    setIsLoading(true)
    setError('')
    try {
      const req: ChatRequest = { message: inputMessage, filename: selectedFile || undefined }
      const response = await chatApi.sendMessageBody(req)
      const aiMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: response.response,
        timestamp: Date.now(),
        sources: response.sources,
      }
      setMessages(prev => [...prev, aiMessage])
    } catch (err: any) {
      setError(err.error || 'Failed to send message')
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: Date.now(),
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const toggleSources = (id: string) =>
    setSourcesExpandedMap(prev => ({ ...prev, [id]: !prev[id] }))

  const handleUploadClick = () => fileInputRef.current?.click()

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Only CSV files are allowed')
      return
    }
    try {
      setIsUploading(true)
      setError('')
      const uploaded = await filesApi.upload(file)
      if (!availableFiles.includes(uploaded.filename)) {
        setAvailableFiles([...availableFiles, uploaded.filename])
      }
      setSelectedFile(uploaded.filename)
    } catch (err: any) {
      setError(err.error || 'Failed to upload file')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="space-y-6 pb-8">

      {/* ── Header ── */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show" className="text-center pt-2">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full
                        bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800
                        shadow-sm text-xs font-medium mb-4">
          <SparklesIcon className="w-3.5 h-3.5 text-violet-500" />
          <span className="text-slate-600 dark:text-slate-400">Llama 3.3 · 70B · Citation-aware</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold gradient-text mb-3">AI Research Chat</h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto text-sm">
          Ask natural-language questions about your paper collection and get accurate, cited answers.
        </p>
      </motion.div>

      {/* ── File selector ── */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show"
                  transition={{ delay: 0.1 }} className="max-w-4xl mx-auto w-full">
        <div className="p-px rounded-2xl bg-gradient-to-r from-violet-500/40 via-indigo-400/30 to-blue-500/40">
          <div className="rounded-[15px] bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center gap-3 flex-wrap">

              <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center flex-shrink-0">
                <DocumentTextIcon className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              </div>

              <select
                value={selectedFile || ''}
                onChange={e => setSelectedFile(e.target.value || null)}
                disabled={isCreatingEmbeddings || isUploading}
                className="flex-1 min-w-0 text-sm rounded-xl border border-slate-200 dark:border-slate-700
                           bg-white dark:bg-slate-800 px-3 py-2
                           text-slate-700 dark:text-slate-200
                           focus:outline-none focus:ring-2 focus:ring-violet-500/30 transition-all"
              >
                <option value="">Choose a research collection…</option>
                {availableFiles.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>

              {/* Refresh file list */}
              <button
                onClick={refreshFiles}
                disabled={isRefreshingFiles || isCreatingEmbeddings || isUploading}
                title="Refresh file list"
                className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center
                           border border-slate-200 dark:border-slate-700
                           text-slate-400 hover:text-violet-600 dark:hover:text-violet-400
                           hover:border-violet-300 dark:hover:border-violet-700
                           disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <motion.span animate={{ rotate: isRefreshingFiles ? 360 : 0 }}
                             transition={{ repeat: isRefreshingFiles ? Infinity : 0, duration: 0.8, ease: 'linear' }}>
                  <ArrowPathIcon className="w-3.5 h-3.5" />
                </motion.span>
              </button>

              <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleFileChange} />

              <Button size="sm" variant="outline" onClick={handleUploadClick}
                      disabled={isUploading || isCreatingEmbeddings}
                      className="flex-shrink-0 text-xs gap-1.5 rounded-xl
                                 border-violet-200 dark:border-violet-800
                                 text-violet-700 dark:text-violet-300
                                 hover:bg-violet-50 dark:hover:bg-violet-900/20">
                {isUploading ? (
                  <>
                    <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                                 className="inline-block w-3.5 h-3.5 rounded-full border-2 border-violet-500 border-t-transparent" />
                    Uploading…
                  </>
                ) : (
                  <><ArrowUpTrayIcon className="w-3.5 h-3.5" />Upload CSV</>
                )}
              </Button>

              {selectedFile && !hasEmbeddings && (
                <Button size="sm" variant="outline" onClick={handleCreateEmbeddings}
                        disabled={isCreatingEmbeddings}
                        className="flex-shrink-0 text-xs rounded-xl
                                   bg-violet-50 dark:bg-violet-900/20
                                   border-violet-200 dark:border-violet-800
                                   text-violet-700 dark:text-violet-300
                                   hover:bg-violet-100 dark:hover:bg-violet-900/40">
                  <CpuChipIcon className="w-3.5 h-3.5 mr-1.5" />
                  {isCreatingEmbeddings ? 'Processing…' : 'Create Embeddings'}
                </Button>
              )}
            </div>

            {selectedFile && (
              <div className="mt-3 flex items-center gap-2 text-xs pl-11">
                {hasEmbeddings ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]" />
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      Semantic search active — {selectedFile}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="text-amber-600 dark:text-amber-400">
                      Embeddings needed for semantic search — create them above
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {/* ── Error banner ── */}
      <AnimatePresence>
        {error && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className="max-w-4xl mx-auto">
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl
                            bg-rose-50 dark:bg-rose-900/20
                            border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
              <ExclamationCircleIcon className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
              <button onClick={() => setError('')} className="ml-auto">
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Chat window ── */}
      <motion.div variants={FADE_UP} initial="hidden" animate="show"
                  transition={{ delay: 0.2 }} className="max-w-4xl mx-auto w-full">
        <div className="premium-card flex flex-col overflow-hidden">

          {/* Chat header bar */}
          <div className="flex items-center justify-between px-5 py-3.5
                          border-b border-slate-200 dark:border-slate-800
                          bg-gradient-to-r from-violet-50/80 via-white to-indigo-50/80
                          dark:from-violet-900/10 dark:via-slate-900 dark:to-indigo-900/10">
            <div className="flex items-center gap-3">
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600
                              flex items-center justify-center shadow-lg shadow-violet-500/30">
                <CpuChipIcon className="w-5 h-5 text-white" />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full
                                 bg-emerald-400 border-2 border-white dark:border-slate-900
                                 shadow-[0_0_6px_rgba(52,211,153,0.6)]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                  Research Assistant
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">
                  Llama 3.3 · 70B · Citation-aware
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden sm:block text-xs text-slate-400 dark:text-slate-600">
                {messages.length} message{messages.length !== 1 ? 's' : ''}
              </span>
              {selectedFile && (
                <span className="px-2.5 py-1 rounded-full
                                 bg-violet-100 dark:bg-violet-900/30
                                 text-violet-700 dark:text-violet-300
                                 text-[10px] font-medium max-w-[160px] truncate">
                  {selectedFile}
                </span>
              )}
            </div>
          </div>

          {/* Messages area */}
          <div className="p-5 space-y-6 min-h-[440px] max-h-[580px] overflow-y-auto chat-scrollbar">
            {messages.map(msg => {
              const isUser = msg.type === 'user'
              const expanded = sourcesExpandedMap[msg.id] ?? false

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
                >
                  {/* Avatar */}
                  <div className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center
                                   ${isUser
                                     ? 'bg-gradient-to-br from-slate-300 to-slate-400 dark:from-slate-600 dark:to-slate-700'
                                     : 'bg-gradient-to-br from-violet-600 to-indigo-600 shadow-md shadow-violet-500/30'}`}>
                    {isUser
                      ? <UserIcon className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                      : <CpuChipIcon className="w-4 h-4 text-white" />}
                  </div>

                  {/* Bubble + sources */}
                  <div className={`min-w-0 flex flex-col gap-2
                                   ${isUser ? 'max-w-[75%] items-end' : 'max-w-[88%] items-start'}`}>
                    <div className={`rounded-2xl text-sm
                                     ${isUser
                                       ? 'px-4 py-3 bg-gradient-to-br from-violet-600 to-indigo-600 text-white rounded-tr-sm leading-relaxed whitespace-pre-wrap shadow-md shadow-violet-500/20'
                                       : 'px-5 py-4 bg-slate-100/80 dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 rounded-tl-sm border border-slate-200/60 dark:border-slate-700/60'}`}>
                      {isUser
                        ? msg.content
                        : <MarkdownMessage content={msg.content} />}
                    </div>

                    {/* Sources */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="w-full">
                        <button
                          onClick={() => toggleSources(msg.id)}
                          className="flex items-center gap-2 text-xs font-medium
                                     text-slate-500 dark:text-slate-400
                                     hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                        >
                          <DocumentTextIcon className="w-3.5 h-3.5" />
                          {msg.sources.length} source{msg.sources.length !== 1 ? 's' : ''}
                          <motion.span animate={{ rotate: expanded ? 180 : 0 }}>
                            <ChevronDownIcon className="w-3 h-3" />
                          </motion.span>
                        </button>

                        <AnimatePresence>
                          {expanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.25 }}
                              className="overflow-hidden mt-2 space-y-2"
                            >
                              {msg.sources.map((source: any, i: number) => {
                                const url = source.url || (source.doi ? `https://doi.org/${source.doi}` : null)
                                return (
                                  <div key={source.id}
                                       className="relative group rounded-xl border border-slate-200 dark:border-slate-700
                                                  bg-white dark:bg-slate-900 p-3 pl-10
                                                  hover:border-violet-300 dark:hover:border-violet-700 transition-colors">
                                    <span className="absolute left-3 top-3 w-5 h-5 rounded-full
                                                     bg-gradient-to-br from-violet-500 to-indigo-500
                                                     flex items-center justify-center text-[10px] text-white font-bold">
                                      {i + 1}
                                    </span>
                                    {source.title && (
                                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-1 line-clamp-2">
                                        {source.title}
                                      </p>
                                    )}
                                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                      {source.content_preview}
                                    </p>
                                    {url && (
                                      <a href={url} target="_blank" rel="noopener noreferrer"
                                         className="inline-flex items-center gap-1 mt-2 text-[11px] font-medium
                                                    text-violet-600 dark:text-violet-400 hover:underline">
                                        View source ↗
                                      </a>
                                    )}
                                  </div>
                                )
                              })}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    <span className="text-[10px] text-slate-400 dark:text-slate-600">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </motion.div>
              )
            })}

            {/* Typing indicator */}
            {isLoading && (
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600
                                flex items-center justify-center shadow-md shadow-violet-500/30">
                  <CpuChipIcon className="w-4 h-4 text-white" />
                </div>
                <div className="bg-slate-100/80 dark:bg-slate-800/60
                                border border-slate-200/60 dark:border-slate-700/60
                                rounded-2xl rounded-tl-sm px-5 py-4">
                  <div className="flex gap-1.5 items-center h-4">
                    {[0, 0.2, 0.4].map(d => (
                      <motion.span key={d}
                        animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
                        transition={{ repeat: Infinity, duration: 1, delay: d }}
                        className="w-2 h-2 rounded-full bg-gradient-to-br from-violet-400 to-indigo-400"
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input bar */}
          <div className="border-t border-slate-200 dark:border-slate-800 p-4
                          bg-slate-50/60 dark:bg-slate-900/40">
            <div className="flex items-end gap-3
                            bg-white dark:bg-slate-800
                            border border-slate-200 dark:border-slate-700
                            rounded-2xl px-4 py-3
                            focus-within:border-violet-400 dark:focus-within:border-violet-600
                            focus-within:ring-2 focus-within:ring-violet-500/20
                            transition-all duration-200">
              <textarea
                ref={textareaRef}
                rows={1}
                placeholder={
                  isCreatingEmbeddings ? 'Creating embeddings, please wait…'
                  : selectedFile       ? 'Ask about your research papers…'
                  :                      'Select a collection above to start chatting…'
                }
                value={inputMessage}
                onChange={e => setInputMessage(e.target.value)}
                onKeyDown={handleKeyPress}
                disabled={!selectedFile || isLoading || isCreatingEmbeddings}
                className="flex-1 bg-transparent text-sm text-slate-800 dark:text-slate-100
                           placeholder-slate-400 dark:placeholder-slate-500
                           resize-none focus:outline-none leading-relaxed
                           max-h-32 overflow-y-auto chat-scrollbar
                           disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <button
                onClick={handleSendMessage}
                disabled={!inputMessage.trim() || !selectedFile || isLoading || isCreatingEmbeddings}
                className="flex-shrink-0 w-9 h-9 rounded-xl
                           bg-gradient-to-br from-violet-600 to-indigo-600
                           flex items-center justify-center text-white
                           shadow-md shadow-violet-500/30
                           hover:shadow-violet-500/50 hover:from-violet-500 hover:to-indigo-500
                           disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none
                           transition-all duration-200"
              >
                <PaperAirplaneIcon className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10px] text-center text-slate-400 dark:text-slate-600 mt-2">
              Enter to send · Shift+Enter for new line
            </p>
          </div>
        </div>
      </motion.div>

      {/* ── Embeddings progress modal ── */}
      <AnimatePresence>
        {embeddingProgress && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="premium-card p-6 max-w-md w-full"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Creating Embeddings</h3>
                {embeddingProgress.stage === 3 && (
                  <button onClick={() => setEmbeddingProgress(null)}
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                    <XMarkIcon className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mb-5">
                <motion.div
                  animate={{ width: `${Math.max(0, Math.min(100, (embeddingProgress.stage / 3) * 100))}%` }}
                  transition={{ duration: 0.5 }}
                  className={`h-1.5 rounded-full ${
                    embeddingProgress.stage === -1 ? 'bg-rose-500'
                    : embeddingProgress.stage === 3 ? 'bg-emerald-500'
                    : 'bg-gradient-to-r from-violet-500 to-indigo-500'
                  }`}
                />
              </div>

              <div className="flex items-center gap-3 mb-5">
                {embeddingProgress.stage === -1
                  ? <ExclamationCircleIcon className="w-5 h-5 text-rose-500" />
                  : embeddingProgress.stage === 3
                  ? <CheckCircleIcon className="w-5 h-5 text-emerald-500" />
                  : (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                      className="w-5 h-5 rounded-full border-2 border-violet-500 border-t-transparent"
                    />
                  )}
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Stage {Math.max(0, embeddingProgress.stage)} of 3
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{embeddingProgress.message}</p>
                </div>
              </div>

              {(['Initializing', 'Extracting full text', 'Building index', 'Complete'] as const).map((label, i) => (
                <div key={label} className={`flex items-center gap-2 text-xs mb-2 ${
                  embeddingProgress.stage >= i
                    ? i === 3 ? 'text-emerald-600 dark:text-emerald-400' : 'text-violet-600 dark:text-violet-400'
                    : 'text-slate-400 dark:text-slate-600'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${
                    embeddingProgress.stage >= i
                      ? i === 3 ? 'bg-emerald-500' : 'bg-violet-500'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`} />
                  {label}
                </div>
              ))}

              {embeddingProgress.stage === -1 && (
                <Button variant="outline" size="sm" onClick={() => setEmbeddingProgress(null)} className="mt-4 w-full">
                  Close
                </Button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  )
}
