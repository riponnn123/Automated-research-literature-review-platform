import { createContext, useContext, useState, Dispatch, SetStateAction, ReactNode } from 'react'
import type { ChatMessage } from '@/types'

const INITIAL_MESSAGE: ChatMessage = {
  id: '1',
  type: 'assistant',
  content: "Hello! I'm your AI research assistant powered by Llama 3.3. Select a CSV file from your searches, then ask me anything about your research papers — I'll provide citation-level answers.",
  timestamp: Date.now() - 60000,
}

interface ChatState {
  messages:          ChatMessage[]
  setMessages:       Dispatch<SetStateAction<ChatMessage[]>>
  selectedFile:      string | null
  setSelectedFile:   (v: string | null) => void
  availableFiles:    string[]
  setAvailableFiles: (v: string[]) => void
  hasEmbeddings:     boolean
  setHasEmbeddings:  (v: boolean) => void
}

const ChatContext = createContext<ChatState | null>(null)

export function ChatProvider({ children }: { children: ReactNode }) {
  const [messages,       setMessages]       = useState<ChatMessage[]>([INITIAL_MESSAGE])
  const [selectedFile,   setSelectedFile]   = useState<string | null>(null)
  const [availableFiles, setAvailableFiles] = useState<string[]>([])
  const [hasEmbeddings,  setHasEmbeddings]  = useState(false)

  return (
    <ChatContext.Provider value={{
      messages,       setMessages,
      selectedFile,   setSelectedFile,
      availableFiles, setAvailableFiles,
      hasEmbeddings,  setHasEmbeddings,
    }}>
      {children}
    </ChatContext.Provider>
  )
}

export function useChatContext(): ChatState {
  const ctx = useContext(ChatContext)
  if (!ctx) throw new Error('useChatContext must be used within ChatProvider')
  return ctx
}
