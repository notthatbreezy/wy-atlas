import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface SettingsRowProps {
  label: string
  children: ReactNode
  description?: string
  className?: string
}

interface SettingsSectionProps {
  title: string
  children: ReactNode
  className?: string
}

export function SettingsRow({
  label,
  children,
  description,
  className,
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        'grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,240px)] items-center',
        className
      )}
    >
      <div>
        <div className="text-xs tracking-[0.25em] text-[color:var(--wy-text-secondary)]">
          {label}
        </div>
        {description ? (
          <div className="text-[11px] text-[color:var(--wy-text-secondary)]">
            {description}
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2">{children}</div>
    </div>
  )
}

export function SettingsSection({
  title,
  children,
  className,
}: SettingsSectionProps) {
  return (
    <div className={cn('terminal-box p-3', className)}>
      <div className="text-xs tracking-[0.3em] text-[color:var(--wy-text-secondary)]">
        {title}
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  )
}
