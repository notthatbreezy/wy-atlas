import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { commands, unwrapResult } from '@/lib/tauri-bindings'
import type { EntitySchema } from '@/lib/tauri-bindings'

export function useEntitySchemas() {
  return useQuery({
    queryKey: ['entity-schemas'],
    queryFn: async () => unwrapResult(await commands.getEntitySchemas()),
  })
}

export function useUpsertEntitySchema() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (schema: EntitySchema) =>
      unwrapResult(await commands.upsertEntitySchema(schema)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity-schemas'] })
    },
  })
}

export function useDeleteEntitySchema() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) =>
      unwrapResult(await commands.deleteEntitySchema(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity-schemas'] })
    },
  })
}
