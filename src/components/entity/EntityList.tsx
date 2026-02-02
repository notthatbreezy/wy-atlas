import { useEffect, useRef, useState } from 'react'
import { useCreateEntity, useEntities } from '@/hooks/useEntities'
import { useEntitySchemas } from '@/hooks/useEntitySchemas'
import {
  useCreateEntityCatalog,
  useEntityCatalogs,
  useExportEntityCatalog,
  useImportEntityCatalog,
  useSetActiveEntityCatalog,
} from '@/hooks/useEntityCatalogs'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { commands, unwrapResult } from '@/lib/tauri-bindings'
import type { Entity, EntitySchema, JsonValue } from '@/lib/tauri-bindings'
import type { JsonSchema } from '@jsonforms/core'
import { normalizeJsonSchema } from '@/lib/schema-normalizer'
import { open, save } from '@tauri-apps/plugin-dialog'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { EntitySchemaManager } from './EntitySchemaManager'
import { buildCatalogImportFromDocuments } from '@/lib/catalog-import'

interface EntityTreeNode {
  entity: Entity
  children: EntityTreeNode[]
}

interface EntityAction {
  id: string
  label: string
  kind: 'attachment' | 'relation'
  relation?: string
}

function buildDefaultEntityData(schema?: EntitySchema): JsonValue {
  const normalized = normalizeJsonSchema(
    (schema?.json_schema ?? {}) as JsonSchema
  ) as { properties?: Record<string, { type?: string; default?: JsonValue }> }
  const properties = normalized.properties ?? {}
  const defaults: Record<string, JsonValue> = {}

  Object.entries(properties).forEach(([key, value]) => {
    if (!value || typeof value !== 'object') {
      defaults[key] = ''
      return
    }
    if (value.default !== undefined) {
      defaults[key] = value.default
      return
    }
    switch (value.type) {
      case 'string':
        defaults[key] = ''
        break
      case 'number':
      case 'integer':
        defaults[key] = 0
        break
      case 'boolean':
        defaults[key] = false
        break
      case 'array':
        defaults[key] = []
        break
      case 'object':
        defaults[key] = {}
        break
      default:
        defaults[key] = ''
        break
    }
  })

  return defaults
}

function slugifyFilename(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
}

function buildContainsTree(entities: Entity[], schemas: EntitySchema[]) {
  const nodes = entities.filter(entity => entity.kind === 'node')
  const edges = entities.filter(
    entity =>
      entity.kind === 'edge' &&
      (entity.relation ?? '').toLowerCase() === 'contains'
  )

  const nodesById = new Map(nodes.map(node => [node.id, node]))
  const childrenByParent = new Map<string, string[]>()
  const childIds = new Set<string>()

  edges.forEach(edge => {
    if (!edge.from_id || !edge.to_id) return
    if (!nodesById.has(edge.from_id) || !nodesById.has(edge.to_id)) return
    const list = childrenByParent.get(edge.from_id) ?? []
    list.push(edge.to_id)
    childrenByParent.set(edge.from_id, list)
    childIds.add(edge.to_id)
  })

  const schemaNames = new Map(schemas.map(schema => [schema.id, schema.name]))

  const buildNode = (entity: Entity): EntityTreeNode => {
    const childIdsForNode = childrenByParent.get(entity.id) ?? []
    return {
      entity,
      children: childIdsForNode
        .map(id => nodesById.get(id))
        .filter((child): child is Entity => Boolean(child))
        .map(buildNode),
    }
  }

  const roots = nodes.filter(node => !childIds.has(node.id)).map(buildNode)

  return { roots, schemaNames }
}

interface EntityListProps {
  schemaFilter: Set<string>
  onToggleSchema: (schemaId: string) => void
  onResetFilter: () => void
  onFocusChange?: (focus: 'list' | 'action' | 'detail') => void
}

export function EntityList({
  schemaFilter,
  onToggleSchema,
  onResetFilter,
  onFocusChange,
}: EntityListProps) {
  const { data: schemas = [] } = useEntitySchemas()
  const { data: entities = [] } = useEntities({})
  const { data: catalogs = [] } = useEntityCatalogs()
  const createEntity = useCreateEntity()
  const createCatalog = useCreateEntityCatalog()
  const setActiveCatalog = useSetActiveEntityCatalog()
  const exportCatalog = useExportEntityCatalog()
  const importCatalog = useImportEntityCatalog()
  const [showCreate, setShowCreate] = useState(false)
  const [showSchemaManager, setShowSchemaManager] = useState(false)
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null)
  const [actionSelection, setActionSelection] = useState<
    Record<string, string>
  >({})
  const actionSelectRefs = useRef(new Map<string, HTMLSelectElement | null>())
  const [relationDraft, setRelationDraft] = useState<{
    fromId: string
    relation: string
  } | null>(null)
  const relationSelectRef = useRef<HTMLSelectElement | null>(null)
  const openEntityWindow = (entityId: string) => {
    commands
      .openEntityWindow(entityId)
      .then(result => unwrapResult(result))
      .catch(() => undefined)
  }

  const activeCatalog =
    catalogs.find(catalog => catalog.is_active) ?? catalogs[0] ?? null
  const activeCatalogId = activeCatalog?.id ?? ''

  const effectiveSchemaIds =
    schemaFilter.size === 0
      ? new Set(schemas.map(schema => schema.id))
      : schemaFilter

  const visibleEntities =
    effectiveSchemaIds.size === 0
      ? entities
      : entities.filter(entity => effectiveSchemaIds.has(entity.schema_id))

  const { roots, schemaNames } = buildContainsTree(visibleEntities, schemas)

  const schemaById = new Map(schemas.map(schema => [schema.id, schema]))
  const orderedEntities = visibleEntities.filter(
    entity => entity.kind === 'node'
  )
  const edgeEntities = visibleEntities.filter(entity => entity.kind === 'edge')

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (orderedEntities.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const currentIndex = orderedEntities.findIndex(
        entity => entity.id === selectedEntityId
      )
      const nextIndex =
        currentIndex === -1
          ? 0
          : Math.min(currentIndex + 1, orderedEntities.length - 1)
      setSelectedEntityId(orderedEntities[nextIndex]?.id ?? null)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      const currentIndex = orderedEntities.findIndex(
        entity => entity.id === selectedEntityId
      )
      const nextIndex = currentIndex === -1 ? 0 : Math.max(currentIndex - 1, 0)
      setSelectedEntityId(orderedEntities[nextIndex]?.id ?? null)
      return
    }

    if (event.key === 'Enter' || event.key === 'e' || event.key === 'E') {
      event.preventDefault()
      if (!selectedEntityId) return
      openEntityWindow(selectedEntityId)
      return
    }

    if (event.key === 'a' || event.key === 'A') {
      event.preventDefault()
      if (!selectedEntityId) return
      const selectEl = actionSelectRefs.current.get(selectedEntityId)
      selectEl?.focus()
      onFocusChange?.('action')
    }
  }

  const handleAddAction = (entity: Entity, actionId: string) => {
    const schema = schemaById.get(entity.schema_id)
    const actions =
      (schema?.json_schema as { ['x-relations']?: EntityAction[] })?.[
        'x-relations'
      ] ?? []
    const noteAction: EntityAction = {
      id: 'note',
      label: 'Note',
      kind: 'attachment',
    }
    const actionList = actions.some(action => action.id === noteAction.id)
      ? actions
      : [noteAction, ...actions]
    const action = actionList.find(item => item.id === actionId)
    if (!action) return

    if (action.id === 'note') {
      const noteSchema = schemaById.get('note')
      const noteDefaults = buildDefaultEntityData(noteSchema)
      const noteData =
        noteDefaults && typeof noteDefaults === 'object'
          ? {
              ...(Array.isArray(noteDefaults) ? {} : noteDefaults),
              title: `Note for ${entity.label}`,
              body: '',
            }
          : {
              title: `Note for ${entity.label}`,
              body: '',
            }
      createEntity.mutate(
        {
          id: '',
          schema_id: 'note',
          label: `Note for ${entity.label}`,
          data: noteData,
          kind: 'node',
          created_at: new Date().toISOString(),
          modified_at: new Date().toISOString(),
        },
        {
          onSuccess: (created: Entity) => {
            createEntity.mutate({
              id: '',
              schema_id: 'relation',
              label: 'contains',
              data: {
                label: 'contains',
              },
              kind: 'edge',
              from_id: entity.id,
              to_id: created.id,
              relation: 'contains',
              created_at: new Date().toISOString(),
              modified_at: new Date().toISOString(),
            })
            setSelectedEntityId(created.id)
            openEntityWindow(created.id)
          },
        }
      )
      return
    }

    if (action.kind === 'relation') {
      setRelationDraft({
        fromId: entity.id,
        relation: action.relation ?? action.id,
      })
      onFocusChange?.('action')
    }
  }

  useEffect(() => {
    if (relationDraft) {
      relationSelectRef.current?.focus()
    }
  }, [relationDraft])

  return (
    <div
      className="terminal-box flex h-full flex-col overflow-hidden terminal-focus-ring"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onFocus={() => onFocusChange?.('list')}
      role="listbox"
      aria-label="Entity list"
    >
      <div className="border-b border-[color:var(--wy-border)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[color:var(--wy-text-secondary)]">
            ATLAS
          </span>
          <NativeSelect
            className="h-8 text-xs bg-transparent border-[color:var(--wy-border)] text-foreground terminal-focus-ring"
            value={activeCatalogId}
            onChange={event => {
              const nextId = event.target.value
              if (!nextId || nextId === activeCatalogId) return
              setActiveCatalog.mutate(nextId)
            }}
          >
            {catalogs.map(catalog => (
              <NativeSelectOption key={catalog.id} value={catalog.id}>
                {catalog.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            type="button"
            variant="outline"
            className="h-8 px-3 text-xs terminal-focus-ring"
            onClick={async () => {
              const stamp = new Date().toISOString().replace(/[:.]/g, '-')
              const name = `Atlas ${stamp}`
              createCatalog.mutate({
                name,
                description: null,
                setActive: true,
              })
            }}
          >
            NEW
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8 px-3 text-xs terminal-focus-ring"
            onClick={async () => {
              try {
                const payload = await exportCatalog.mutateAsync()
                const safeName = slugifyFilename(payload.name || 'atlas')
                const path = await save({
                  defaultPath: `${safeName || 'atlas'}.atlas.json`,
                  filters: [
                    { name: 'Atlas Catalog', extensions: ['atlas', 'json'] },
                  ],
                })
                if (!path) return
                await writeTextFile(path, JSON.stringify(payload, null, 2))
              } catch {
                // ignore
              }
            }}
          >
            SAVE
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8 px-3 text-xs terminal-focus-ring"
            onClick={async () => {
              try {
                const selection = await open({
                  multiple: false,
                  filters: [
                    { name: 'Atlas Catalog', extensions: ['atlas', 'json'] },
                  ],
                })
                const path = Array.isArray(selection) ? selection[0] : selection
                if (!path) return
                const raw = await readTextFile(path)
                const parsed = JSON.parse(raw) as {
                  name: string
                  description?: string | null
                  schemas: EntitySchema[]
                  entities: Entity[]
                }
                await importCatalog.mutateAsync({
                  catalog: {
                    ...parsed,
                    description: parsed.description ?? null,
                  },
                  setActive: true,
                })
              } catch {
                // ignore
              }
            }}
          >
            LOAD
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8 px-3 text-xs terminal-focus-ring"
            onClick={async () => {
              try {
                const schemaSelection = await open({
                  multiple: false,
                  filters: [
                    { name: 'Atlas Schema', extensions: ['json', 'schema'] },
                  ],
                })
                const schemaPath = Array.isArray(schemaSelection)
                  ? schemaSelection[0]
                  : schemaSelection
                if (!schemaPath) return
                const schemaRaw = await readTextFile(schemaPath)
                const schemaDoc = JSON.parse(schemaRaw) as JsonValue

                const dataSelection = await open({
                  multiple: false,
                  filters: [
                    { name: 'Atlas Catalog', extensions: ['json', 'atlas'] },
                  ],
                })
                const dataPath = Array.isArray(dataSelection)
                  ? dataSelection[0]
                  : dataSelection
                if (!dataPath) return
                const dataRaw = await readTextFile(dataPath)
                const dataDoc = JSON.parse(dataRaw) as JsonValue

                const { catalog } = buildCatalogImportFromDocuments(
                  schemaDoc,
                  dataDoc
                )
                await importCatalog.mutateAsync({
                  catalog,
                  setActive: true,
                })
              } catch {
                // ignore
              }
            }}
          >
            IMPORT SCHEMA
          </Button>
          <span className="text-xs text-[color:var(--wy-text-secondary)]">
            ENTITY FILTER
          </span>
          {schemas.map(schema => {
            const active = effectiveSchemaIds.has(schema.id)
            return (
              <Button
                key={schema.id}
                type="button"
                variant={active ? 'default' : 'outline'}
                className="h-8 px-3 text-xs terminal-focus-ring"
                onClick={() => onToggleSchema(schema.id)}
              >
                {schema.name}
              </Button>
            )
          })}
          <Button
            type="button"
            variant="outline"
            className="h-8 px-3 text-xs terminal-focus-ring"
            onClick={onResetFilter}
          >
            ALL
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-8 px-3 text-xs terminal-focus-ring"
              onClick={() => setShowSchemaManager(prev => !prev)}
            >
              SCHEMAS
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-8 px-3 text-xs terminal-focus-ring"
              onClick={() => {
                setShowCreate(true)
              }}
            >
              NEW ENTITY
            </Button>
          </div>
        </div>
      </div>

      {showSchemaManager ? (
        <div className="border-b border-[color:var(--wy-border)] p-3">
          <EntitySchemaManager onClose={() => setShowSchemaManager(false)} />
        </div>
      ) : null}

      <div className="flex-1 overflow-auto p-3">
        {roots.length === 0 ? (
          <div className="text-xs text-[color:var(--wy-text-secondary)]">
            NO ENTITIES FOUND
          </div>
        ) : (
          <EntityTree
            nodes={roots}
            schemaNames={schemaNames}
            schemaById={schemaById}
            selectedEntityId={selectedEntityId}
            actionSelection={actionSelection}
            onSelectEntity={setSelectedEntityId}
            onSelectAction={(entityId, actionId) => {
              setActionSelection(prev => ({ ...prev, [entityId]: actionId }))
            }}
            onRegisterSelect={(entityId, element) => {
              actionSelectRefs.current.set(entityId, element)
            }}
            onAddAction={(entity, actionId) => {
              handleAddAction(entity, actionId)
            }}
            onFocusChange={onFocusChange}
            depth={0}
          />
        )}

        {edgeEntities.length > 0 ? (
          <div className="mt-4 terminal-box p-3">
            <div className="text-xs text-[color:var(--wy-text-secondary)]">
              RELATIONS
            </div>
            <div className="mt-2 space-y-2">
              {edgeEntities.map(edge => {
                const fromLabel =
                  entities.find(item => item.id === edge.from_id)?.label ??
                  edge.from_id ??
                  'UNKNOWN'
                const toLabel =
                  entities.find(item => item.id === edge.to_id)?.label ??
                  edge.to_id ??
                  'UNKNOWN'
                return (
                  <button
                    key={edge.id}
                    type="button"
                    className="flex w-full items-center justify-between rounded-md border border-dashed border-[color:var(--wy-border)] px-3 py-2 text-xs text-left terminal-focus-ring"
                    onClick={() => openEntityWindow(edge.id)}
                  >
                    <span className="text-[color:var(--wy-text-secondary)]">
                      {edge.relation?.toUpperCase() ?? 'RELATION'}
                    </span>
                    <span className="text-foreground">
                      {fromLabel} → {toLabel}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>

      {relationDraft ? (
        <div className="border-t border-[color:var(--wy-border)] p-3">
          <div className="terminal-box p-3 space-y-2">
            <div className="text-xs text-[color:var(--wy-text-secondary)]">
              CREATE RELATION ({relationDraft.relation.toUpperCase()})
            </div>
            <div className="flex items-center gap-2">
              <NativeSelect
                ref={relationSelectRef}
                className="h-8 text-xs bg-transparent border-[color:var(--wy-border)] text-foreground terminal-focus-ring"
                aria-label="Select relation target"
                value={actionSelection.__relation_target ?? ''}
                onChange={event =>
                  setActionSelection(prev => ({
                    ...prev,
                    __relation_target: event.target.value,
                  }))
                }
              >
                <NativeSelectOption value="">TARGET...</NativeSelectOption>
                {orderedEntities
                  .filter(entity => entity.id !== relationDraft.fromId)
                  .map(entity => (
                    <NativeSelectOption key={entity.id} value={entity.id}>
                      {entity.label}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
              <Button
                type="button"
                variant="outline"
                className="h-8 px-3 text-xs terminal-focus-ring"
                onClick={() => {
                  setRelationDraft(null)
                  setActionSelection(prev => ({
                    ...prev,
                    __relation_target: '',
                  }))
                }}
              >
                CANCEL
              </Button>
              <Button
                type="button"
                className="h-8 px-3 text-xs terminal-focus-ring"
                disabled={!actionSelection.__relation_target}
                onClick={() => {
                  const targetId = actionSelection.__relation_target
                  if (!targetId) return
                  createEntity.mutate({
                    id: '',
                    schema_id: 'relation',
                    label: relationDraft.relation,
                    data: { label: relationDraft.relation },
                    kind: 'edge',
                    from_id: relationDraft.fromId,
                    to_id: targetId,
                    relation: relationDraft.relation,
                    created_at: new Date().toISOString(),
                    modified_at: new Date().toISOString(),
                  })
                  setRelationDraft(null)
                  setActionSelection(prev => ({
                    ...prev,
                    __relation_target: '',
                  }))
                  onFocusChange?.('list')
                }}
              >
                LINK
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {showCreate ? (
        <div className="border-t border-[color:var(--wy-border)] p-3">
          <div className="terminal-box p-4 space-y-3">
            <div className="text-xs text-[color:var(--wy-text-secondary)]">
              SELECT SCHEMA
            </div>
            <div className="flex flex-wrap gap-2">
              {schemas.map(schema => (
                <Button
                  key={schema.id}
                  type="button"
                  variant="outline"
                  className="h-8 px-3 text-xs terminal-focus-ring"
                  onClick={() => {
                    const defaultData = buildDefaultEntityData(schema)
                    createEntity.mutate(
                      {
                        id: '',
                        schema_id: schema.id,
                        label: schema.name,
                        data: defaultData,
                        kind: 'node',
                        created_at: new Date().toISOString(),
                        modified_at: new Date().toISOString(),
                      },
                      {
                        onSuccess: created => {
                          setShowCreate(false)
                          openEntityWindow(created.id)
                        },
                      }
                    )
                  }}
                >
                  {schema.name}
                </Button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function EntityTree({
  nodes,
  schemaNames,
  schemaById,
  selectedEntityId,
  actionSelection,
  onSelectEntity,
  onSelectAction,
  onRegisterSelect,
  onAddAction,
  onFocusChange,
  depth,
}: {
  nodes: EntityTreeNode[]
  schemaNames: Map<string, string>
  schemaById: Map<string, EntitySchema>
  selectedEntityId: string | null
  actionSelection: Record<string, string>
  onSelectEntity: (id: string) => void
  onSelectAction: (id: string, actionId: string) => void
  onRegisterSelect: (id: string, element: HTMLSelectElement | null) => void
  onAddAction: (entity: Entity, actionId: string) => void
  onFocusChange?: (focus: 'list' | 'action' | 'detail') => void
  depth: number
}) {
  return (
    <div className="space-y-2">
      {nodes.map(node => {
        const schemaName = schemaNames.get(node.entity.schema_id) ?? 'UNKNOWN'
        const indent = depth * 16
        const basePadding = 12
        const isSelected = node.entity.id === selectedEntityId
        const schema = schemaById.get(node.entity.schema_id)
        const actions =
          (schema?.json_schema as { ['x-relations']?: EntityAction[] })?.[
            'x-relations'
          ] ?? []
        const actionValue = actionSelection[node.entity.id] ?? ''
        const noteAction = { id: 'note', label: 'Note', kind: 'attachment' }
        const actionList = actions.some(action => action.id === noteAction.id)
          ? actions
          : [noteAction, ...actions]
        return (
          <div key={node.entity.id}>
            <div
              className={`entity-row flex items-start gap-2 rounded-md ${isSelected ? 'is-selected' : ''}`}
              style={{ paddingLeft: `${indent + basePadding}px` }}
              onClick={() => onSelectEntity(node.entity.id)}
            >
              <span className="text-[color:var(--wy-amber)]">▸</span>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[color:var(--wy-text-secondary)]">
                    {schemaName}
                  </span>
                  <span className="glow">{node.entity.label}</span>
                  {node.entity.incomplete ? (
                    <span className="text-[color:var(--wy-amber)] text-xs">
                      INCOMPLETE
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-[color:var(--wy-text-secondary)]">
                  ID: {node.entity.id}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <NativeSelect
                  ref={element => onRegisterSelect(node.entity.id, element)}
                  value={actionValue}
                  onChange={event =>
                    onSelectAction(node.entity.id, event.target.value)
                  }
                  onFocus={() => onFocusChange?.('action')}
                  className="h-8 w-36 text-xs bg-transparent border-[color:var(--wy-border)] text-foreground terminal-focus-ring"
                  aria-label={`Add item to ${node.entity.label}`}
                >
                  <NativeSelectOption value="">ADD...</NativeSelectOption>
                  {actionList.map(action => (
                    <NativeSelectOption key={action.id} value={action.id}>
                      {action.kind === 'relation'
                        ? `REL:${action.label}`
                        : `ATT:${action.label}`}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 px-2 text-xs terminal-focus-ring"
                  disabled={actionList.length === 0}
                  onClick={() => {
                    const selectedAction =
                      actionSelection[node.entity.id] ?? noteAction.id
                    onAddAction(node.entity, selectedAction)
                  }}
                >
                  +
                </Button>
              </div>
            </div>
            {node.children.length > 0 ? (
              <EntityTree
                nodes={node.children}
                schemaNames={schemaNames}
                schemaById={schemaById}
                selectedEntityId={selectedEntityId}
                actionSelection={actionSelection}
                onSelectEntity={onSelectEntity}
                onSelectAction={onSelectAction}
                onRegisterSelect={onRegisterSelect}
                onAddAction={onAddAction}
                onFocusChange={onFocusChange}
                depth={depth + 1}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
