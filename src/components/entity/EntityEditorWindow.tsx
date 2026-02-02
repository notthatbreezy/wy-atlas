import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEntity, useUpdateEntity } from '@/hooks/useEntities'
import { useEntitySchemas } from '@/hooks/useEntitySchemas'
import { EntityDetailPanel } from './EntityDetailPanel'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import type { Entity, EntitySchema, JsonValue } from '@/lib/tauri-bindings'
import { StatusBar } from '../ui/status-bar'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

interface EntityEditorWindowProps {
  entityId: string | null
}

export function EntityEditorWindow({ entityId }: EntityEditorWindowProps) {
  const { data: entity, isLoading } = useEntity(entityId)
  const { data: schemas = [] } = useEntitySchemas()
  const currentWindow = getCurrentWebviewWindow()

  const schema = useMemo<EntitySchema | undefined>(() => {
    if (!entity) return undefined
    return schemas.find(item => item.id === entity.schema_id)
  }, [entity, schemas])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        currentWindow.close().catch(() => undefined)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [currentWindow])

  if (!entityId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="terminal-box p-6 space-y-4">
          <p className="text-xs text-[color:var(--wy-text-secondary)]">
            ENTITY NOT FOUND
          </p>
          <button
            className="terminal-focus-ring px-3 py-1 border border-[color:var(--wy-border)]"
            onClick={() => {
              currentWindow.close().catch(() => undefined)
            }}
          >
            CLOSE
          </button>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="terminal-box p-6 space-y-4">
          <p className="text-xs text-[color:var(--wy-text-secondary)]">
            LOADING ENTITY...
          </p>
          <button
            className="terminal-focus-ring px-3 py-1 border border-[color:var(--wy-border)]"
            onClick={() => {
              currentWindow.close().catch(() => undefined)
            }}
          >
            CLOSE
          </button>
        </div>
      </div>
    )
  }

  if (!entity || !schema) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="terminal-box p-6 space-y-4">
          <p className="text-xs text-[color:var(--wy-text-secondary)]">
            ENTITY NOT AVAILABLE
          </p>
          <button
            className="terminal-focus-ring px-3 py-1 border border-[color:var(--wy-border)]"
            onClick={() => {
              currentWindow.close().catch(() => undefined)
            }}
          >
            CLOSE
          </button>
        </div>
      </div>
    )
  }

  return (
    <EntityEditorWindowInner key={entity.id} entity={entity} schema={schema} />
  )
}

interface EntityEditorWindowInnerProps {
  entity: Entity
  schema: EntitySchema
}

function EntityEditorWindowInner({
  entity,
  schema,
}: EntityEditorWindowInnerProps) {
  const updateEntity = useUpdateEntity()
  const currentWindow = getCurrentWebviewWindow()
  const [label, setLabel] = useState(entity.label)
  const [data, setData] = useState<JsonValue>(entity.data)
  const [saveState, setSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle')
  const saveTimeoutRef = useRef<number | null>(null)
  const savedTimeoutRef = useRef<number | null>(null)

  const scheduleSave = useCallback(
    (nextLabel: string, nextData: JsonValue) => {
      if (saveTimeoutRef.current) {
        window.clearTimeout(saveTimeoutRef.current)
      }
      setSaveState('saving')
      saveTimeoutRef.current = window.setTimeout(() => {
        updateEntity.mutate(
          {
            ...entity,
            label: nextLabel.trim() ? nextLabel.trim() : entity.label,
            data: nextData,
            modified_at: new Date().toISOString(),
          },
          {
            onSuccess: () => {
              setSaveState('saved')
              if (savedTimeoutRef.current) {
                window.clearTimeout(savedTimeoutRef.current)
              }
              savedTimeoutRef.current = window.setTimeout(() => {
                setSaveState('idle')
              }, 900)
            },
            onError: () => {
              setSaveState('error')
            },
          }
        )
      }, 500)
    },
    [entity, updateEntity]
  )

  const saveLabel =
    saveState === 'saving'
      ? 'SYNCING...'
      : saveState === 'saved'
        ? 'SAVED'
        : saveState === 'error'
          ? 'ERROR'
          : 'AUTO-SAVE'
  const saveClass =
    saveState === 'saving'
      ? 'text-[color:var(--wy-amber)] animate-pulse'
      : saveState === 'saved'
        ? 'text-[color:var(--wy-green)]'
        : saveState === 'error'
          ? 'text-[color:var(--wy-red)]'
          : 'text-[color:var(--wy-text-secondary)]'

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <div className="border-b border-[color:var(--wy-border)] px-3 py-2">
        <div
          className="flex items-center justify-between gap-3"
          data-tauri-drag-region
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Input
              value={label}
              onChange={event => {
                const nextLabel = event.target.value
                setLabel(nextLabel)
                scheduleSave(nextLabel, data)
              }}
              placeholder="ENTITY LABEL"
              className="h-9 bg-transparent border-[color:var(--wy-border)] text-foreground tracking-wider terminal-focus-ring"
              style={{
                fontFamily: '"IBM Plex Sans", sans-serif',
                fontSize: '18px',
              }}
            />
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div
              className={`text-xs tracking-widest ${saveClass} sci-fi-save-indicator w-24 text-right`}
            >
              {saveLabel}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => {
                currentWindow.close().catch(() => undefined)
              }}
              title="Close window"
            >
              X
            </Button>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-[color:var(--wy-text-secondary)]">
          <span>SCHEMA: {schema.name.toUpperCase()}</span>
          <span>ID: {entity.id}</span>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <EntityDetailPanel
          schema={schema}
          data={data}
          onDataChange={nextData => {
            setData(nextData)
            scheduleSave(label, nextData)
          }}
        />
      </div>

      <StatusBar
        className="m-0"
        shortcuts={[{ key: 'ESC', label: 'CLOSE' }]}
        rightShortcuts={[
          { key: 'TAB', label: 'NEXT' },
          { key: 'SHIFT+TAB', label: 'PREV' },
          { key: 'CTRL+ENTER', label: 'FOCUS' },
        ]}
      />
    </div>
  )
}
