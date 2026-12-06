import { StrictMode } from 'react'
import { createRoot,hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const root=document.getElementById('root')
if(root.hasAttribute('data-classic')){
  import('./experience/Classic').then(({default:Classic})=>hydrateRoot(root,<Classic path={location.pathname}/>))
}else createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
