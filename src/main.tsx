import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { LazyMotion, domAnimation } from 'framer-motion'
import './styles.css'
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LazyMotion features={domAnimation} strict>
      <App />
    </LazyMotion>
  </React.StrictMode>,
)
