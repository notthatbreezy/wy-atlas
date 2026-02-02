import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { commands, unwrapResult } from '@/lib/tauri-bindings'
import type { Entity, EntityFilter } from '@/lib/tauri-bindings'

export function useEntities(filter: EntityFilter) {
  return useQuery({
    queryKey: ['entities', filter],
    queryFn: async () => unwrapResult(await commands.getEntities(filter)),
  })
}

export function useEntity(id: string | null) {
  return useQuery({
    queryKey: ['entity', id],
    queryFn: async () => {
      if (!id) {
        throw new Error('No entity ID provided')
      }
      const entities = unwrapResult(await commands.getEntities({}))
      const entity = entities.find(item => item.id === id)
      if (!entity) {
        throw new Error(`Entity not found: ${id}`)
      }
      return entity
    },
    enabled: !!id,
  })
}

export function useCreateEntity() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (entity: Entity) =>
      unwrapResult(await commands.createEntity(entity)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entities'] })
    },
  })
}

export function useUpdateEntity() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (entity: Entity) =>
      unwrapResult(await commands.updateEntity(entity)),
    onSuccess: (_, entity) => {
      queryClient.invalidateQueries({ queryKey: ['entities', entity.id] })
      queryClient.invalidateQueries({ queryKey: ['entities'] })
    },
  })
}

export function useDeleteEntity() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) =>
      unwrapResult(await commands.deleteEntity(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entities'] })
    },
  })
}
