import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { commands, unwrapResult } from '@/lib/tauri-bindings'
import type { EntityCatalogExport } from '@/lib/tauri-bindings'

export function useEntityCatalogs() {
  return useQuery({
    queryKey: ['entity-catalogs'],
    queryFn: async () => unwrapResult(await commands.listEntityCatalogs()),
  })
}

export function useCreateEntityCatalog() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: {
      name: string
      description?: string | null
      setActive: boolean
    }) =>
      unwrapResult(
        await commands.createEntityCatalog(
          payload.name,
          payload.description ?? null,
          payload.setActive
        )
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity-catalogs'] })
      queryClient.invalidateQueries({ queryKey: ['entities'] })
      queryClient.invalidateQueries({ queryKey: ['entity-schemas'] })
    },
  })
}

export function useSetActiveEntityCatalog() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (catalogId: string) =>
      unwrapResult(await commands.setActiveEntityCatalog(catalogId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity-catalogs'] })
      queryClient.invalidateQueries({ queryKey: ['entities'] })
      queryClient.invalidateQueries({ queryKey: ['entity-schemas'] })
    },
  })
}

export function useExportEntityCatalog() {
  return useMutation({
    mutationFn: async () => unwrapResult(await commands.exportEntityCatalog()),
  })
}

export function useImportEntityCatalog() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: {
      catalog: EntityCatalogExport
      setActive: boolean
    }) =>
      unwrapResult(
        await commands.importEntityCatalog(payload.catalog, payload.setActive)
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity-catalogs'] })
      queryClient.invalidateQueries({ queryKey: ['entities'] })
      queryClient.invalidateQueries({ queryKey: ['entity-schemas'] })
    },
  })
}
