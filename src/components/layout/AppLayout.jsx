import { Outlet, useLocation } from 'react-router-dom'
import { TopBar } from './TopBar'
import { TabBar } from './TabBar'
import { Sidebar } from './Sidebar'

const HIDE_TABBAR = ['/add']

export const AppLayout = () => {
  const { pathname } = useLocation()
  const showTabBar = !HIDE_TABBAR.some((p) => pathname.startsWith(p))
  return (
    <div className="min-h-screen flex bg-[#f6f5f2] dark:bg-[#0b1211]">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <main className="flex-1 pb-24 lg:pb-10">
          <div className="max-w-7xl mx-auto px-4 lg:px-8 py-4 lg:py-6">
            <Outlet />
          </div>
        </main>
        {showTabBar && <TabBar />}
      </div>
    </div>
  )
}

export default AppLayout
