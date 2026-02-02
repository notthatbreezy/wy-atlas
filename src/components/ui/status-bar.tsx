import { cn } from '@/lib/utils'

export interface StatusBarShortcut {
  key: string
  label: string
}

export interface StatusBarProps {
  shortcuts: StatusBarShortcut[]
  rightShortcuts?: StatusBarShortcut[]
  className?: string
}

export function StatusBar({
  shortcuts,
  rightShortcuts = [],
  className,
}: StatusBarProps) {
  return (
    <div className={cn('terminal-box m-2 mt-0 px-4 py-2 text-sm', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {shortcuts.map(shortcut => (
            <span key={`${shortcut.key}:${shortcut.label}`}>
              {shortcut.key}:{shortcut.label}
            </span>
          ))}
        </div>
        {rightShortcuts.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[color:var(--wy-text-secondary)]">
            {rightShortcuts.map(shortcut => (
              <span key={`${shortcut.key}:${shortcut.label}`}>
                {shortcut.key}:{shortcut.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
