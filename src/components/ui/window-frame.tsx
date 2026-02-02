import { cn } from '@/lib/utils'

export interface StatusInfo {
  link?: 'OK' | 'WARN' | 'ERR'
  phosphor?: number
  rec?: string
}

export interface WindowFrameProps {
  title?: string
  subtitle: string
  breadcrumb?: string
  status?: StatusInfo
  showScanlines?: boolean
  onNew?: () => void
  onConfig?: () => void
  onClose?: () => void
  children: React.ReactNode
  className?: string
}

export function WindowFrame({
  title = 'WY-NOTES',
  subtitle,
  breadcrumb,
  status,
  showScanlines = false,
  onNew,
  onConfig,
  onClose,
  children,
  className,
}: WindowFrameProps) {
  return (
    <div
      className={cn(
        'h-screen flex flex-col text-foreground bg-background',
        showScanlines && 'scanlines',
        className
      )}
    >
      <div className="terminal-box m-2 mb-0" data-tauri-drag-region>
        <div className="px-4 py-3 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl glow tracking-wider">
              <span>{title}</span>{' '}
              <span className="text-[color:var(--wy-text-secondary)]">::</span>{' '}
              <span>{subtitle}</span>
            </h1>
            {breadcrumb ? (
              <div className="text-sm text-[color:var(--wy-text-secondary)] mt-1">
                {breadcrumb}
              </div>
            ) : null}
          </div>

          <div className="flex items-start gap-3">
            {status ? (
              <div className="text-xs text-[color:var(--wy-text-secondary)] text-right">
                <div className="flex items-center gap-2 justify-end">
                  {status.link ? (
                    <span>
                      LINK:{' '}
                      <span
                        className={
                          status.link === 'ERR'
                            ? 'text-[color:var(--wy-red)]'
                            : status.link === 'WARN'
                              ? 'text-[color:var(--wy-amber)]'
                              : 'text-[color:var(--wy-green)]'
                        }
                      >
                        {status.link}
                      </span>
                    </span>
                  ) : null}
                  {typeof status.phosphor === 'number' ? (
                    <span>PHOS:{status.phosphor}%</span>
                  ) : null}
                  {status.rec ? <span>REC:{status.rec}</span> : null}
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              {onNew ? (
                <button
                  type="button"
                  onClick={onNew}
                  className="w-10 h-10 terminal-box flex items-center justify-center hover:border-[color:var(--wy-green)]"
                  aria-label="New log"
                >
                  +
                </button>
              ) : null}
              {onConfig ? (
                <button
                  type="button"
                  onClick={onConfig}
                  className="w-12 h-10 terminal-box flex items-center justify-center text-xs hover:border-[color:var(--wy-green)]"
                  aria-label="Configure"
                >
                  CFG
                </button>
              ) : null}
              {onClose ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-10 h-10 flex items-center justify-center text-[color:var(--wy-text-secondary)] hover:text-[color:var(--wy-red)]"
                  aria-label="Close"
                >
                  X
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden m-2 mt-2">{children}</div>
    </div>
  )
}
