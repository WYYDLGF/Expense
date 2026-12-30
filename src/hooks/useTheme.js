import { useEffect } from 'react'
import useSettingsStore from '@/store/useSettingsStore'

const mql = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

const applyTheme = (theme) => {
  const root = document.documentElement
  const isDark =
    theme === 'dark' || (theme === 'system' && mql?.matches)
  root.classList.toggle('dark', isDark)
}

export const useTheme = () => {
  const theme = useSettingsStore((s) => s.theme)
  const setTheme = useSettingsStore((s) => s.setTheme)

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system' || !mql) return
    const handler = () => applyTheme('system')
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [theme])

  return { theme, setTheme }
}

export default useTheme
