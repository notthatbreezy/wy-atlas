import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { emit } from '@tauri-apps/api/event'
import { ThemeProviderContext, type Theme } from '@/lib/theme-context'
import { usePreferences, normalizePreferences } from '@/services/preferences'

interface ThemeProviderProps {
  children: React.ReactNode
  defaultTheme?: Theme
  storageKey?: string
}

export function ThemeProvider({
  children,
  defaultTheme = 'system',
  storageKey = 'ui-theme',
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
  )

  // Load theme from persistent preferences
  const { data: preferences } = usePreferences()
  const hasSyncedPreferences = useRef(false)

  // Sync theme with preferences when they load
  // This is a legitimate case of syncing with external async state (persistent preferences)
  // The ref ensures this only happens once when preferences first load
  useLayoutEffect(() => {
    if (preferences?.theme && !hasSyncedPreferences.current) {
      hasSyncedPreferences.current = true
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Syncing with external async preferences on initial load
      setTheme(preferences.theme as Theme)
    }
  }, [preferences?.theme])

  useEffect(() => {
    const activePreferences = normalizePreferences(preferences)
    const root = window.document.documentElement
    const body = window.document.body

    const phosphor = Math.min(100, Math.max(0, activePreferences.phosphor))
    const brightness = 0.6 + (phosphor / 100) * 0.6
    root.style.setProperty('--wy-phosphor-brightness', brightness.toFixed(2))

    const letterSpacing =
      activePreferences.font_shape === 'wide'
        ? '0.08em'
        : activePreferences.font_shape === 'condensed'
          ? '0.02em'
          : '0.05em'
    root.style.setProperty('--wy-letter-spacing', letterSpacing)

    const glowShadow = activePreferences.glow
      ? '0 0 5px var(--wy-green), 0 0 10px var(--wy-green), 0 0 20px var(--wy-green-glow)'
      : 'none'
    root.style.setProperty('--wy-glow-shadow', glowShadow)

    body.classList.toggle('scanlines', activePreferences.scanlines)
  }, [preferences])

  useEffect(() => {
    const root = window.document.documentElement
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = (isDark: boolean) => {
      root.classList.remove('light', 'dark')
      root.classList.add(isDark ? 'dark' : 'light')
    }

    if (theme === 'system') {
      applyTheme(mediaQuery.matches)

      const handleChange = (e: MediaQueryListEvent) => applyTheme(e.matches)
      mediaQuery.addEventListener('change', handleChange)
      return () => mediaQuery.removeEventListener('change', handleChange)
    }

    applyTheme(theme === 'dark')
  }, [theme])

  const value = {
    theme,
    setTheme: (newTheme: Theme) => {
      localStorage.setItem(storageKey, newTheme)
      setTheme(newTheme)
      // Notify other windows (e.g., quick pane) of theme change
      emit('theme-changed', { theme: newTheme })
    },
  }

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  )
}
