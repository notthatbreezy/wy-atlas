import { useMemo, useRef, useState } from 'react'
import {
  useNote,
  useUpdateNoteContent,
  useUpdateNoteMetadata,
} from '../hooks/useNotes'
import { NoteEditor } from './NoteEditor'
import { Button } from './ui/button'
import { Pin, Tag, X } from 'lucide-react'
import { Input } from './ui/input'
import type { Note, NotePriority } from '../lib/notes-types'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { invoke } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './ui/alert-dialog'
import { useDeleteNote } from '../hooks/useNotes'

interface NoteEditorWindowProps {
  noteId: string | null
}

export function NoteEditorWindow({ noteId }: NoteEditorWindowProps) {
  const { data: note, isLoading } = useNote(noteId)

  if (isLoading || !note || !noteId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-muted-foreground">Loading note...</p>
      </div>
    )
  }

  return <NoteEditorWindowInner key={note.id} note={note} noteId={noteId} />
}

interface NoteEditorWindowInnerProps {
  note: Note
  noteId: string
}

function NoteEditorWindowInner({ note, noteId }: NoteEditorWindowInnerProps) {
  const updateContent = useUpdateNoteContent()
  const updateMetadata = useUpdateNoteMetadata()
  const deleteNote = useDeleteNote()
  const [content, setContent] = useState(() => note.content)
  const [title, setTitle] = useState(() => note.title)
  const [priority, setPriority] = useState<NotePriority>(() => note.priority)
  const [showTagInput, setShowTagInput] = useState(false)
  const [newTag, setNewTag] = useState('')
  const [isPinned, setIsPinned] = useState(() => note.pinned)
  const [editedFlicker, setEditedFlicker] = useState(false)
  const saveTitleTimeoutRef = useRef<number | null>(null)
  const flickerTimeoutRef = useRef<number | null>(null)

  const currentWindow = getCurrentWebviewWindow()
  const priorityOptions = useMemo<NotePriority[]>(
    () => ['low', 'med', 'high', 'crit'],
    []
  )

  const handleContentChange = (newContent: string) => {
    setContent(newContent)
    // Debounced save
    const timeoutId = setTimeout(() => {
      updateContent.mutate({ id: noteId, content: newContent })
    }, 400)
    return () => clearTimeout(timeoutId)
  }

  const triggerEditedFlicker = () => {
    if (flickerTimeoutRef.current) {
      window.clearTimeout(flickerTimeoutRef.current)
    }
    setEditedFlicker(true)
    flickerTimeoutRef.current = window.setTimeout(() => {
      setEditedFlicker(false)
    }, 240)
  }

  const handleTitleChange = (value: string) => {
    setTitle(value)
    if (saveTitleTimeoutRef.current) {
      window.clearTimeout(saveTitleTimeoutRef.current)
    }
    saveTitleTimeoutRef.current = window.setTimeout(() => {
      updateMetadata.mutate(
        { id: noteId, title: value },
        {
          onSuccess: () => {
            emit('notes-updated')
            triggerEditedFlicker()
          },
        }
      )
    }, 350)
  }

  const handlePriorityChange = (nextPriority: NotePriority) => {
    setPriority(nextPriority)
    updateMetadata.mutate(
      { id: noteId, priority: nextPriority },
      {
        onSuccess: () => {
          emit('notes-updated')
          triggerEditedFlicker()
        },
      }
    )
  }

  const handleAddTag = () => {
    if (newTag.trim()) {
      const tags = [...note.tags, newTag.trim()]
      updateMetadata.mutate(
        { id: noteId, tags },
        {
          onSuccess: () => {
            emit('notes-updated')
            triggerEditedFlicker()
          },
        }
      )
      setNewTag('')
      setShowTagInput(false)
    }
  }

  const handleTogglePin = async () => {
    try {
      const label = currentWindow.label
      await invoke('toggle_window_pin', { windowLabel: label })
      const newPinned = !isPinned
      setIsPinned(newPinned)
      updateMetadata.mutate(
        { id: noteId, pinned: newPinned },
        {
          onSuccess: () => {
            emit('notes-updated')
            triggerEditedFlicker()
          },
        }
      )
    } catch (error) {
      console.error('Failed to toggle pin:', error)
    }
  }

  const handleClose = async () => {
    await currentWindow.close()
  }

  const handlePurge = async () => {
    try {
      await invoke('close_note_window', { noteId })
    } catch {
      // ignore
    }
    deleteNote.mutate(noteId)
    await currentWindow.close()
  }

  const formattedTags =
    note.tags.length > 0
      ? note.tags.map(tag => `[${tag.toUpperCase()}]`).join(' ')
      : '[NONE]'
  const formattedDate = new Date(note.modified_at).toISOString().slice(0, 10)

  return (
    <div className="flex flex-col h-screen bg-background text-foreground">
      <div className="px-3 py-2 border-b border-[color:var(--wy-border)] flex-shrink-0">
        <div
          className="flex items-center justify-between gap-3"
          data-tauri-drag-region
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Input
              value={title}
              onChange={event => handleTitleChange(event.target.value)}
              placeholder="UNTITLED LOG"
              className={`h-9 bg-transparent border-[color:var(--wy-border)] text-foreground tracking-wider ${
                editedFlicker ? 'edited-flicker' : ''
              }`}
              style={{
                fontFamily: '"IBM Plex Sans", sans-serif',
                fontSize: '18px',
              }}
            />
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={handleTogglePin}
              title={isPinned ? 'Unpin window' : 'Pin window on top'}
            >
              <Pin className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`} />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setShowTagInput(!showTagInput)}
              title="Add tag"
            >
              <Tag className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={handleClose}
              title="Close window"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 mt-2 text-xs text-[color:var(--wy-text-secondary)]">
          <div className="flex items-center gap-3">
            <span>DATE: {formattedDate}</span>
            <span className="truncate">TAGS: {formattedTags}</span>
          </div>
          <div className="flex items-center gap-2">
            {priorityOptions.map(option => (
              <button
                key={option}
                type="button"
                onClick={() => handlePriorityChange(option)}
                className={`terminal-box px-2 py-1 text-xs ${
                  priority === option ? 'active' : ''
                }`}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {showTagInput ? (
          <div className="mt-2 flex items-center gap-2">
            <Input
              type="text"
              placeholder="NEW TAG"
              className="h-8 w-48 bg-transparent border-[color:var(--wy-border)] text-foreground terminal-focus-ring"
              value={newTag}
              onChange={e => setNewTag(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  handleAddTag()
                } else if (e.key === 'Escape') {
                  setShowTagInput(false)
                  setNewTag('')
                }
              }}
              autoFocus
            />
            <Button size="sm" onClick={handleAddTag}>
              ADD
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setShowTagInput(false)
                setNewTag('')
              }}
            >
              CANCEL
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex-1 overflow-hidden p-3">
        <NoteEditor value={content} onChange={handleContentChange} />
      </div>

      <div className="border-t border-[color:var(--wy-border)] px-3 py-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          {['EMPH', 'ITAL', 'UL', 'STRK', 'LIST', 'ATTACH'].map(action => (
            <button
              key={action}
              type="button"
              className="terminal-box px-2 py-1"
            >
              {action}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="terminal-box px-2 py-1">
            PRINT
          </button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="terminal-box px-2 py-1 text-[color:var(--wy-red)] border-[color:var(--wy-red)]"
              >
                PURGE
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="terminal-box border-[color:var(--wy-red)] bg-[color:var(--wy-black)] text-foreground">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-[color:var(--wy-red)] text-center">
                  PURGE LOG {String(noteId).slice(0, 6).toUpperCase()}?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-[color:var(--wy-text-secondary)] text-center">
                  This will permanently delete the log entry.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="sm:justify-between">
                <AlertDialogCancel className="terminal-box border-[color:var(--wy-border)] bg-transparent text-foreground">
                  CANCEL [N]
                </AlertDialogCancel>
                <AlertDialogAction
                  className="terminal-box border-[color:var(--wy-red)] bg-transparent text-[color:var(--wy-red)]"
                  onClick={handlePurge}
                >
                  CONFIRM [Y]
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  )
}
