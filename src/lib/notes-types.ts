// Type definitions for sticky notes

export type NoteColor =
  | 'yellow'
  | 'pink'
  | 'blue'
  | 'green'
  | 'purple'
  | 'orange'
  | 'gray'
export type NotePriority = 'low' | 'med' | 'high' | 'crit'

export interface NoteMetadata {
  id: string
  filename: string
  title: string
  created_at: string
  modified_at: string
  color: NoteColor
  priority: NotePriority
  tags: string[]
  pinned: boolean
}

export interface Note {
  id: string
  content: string
  title: string
  created_at: string
  modified_at: string
  color: NoteColor
  priority: NotePriority
  tags: string[]
  pinned: boolean
}
