import { useEffect, useState } from 'react'
import {
  useNotes,
  useCreateNote,
  useDeleteNote,
  useUpdateNoteMetadata,
} from '@/hooks/useNotes'
import { LogEntry } from './LogEntry'
import { EntityList } from '@/components/entity/EntityList'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Plus } from 'lucide-react'
import type { NoteMetadata } from '@/lib/notes-types'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { WindowFrame } from '../ui/window-frame'
import { StatusBar } from '../ui/status-bar'
import { PreferencesDialog } from '@/components/preferences/PreferencesDialog'
import { useUIStore } from '@/store/ui-store'
import { useQueryClient } from '@tanstack/react-query'
import { usePreferences } from '@/services/preferences'

type SortField = 'date' | 'priority' | 'number'
type SortDir = 'asc' | 'desc'

export function LogIndex() {
  const { data: notes, isLoading } = useNotes()
  const createNote = useCreateNote()
  const deleteNote = useDeleteNote()
  const updateMetadata = useUpdateNoteMetadata()
  const queryClient = useQueryClient()
  const { data: preferences } = usePreferences()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<SortField>('date')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [viewMode, setViewMode] = useState<'logs' | 'entities'>('logs')
  const [schemaFilter, setSchemaFilter] = useState<Set<string>>(new Set())
  const [entityFocus, setEntityFocus] = useState<'list' | 'action' | 'detail'>(
    'list'
  )
  const setPreferencesOpen = useUIStore(state => state.setPreferencesOpen)

  const handleCreateNote = async () => {
    const note = await createNote.mutateAsync()
    // Open the note in a new window
    await invoke('open_note_window', {
      noteId: note.id,
      pinned: false,
    })
  }

  const handleTogglePin = (note: NoteMetadata) => {
    updateMetadata.mutate({
      id: note.id,
      pinned: !note.pinned,
    })
  }

  const filteredNotes = notes?.filter(note => {
    if (!searchQuery) return true
    const query = searchQuery.toLowerCase()
    const title = note.title.toLowerCase()
    return (
      title.includes(query) ||
      note.tags.some(tag => tag.toLowerCase().includes(query))
    )
  })
  const logNumbers = new Map<string, number>()
  const orderedByCreated = (notes ?? [])
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  orderedByCreated.forEach((note, index) => {
    logNumbers.set(note.id, index + 1)
  })
  const priorityRank = (note: NoteMetadata): number => {
    switch (note.priority) {
      case 'crit':
        return 3
      case 'high':
        return 2
      case 'med':
        return 1
      default:
        return 0
    }
  }
  const sortedNotes = (filteredNotes ?? []).slice().sort((a, b) => {
    if (sortBy === 'priority') {
      const diff = priorityRank(b) - priorityRank(a)
      return sortDir === 'asc' ? -diff : diff
    }
    if (sortBy === 'number') {
      const diff = a.created_at.localeCompare(b.created_at)
      return sortDir === 'asc' ? diff : -diff
    }
    const diff = a.modified_at.localeCompare(b.modified_at)
    return sortDir === 'asc' ? diff : -diff
  })
  const effectiveSelectedId = selectedId ?? sortedNotes[0]?.id ?? null
  let currentWindow: ReturnType<typeof getCurrentWebviewWindow> | null = null
  try {
    currentWindow = getCurrentWebviewWindow()
  } catch {
    currentWindow = null
  }

  const handleClose = () => currentWindow?.close()
  const sortLabel =
    sortBy === 'priority' ? 'PRIORITY' : sortBy === 'number' ? 'NUMBER' : 'DATE'
  const sortArrow = sortDir === 'asc' ? '↑' : '↓'
  const handleToggleSort = () => {
    if (sortBy === 'date') {
      setSortBy('priority')
      setSortDir('desc')
      return
    }
    if (sortBy === 'priority') {
      setSortBy('number')
      setSortDir('desc')
      return
    }
    setSortBy('date')
    setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
  }

  useEffect(() => {
    let unlisten: (() => void) | undefined
    listen('notes-updated', () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] })
    })
      .then(stop => {
        unlisten = stop
      })
      .catch(() => undefined)

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F6') {
        event.preventDefault()
        setViewMode(prev => (prev === 'logs' ? 'entities' : 'logs'))
        return
      }

      if (viewMode !== 'logs') {
        return
      }

      if (event.key === 'ArrowDown') {
        if (sortedNotes.length === 0) return
        event.preventDefault()
        const currentIndex = sortedNotes.findIndex(
          note => note.id === effectiveSelectedId
        )
        const nextIndex =
          currentIndex === -1
            ? 0
            : Math.min(currentIndex + 1, sortedNotes.length - 1)
        const nextNote = sortedNotes[nextIndex]
        if (nextNote) {
          setSelectedId(nextNote.id)
        }
        return
      }
      if (event.key === 'ArrowUp') {
        if (sortedNotes.length === 0) return
        event.preventDefault()
        const currentIndex = sortedNotes.findIndex(
          note => note.id === effectiveSelectedId
        )
        const nextIndex =
          currentIndex === -1 ? 0 : Math.max(currentIndex - 1, 0)
        const nextNote = sortedNotes[nextIndex]
        if (nextNote) {
          setSelectedId(nextNote.id)
        }
        return
      }
      if (event.key === 'F1') {
        event.preventDefault()
        createNote
          .mutateAsync()
          .then(note => {
            return invoke('open_note_window', {
              noteId: note.id,
              pinned: false,
            })
          })
          .catch(() => undefined)
        return
      }
      if (event.key === 'F2') {
        const currentNote = sortedNotes.find(
          note => note.id === effectiveSelectedId
        )
        if (currentNote) {
          event.preventDefault()
          invoke('open_note_window', {
            noteId: currentNote.id,
            pinned: currentNote.pinned,
          }).catch(() => undefined)
        }
        return
      }
      if (event.key === 'F4') {
        const currentNote = sortedNotes.find(
          note => note.id === effectiveSelectedId
        )
        if (currentNote) {
          event.preventDefault()
          invoke('close_note_window', { noteId: currentNote.id })
            .catch(() => undefined)
            .finally(() => {
              deleteNote.mutate(currentNote.id)
            })
        }
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        try {
          getCurrentWebviewWindow().close()
        } catch {
          // ignore
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (unlisten) {
        unlisten()
      }
    }
  }, [
    createNote,
    deleteNote,
    effectiveSelectedId,
    queryClient,
    sortedNotes,
    viewMode,
  ])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-muted-foreground">Loading notes...</p>
      </div>
    )
  }

  const rightShortcuts =
    viewMode === 'logs'
      ? [
          { key: '↑↓', label: 'SELECT' },
          { key: 'F1', label: 'NEW' },
          { key: 'F2', label: 'OPEN' },
          { key: 'F6', label: 'SWITCH' },
        ]
      : entityFocus === 'detail'
        ? [
            { key: 'E', label: 'CLOSE' },
            { key: 'TAB', label: 'NEXT' },
            { key: 'SHIFT+TAB', label: 'PREV' },
            { key: 'F6', label: 'SWITCH' },
          ]
        : entityFocus === 'action'
          ? [
              { key: 'A', label: 'ADD' },
              { key: 'ENTER', label: 'DETAIL' },
              { key: '↑↓', label: 'SELECT' },
              { key: 'F6', label: 'SWITCH' },
            ]
          : [
              { key: '↑↓', label: 'SELECT' },
              { key: 'A', label: 'ADD' },
              { key: 'E', label: 'DETAIL' },
              { key: 'F6', label: 'SWITCH' },
            ]

  return (
    <WindowFrame
      subtitle="LOG INDEX"
      breadcrumb="LOCAL CACHE"
      status={{ link: 'OK', phosphor: preferences?.phosphor ?? 88 }}
      onNew={handleCreateNote}
      onConfig={() => setPreferencesOpen(true)}
      onClose={handleClose}
    >
      <div className="flex h-full flex-col gap-2">
        <div
          className="terminal-box flex-1 flex flex-col overflow-hidden"
          onFocusCapture={event => {
            if (viewMode !== 'entities') return
            const target = event.target as HTMLElement
            const scope = target
              .closest('[data-focus-scope]')
              ?.getAttribute('data-focus-scope')
            if (scope === 'filters') setEntityFocus('list')
            if (scope === 'detail') setEntityFocus('detail')
          }}
        >
          <div
            className="px-3 py-2 border-b border-[color:var(--wy-border)]"
            data-focus-scope="filters"
          >
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={viewMode === 'logs' ? 'default' : 'outline'}
                  className="h-9 px-3 text-xs terminal-focus-ring"
                  onClick={() => setViewMode('logs')}
                >
                  LOG INDEX
                </Button>
                <Button
                  type="button"
                  variant={viewMode === 'entities' ? 'default' : 'outline'}
                  className="h-9 px-3 text-xs terminal-focus-ring"
                  onClick={() => setViewMode('entities')}
                >
                  ENTITY INDEX
                </Button>
              </div>

              {viewMode === 'logs' ? (
                <div className="flex-1 flex items-center gap-2">
                  <span className="text-xs text-[color:var(--wy-text-secondary)]">
                    QUERY:
                  </span>
                  <div className="flex-1 max-w-sm">
                    <Input
                      type="text"
                      className="h-9 bg-transparent border-[color:var(--wy-border)] text-foreground terminal-focus-ring"
                      value={searchQuery}
                      onChange={event => setSearchQuery(event.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              {viewMode === 'logs' ? (
                <button
                  type="button"
                  onClick={handleToggleSort}
                  className="text-xs text-[color:var(--wy-text-secondary)] hover:text-foreground terminal-focus-ring"
                >
                  SORT:{sortLabel}
                  {sortArrow}
                </button>
              ) : null}

              {viewMode === 'logs' ? (
                <Button
                  onClick={handleCreateNote}
                  className="h-9 px-3 border border-[color:var(--wy-border)] bg-transparent text-foreground hover:border-[color:var(--wy-green)] hover:bg-transparent terminal-focus-ring"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  NEW LOG
                </Button>
              ) : null}
            </div>
          </div>

          {viewMode === 'logs' ? (
            <div className="flex-1 overflow-auto p-3">
              {sortedNotes.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {sortedNotes.map((note, index) => (
                    <LogEntry
                      key={note.id}
                      note={note}
                      logNumber={
                        logNumbers.get(note.id) ?? sortedNotes.length - index
                      }
                      selected={effectiveSelectedId === note.id}
                      onSelect={() => setSelectedId(note.id)}
                      onOpen={() =>
                        invoke('open_note_window', {
                          noteId: note.id,
                          pinned: note.pinned,
                        }).catch(() => undefined)
                      }
                      onDelete={() => {
                        invoke('close_note_window', { noteId: note.id })
                          .catch(() => undefined)
                          .finally(() => {
                            deleteNote.mutate(note.id)
                          })
                      }}
                      onTogglePin={() => handleTogglePin(note)}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center py-10">
                  <p className="text-[color:var(--wy-text-secondary)]">
                    {searchQuery
                      ? 'No notes found'
                      : 'No notes yet. Create your first note!'}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-auto p-3">
              <EntityList
                schemaFilter={schemaFilter}
                onToggleSchema={schemaId => {
                  setSchemaFilter(prev => {
                    const next = new Set(prev)
                    if (next.has(schemaId)) {
                      next.delete(schemaId)
                    } else {
                      next.add(schemaId)
                    }
                    return next
                  })
                }}
                onResetFilter={() => setSchemaFilter(new Set())}
                onFocusChange={setEntityFocus}
              />
            </div>
          )}
        </div>

        <StatusBar
          className="m-0"
          shortcuts={[
            { key: 'F1', label: 'NEW' },
            { key: 'F2', label: 'OPEN' },
            { key: 'F3', label: 'ARCHIVE' },
            { key: 'F4', label: 'PURGE' },
            { key: 'ESC', label: 'EXIT' },
          ]}
          rightShortcuts={rightShortcuts}
        />
      </div>
      <PreferencesDialog />
    </WindowFrame>
  )
}
