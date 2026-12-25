import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LayerProvider } from '@astryxdesign/core/Layer'
import { Theme } from '@astryxdesign/core/theme'
import { decbricksTheme } from './decbricks.js'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={decbricksTheme}>
      <LayerProvider>
        <App />
      </LayerProvider>
    </Theme>
  </StrictMode>,
)
