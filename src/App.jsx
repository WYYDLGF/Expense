import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { Dashboard } from '@/routes/Dashboard'
import { AddRecord } from '@/routes/AddRecord'
import { Records } from '@/routes/Records'
import { Stats } from '@/routes/Stats'
import { Settings } from '@/routes/Settings'
import { Assets } from '@/routes/Assets'
import { AssetChanges } from '@/routes/AssetChanges'
import { PoolManager } from '@/components/assets/PoolManager'
import Budget from '@/routes/Budget'
import AuthGate from '@/components/auth/AuthGate'
import SharedLedger from '@/routes/SharedLedger'

const App = () => (
  <AuthGate><BrowserRouter>
    <Routes>
      <Route path="/share/:token" element={<SharedLedger />} />
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="add" element={<AddRecord />} />
        <Route path="add/:id" element={<AddRecord />} />
        <Route path="records" element={<Records />} />
        <Route path="asset-changes" element={<AssetChanges />} />
        <Route path="stats" element={<Stats />} />
        <Route path="budget" element={<Budget />} />
        <Route path="assets" element={<Assets />} />
        <Route path="assets/pools" element={<PoolManager />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Dashboard />} />
      </Route>
    </Routes>
  </BrowserRouter></AuthGate>
)

export default App
