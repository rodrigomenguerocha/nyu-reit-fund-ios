import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import './ui/styles.css'
import { App } from './ui/App.tsx'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
