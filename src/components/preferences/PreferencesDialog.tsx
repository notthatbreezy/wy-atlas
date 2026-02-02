import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { locale } from '@tauri-apps/plugin-os'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useUIStore } from '@/store/ui-store'
import { SettingsSection, SettingsRow } from './shared/SettingsComponents'
import { StatusBar } from '@/components/ui/status-bar'
import { availableLanguages } from '@/i18n'
import {
  normalizePreferences,
  usePreferences,
  useSavePreferences,
  type NormalizedPreferences,
} from '@/services/preferences'
import { useTheme } from '@/hooks/use-theme'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'

const languageNames: Record<string, string> = {
  en: 'English',
  fr: 'Français',
  ar: 'العربية',
}

const defaultPreferences: NormalizedPreferences = normalizePreferences()

export function PreferencesDialog() {
  const { t, i18n } = useTranslation()
  const preferencesOpen = useUIStore(state => state.preferencesOpen)
  const setPreferencesOpen = useUIStore(state => state.setPreferencesOpen)
  const { data: preferences } = usePreferences()
  const savePreferences = useSavePreferences()
  const { setTheme } = useTheme()
  const [draft, setDraft] = useState<NormalizedPreferences>(defaultPreferences)
  const hasSyncedDraft = useRef(false)

  useLayoutEffect(() => {
    if (!preferences || hasSyncedDraft.current) return
    hasSyncedDraft.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Sync once when preferences load
    setDraft(normalizePreferences(preferences))
  }, [preferences])

  const applyLanguage = async (value: string | null) => {
    try {
      if (value) {
        await i18n.changeLanguage(value)
        return
      }
      const systemLocale = await locale()
      const langCode = systemLocale?.split('-')[0]?.toLowerCase() ?? 'en'
      const targetLang = availableLanguages.includes(langCode) ? langCode : 'en'
      await i18n.changeLanguage(targetLang)
    } catch (error) {
      logger.error('Failed to change language', { error })
      toast.error(t('toast.error.generic'))
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open && preferences) {
      setDraft(normalizePreferences(preferences))
    }
    setPreferencesOpen(open)
  }

  const handleApply = async () => {
    try {
      await savePreferences.mutateAsync(draft)
      setTheme(draft.theme as 'dark' | 'light' | 'system')
      await applyLanguage(draft.language)
    } catch {
      // handled in mutation
    }
  }

  const handleRevert = async () => {
    if (!preferences) return
    setDraft(normalizePreferences(preferences))
    setTheme(preferences.theme as 'dark' | 'light' | 'system')
    await applyLanguage(preferences.language)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'F10') {
      event.preventDefault()
      void handleApply()
      return
    }
    if (event.key === 'F9') {
      event.preventDefault()
      void handleRevert()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      handleOpenChange(false)
    }
  }

  const setToggle = (key: 'scanlines' | 'glow') => (value: boolean) => {
    setDraft(current => ({ ...current, [key]: value }))
  }

  const setDraftValue = <K extends keyof NormalizedPreferences>(
    key: K,
    value: NormalizedPreferences[K]
  ) => {
    setDraft(current => ({ ...current, [key]: value }))
  }

  const languageValue = draft.language ?? 'system'
  const fontShapeValue = draft.font_shape

  return (
    <Dialog open={preferencesOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="overflow-hidden p-0 md:max-h-[620px] md:max-w-[760px] font-sans rounded-xl"
        onKeyDown={handleKeyDown}
      >
        <DialogTitle className="sr-only">{t('preferences.title')}</DialogTitle>
        <DialogDescription className="sr-only">
          {t('preferences.description')}
        </DialogDescription>

        <div className="flex h-full flex-col bg-[color:var(--wy-black)] text-foreground">
          <div className="terminal-box m-3 mb-0" data-tauri-drag-region>
            <div className="px-4 py-3 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-xl glow tracking-wider">
                  <span>WY-NOTES</span>{' '}
                  <span className="text-[color:var(--wy-text-secondary)]">
                    ::
                  </span>{' '}
                  <span>{t('preferences.panelTitle')}</span>
                </h1>
                <div className="text-sm text-[color:var(--wy-text-secondary)] mt-1">
                  {t('preferences.panelSubtitle')}
                </div>
              </div>
              <div className="text-xs text-[color:var(--wy-text-secondary)] text-right">
                <div>PHOS:{draft.phosphor}%</div>
                <div>GLW:{draft.glow ? 'ON' : 'OFF'}</div>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3">
            <SettingsSection title={t('preferences.sections.display')}>
              <SettingsRow
                label={t('preferences.display.phosphor')}
                description={t('preferences.display.phosphorDescription')}
              >
                <div className="flex items-center gap-3 w-full">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={draft.phosphor}
                    onChange={event =>
                      setDraftValue('phosphor', Number(event.target.value))
                    }
                    className="terminal-range"
                    aria-label={t('preferences.display.phosphor')}
                  />
                  <span className="text-xs text-[color:var(--wy-text-secondary)] w-10 text-right">
                    {draft.phosphor}%
                  </span>
                </div>
              </SettingsRow>

              <SettingsRow label={t('preferences.display.scanlines')}>
                <ToggleButton
                  active={draft.scanlines}
                  onClick={() => setToggle('scanlines')(!draft.scanlines)}
                  label={draft.scanlines ? 'ON' : 'OFF'}
                />
              </SettingsRow>

              <SettingsRow label={t('preferences.display.glow')}>
                <ToggleButton
                  active={draft.glow}
                  onClick={() => setToggle('glow')(!draft.glow)}
                  label={draft.glow ? 'ON' : 'OFF'}
                />
              </SettingsRow>

              <SettingsRow label={t('preferences.display.fontShape')}>
                <select
                  value={fontShapeValue}
                  onChange={event =>
                    setDraftValue('font_shape', event.target.value)
                  }
                  className={cn(
                    'terminal-box h-9 w-full bg-transparent px-2 text-xs tracking-[0.2em]',
                    'text-foreground'
                  )}
                >
                  <option value="normal">
                    {t('preferences.display.fontShape.normal')}
                  </option>
                  <option value="condensed">
                    {t('preferences.display.fontShape.condensed')}
                  </option>
                  <option value="wide">
                    {t('preferences.display.fontShape.wide')}
                  </option>
                </select>
              </SettingsRow>
            </SettingsSection>

            <SettingsSection title={t('preferences.sections.system')}>
              <SettingsRow label={t('preferences.appearance.colorTheme')}>
                <select
                  value={draft.theme}
                  onChange={event =>
                    setDraftValue(
                      'theme',
                      event.target.value as NormalizedPreferences['theme']
                    )
                  }
                  className={cn(
                    'terminal-box h-9 w-full bg-transparent px-2 text-xs tracking-[0.2em]',
                    'text-foreground'
                  )}
                >
                  <option value="light">
                    {t('preferences.appearance.theme.light')}
                  </option>
                  <option value="dark">
                    {t('preferences.appearance.theme.dark')}
                  </option>
                  <option value="system">
                    {t('preferences.appearance.theme.system')}
                  </option>
                </select>
              </SettingsRow>

              <SettingsRow label={t('preferences.appearance.language')}>
                <select
                  value={languageValue}
                  onChange={event =>
                    setDraftValue(
                      'language',
                      event.target.value === 'system'
                        ? null
                        : event.target.value
                    )
                  }
                  className={cn(
                    'terminal-box h-9 w-full bg-transparent px-2 text-xs tracking-[0.2em]',
                    'text-foreground'
                  )}
                >
                  <option value="system">
                    {t('preferences.appearance.language.system')}
                  </option>
                  {availableLanguages.map(lang => (
                    <option key={lang} value={lang}>
                      {languageNames[lang] ?? lang}
                    </option>
                  ))}
                </select>
              </SettingsRow>
            </SettingsSection>
          </div>

          <StatusBar
            shortcuts={[{ key: 'TAB', label: t('preferences.actions.focus') }]}
            rightShortcuts={[
              { key: 'F10', label: t('preferences.actions.apply') },
              { key: 'F9', label: t('preferences.actions.revert') },
              { key: 'ESC', label: t('preferences.actions.exit') },
            ]}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface ToggleButtonProps {
  active: boolean
  label: string
  onClick: () => void
}

function ToggleButton({ active, label, onClick }: ToggleButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'terminal-box h-9 px-4 text-xs tracking-[0.3em] transition-colors',
        active
          ? 'border-[color:var(--wy-green)] text-foreground'
          : 'text-[color:var(--wy-text-secondary)]'
      )}
    >
      {label}
    </button>
  )
}
