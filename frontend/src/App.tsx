import { Routes, Route } from 'react-router-dom'
import { ThemeProvider } from '@/components/theme-provider'
import { Layout } from '@/components/layout/Layout'
import { SearchProvider } from '@/contexts/SearchContext'
import { ChatProvider }   from '@/contexts/ChatContext'
import { HomePage }      from '@/pages/HomePage'
import { SearchPage }    from '@/pages/SearchPage'
import { ChatPage }      from '@/pages/ChatPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { SettingsPage }  from '@/pages/SettingsPage'

function App() {
  return (
    <ThemeProvider defaultTheme="light" storageKey="research-rover-theme">
      <SearchProvider>
        <ChatProvider>
          <Layout>
            <Routes>
              <Route path="/"          element={<HomePage />}     />
              <Route path="/search"    element={<SearchPage />}   />
              <Route path="/chat"      element={<ChatPage />}     />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/settings"  element={<SettingsPage />} />
            </Routes>
          </Layout>
        </ChatProvider>
      </SearchProvider>
    </ThemeProvider>
  )
}

export default App
