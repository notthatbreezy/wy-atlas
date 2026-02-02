import type { NoteMetadata, NotePriority } from '@/lib/notes-types'
import { cn } from '@/lib/utils'
import { Pin, Trash2 } from 'lucide-react'

interface LogEntryProps {
  note: NoteMetadata
  logNumber: number
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onDelete: () => void
  onTogglePin: () => void
}

const priorityColor: Record<NotePriority, string> = {
  low: 'text-[color:var(--wy-text-secondary)]',
  med: 'text-[color:var(--wy-amber)]',
  high: 'text-[color:var(--wy-red)]',
  crit: 'text-[color:var(--wy-red)]',
}
const priorityIndicator: Record<NotePriority, string> = {
  low: 'bg-[color:var(--wy-green-dim)]',
  med: 'bg-[color:var(--wy-amber)]',
  high: 'bg-[color:var(--wy-red)]',
  crit: 'bg-[color:var(--wy-red)]',
}

export function LogEntry({
  note,
  logNumber,
  selected,
  onSelect,
  onOpen,
  onDelete,
  onTogglePin,
}: LogEntryProps) {
  const title = formatTitle(note.title, note.filename)
  const priority = note.priority
  const date = new Date(note.modified_at).toISOString().slice(0, 10)

  return (
    <div
      className={cn(
        'terminal-box px-3 py-2 cursor-pointer transition-colors',
        selected && 'active'
      )}
      onClick={() => {
        onSelect()
        onOpen()
      }}
      aria-selected={selected}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'h-6 w-2 rounded-sm border border-transparent',
            priorityIndicator[priority],
            selected &&
              'border-[color:var(--wy-amber)] cursor-glow shadow-[0_0_8px_rgba(255,153,0,0.35)]'
          )}
          aria-hidden="true"
        />
        <div className="flex-1 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-3 text-sm">
              <span className="text-[color:var(--wy-text-secondary)]">
                LOG {String(logNumber).padStart(4, '0')}
              </span>
              <span className="truncate">{title}</span>
            </div>
            <div className="text-xs text-[color:var(--wy-text-secondary)] mt-1">
              PRIORITY:{' '}
              <span className={priorityColor[priority]}>
                {priority.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-[color:var(--wy-text-secondary)]">
            <span>{date}</span>
            <button
              type="button"
              className="h-7 w-7 flex items-center justify-center hover:text-foreground"
              onClick={event => {
                event.stopPropagation()
                onTogglePin()
              }}
              aria-label="Toggle pin"
              title="Pin"
            >
              <Pin
                className={cn('h-3.5 w-3.5', note.pinned && 'fill-current')}
              />
            </button>
            <button
              type="button"
              className="h-7 w-7 flex items-center justify-center hover:text-[color:var(--wy-red)]"
              onClick={event => {
                event.stopPropagation()
                onDelete()
              }}
              aria-label="Delete log"
              title="Purge"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function formatTitle(title: string, filename: string): string {
  if (title.trim().length > 0) return title.toUpperCase()
  const base = filename.replace(/\.md$/i, '').replace(/[_-]+/g, ' ')
  return base.trim().length > 0 ? base.toUpperCase() : 'UNTITLED LOG'
}
