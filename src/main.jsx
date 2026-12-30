import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { seedDefaultPoolsIfNeeded } from './lib/pools'
import { seedDefaultCurrenciesIfNeeded } from './lib/currencies'
import { seedDefaultAccountTypesIfNeeded } from './lib/assetAccountTypes'
import './index.css'

// 首次启动预置基础字典和资产池（storage 中尚无数据时写入，已有数据时不重复创建）
seedDefaultCurrenciesIfNeeded()
seedDefaultAccountTypesIfNeeded()
seedDefaultPoolsIfNeeded()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)
