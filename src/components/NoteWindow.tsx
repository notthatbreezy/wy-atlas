import { useRef, useState } from 'react'
import {
  useNote,
  useUpdateNoteContent,
  useUpdateNoteMetadata,
} from '../hooks/useNotes'
import { NoteEditor } from './NoteEditor'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { X, Tag } from 'lucide-react'
import { Input } from './ui/input'
import { emit } from '@tauri-apps/api/event'
import type { Note, NotePriority } from '../lib/notes-types'

interface NoteWindowProps {
  noteId: string
  onClose: () => void
}

export function NoteWindow({ noteId, onClose }: NoteWindowProps) {
  const { data: note, isLoading } = useNote(noteId)

  if (isLoading || !note) {
    return null
  }

  return (
    <NoteWindowInner
      key={note.id}
      note={note}
      noteId={noteId}
      onClose={onClose}
    />
  )
}

interface NoteWindowInnerProps {
  note: Note
  noteId: string
  onClose: () => void
}

function NoteWindowInner({ note, noteId, onClose }: NoteWindowInnerProps) {
  const updateContent = useUpdateNoteContent()
  const updateMetadata = useUpdateNoteMetadata()
  const [content, setContent] = useState(() => note.content)
  const [title, setTitle] = useState(() => note.title)
  const [priority, setPriority] = useState<NotePriority>(() => note.priority)
  const [showTagInput, setShowTagInput] = useState(false)
  const [newTag, setNewTag] = useState('')
  const [editedFlicker, setEditedFlicker] = useState(false)
  const flickerTimeoutRef = useRef<number | null>(null)
  const priorityOptions: NotePriority[] = ['low', 'med', 'high', 'crit']

  const handleContentChange = (newContent: string) => {
    setContent(newContent)
    // Debounced save
    const timeoutId = setTimeout(() => {
      updateContent.mutate({ id: noteId, content: newContent })
    }, 500)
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
    updateMetadata.mutate(
      { id: noteId, title: value },
      {
        onSuccess: () => {
          emit('notes-updated')
          triggerEditedFlicker()
        },
      }
    )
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

  const handleRemoveTag = (tagToRemove: string) => {
    const tags = note.tags.filter(tag => tag !== tagToRemove)
    updateMetadata.mutate(
      { id: noteId, tags },
      {
        onSuccess: () => {
          emit('notes-updated')
          triggerEditedFlicker()
        },
      }
    )
  }

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl h-[80vh] p-0">
        <DialogHeader
          className="px-6 pt-6 pb-4 border-b"
          data-tauri-drag-region
        >
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="sr-only">Edit Note</DialogTitle>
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
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowTagInput(!showTagInput)}
              >
                <Tag className="h-4 w-4" />
              </Button>

              <Button variant="ghost" size="icon" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-2 mt-3">
            {note.tags.map(tag => (
              <Badge key={tag} variant="secondary" className="gap-1">
                {tag}
                <button
                  onClick={() => handleRemoveTag(tag)}
                  className="ml-1 hover:text-destructive"
                >
                  ×
                </button>
              </Badge>
            ))}
            {showTagInput && (
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="New tag..."
                  className="h-7 w-32"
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
                  Add
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
          <div className="flex items-center gap-2 px-6 pt-3">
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
          <div className="h-full px-6 pb-6 pt-3">
            <NoteEditor value={content} onChange={handleContentChange} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
