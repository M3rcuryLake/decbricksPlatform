import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LayerProvider } from '@astryxdesign/core/Layer'
import { Theme } from '@astryxdesign/core/theme'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary.tsx'
import { decbricksTheme } from '@/styles/decbricks.js'
import '@/styles/index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={decbricksTheme}>
      <LayerProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </LayerProvider>
    </Theme>
  </StrictMode>,
)
