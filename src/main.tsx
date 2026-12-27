import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import './style.css'
import './workspace.css'
import { Access } from './Access'

const owner = location.pathname.replace(/\/$/, '') === '/owner'
createRoot(document.getElementById('root')!).render(<Access admin={!owner} />)
