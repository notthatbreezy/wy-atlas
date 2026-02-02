import { invoke } from '@tauri-apps/api/core'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  Note,
  NoteMetadata,
  NoteColor,
  NotePriority,
} from '../lib/notes-types'

export function useNotes() {
  return useQuery<NoteMetadata[]>({
    queryKey: ['notes'],
    queryFn: async () => {
      return await invoke<NoteMetadata[]>('get_all_notes')
    },
  })
}

export function useNote(id: string | null) {
  return useQuery<Note>({
    queryKey: ['note', id],
    queryFn: async () => {
      if (!id) throw new Error('No note ID provided')
      return await invoke<Note>('get_note', { id })
    },
    enabled: !!id,
  })
}

export function useCreateNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      return await invoke<Note>('create_note')
    },
    onSuccess: note => {
      queryClient.invalidateQueries({ queryKey: ['notes'] })
      queryClient.invalidateQueries({ queryKey: ['note', note.id] })
    },
  })
}

export function useUpdateNoteContent() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) => {
      await invoke('update_note_content', { id, content })
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['notes'] })
      queryClient.invalidateQueries({ queryKey: ['note', id] })
    },
  })
}

export function useUpdateNoteMetadata() {
  const queryClient = useQueryClient()

  return useMutation<
    undefined,
    unknown,
    {
      id: string
      color?: NoteColor
      title?: string
      priority?: NotePriority
      tags?: string[]
      pinned?: boolean
    }
  >({
    mutationFn: async ({
      id,
      color,
      title,
      priority,
      tags,
      pinned,
    }: {
      id: string
      color?: NoteColor
      title?: string
      priority?: NotePriority
      tags?: string[]
      pinned?: boolean
    }) => {
      await invoke('update_note_metadata', {
        id,
        color,
        title,
        priority,
        tags,
        pinned,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] })
    },
  })
}

export function useDeleteNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await invoke('delete_note', { id })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] })
    },
  })
}

export function useSearchNotes() {
  return useMutation({
    mutationFn: async (query: string) => {
      return await invoke<Note[]>('search_notes', { query })
    },
  })
}
