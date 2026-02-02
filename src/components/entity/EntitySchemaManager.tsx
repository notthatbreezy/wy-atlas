import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { open } from '@tauri-apps/plugin-dialog'
import { readTextFile } from '@tauri-apps/plugin-fs'
import {
  useDeleteEntitySchema,
  useEntitySchemas,
  useUpsertEntitySchema,
} from '@/hooks/useEntitySchemas'
import type { EntitySchema, JsonValue } from '@/lib/tauri-bindings'

interface EntitySchemaManagerProps {
  onClose: () => void
}

const emptySchemaTemplate = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'New Schema',
  type: 'object',
  properties: {},
}

export function EntitySchemaManager({ onClose }: EntitySchemaManagerProps) {
  const { data: schemas = [] } = useEntitySchemas()
  const upsertSchema = useUpsertEntitySchema()
  const deleteSchema = useDeleteEntitySchema()
  const [selectedId, setSelectedId] = useState<string | null>(
    schemas[0]?.id ?? null
  )
  const selectedSchema = useMemo(
    () => schemas.find(schema => schema.id === selectedId) ?? null,
    [schemas, selectedId]
  )

  const [name, setName] = useState(selectedSchema?.name ?? '')
  const [version, setVersion] = useState(selectedSchema?.version ?? '1.0.0')
  const [jsonText, setJsonText] = useState(
    JSON.stringify(selectedSchema?.json_schema ?? emptySchemaTemplate, null, 2)
  )
  const [error, setError] = useState<string | null>(null)

  const handleSelect = (schema: EntitySchema) => {
    setSelectedId(schema.id)
    setName(schema.name)
    setVersion(schema.version)
    setJsonText(JSON.stringify(schema.json_schema, null, 2))
    setError(null)
  }

  const handleNew = () => {
    setSelectedId(null)
    setName('New Schema')
    setVersion('1.0.0')
    setJsonText(JSON.stringify(emptySchemaTemplate, null, 2))
    setError(null)
  }

  const handleImport = async () => {
    try {
      const selection = await open({
        multiple: false,
        filters: [{ name: 'JSON Schema', extensions: ['json'] }],
      })
      const path = Array.isArray(selection) ? selection[0] : selection
      if (!path) return
      const raw = await readTextFile(path)
      const parsed = JSON.parse(raw) as JsonValue
      const title =
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        typeof parsed.title === 'string' &&
        parsed.title.trim().length > 0
          ? parsed.title
          : 'Imported Schema'
      setSelectedId(null)
      setName(title)
      setVersion('1.0.0')
      setJsonText(JSON.stringify(parsed, null, 2))
      setError(null)
    } catch {
      setError('Failed to import schema')
    }
  }

  const handleSave = () => {
    try {
      const parsed = JSON.parse(jsonText) as JsonValue
      setError(null)
      upsertSchema.mutate({
        id: selectedSchema?.id ?? '',
        name: name.trim() || 'New Schema',
        version: version.trim() || '1.0.0',
        json_schema: parsed,
        created_at: selectedSchema?.created_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    } catch {
      setError('Schema JSON is invalid')
    }
  }

  return (
    <div className="terminal-box p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-xs text-[color:var(--wy-text-secondary)]">
          SCHEMA MANAGER
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-8 px-3 text-xs terminal-focus-ring"
          onClick={onClose}
        >
          CLOSE
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-8 px-3 text-xs terminal-focus-ring"
          onClick={handleNew}
        >
          NEW SCHEMA
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-8 px-3 text-xs terminal-focus-ring"
          onClick={handleImport}
        >
          IMPORT JSON
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-[220px_1fr]">
        <div className="space-y-2">
          {schemas.map(schema => (
            <Button
              key={schema.id}
              type="button"
              variant={schema.id === selectedSchema?.id ? 'default' : 'outline'}
              className="h-8 w-full justify-start px-3 text-xs terminal-focus-ring"
              onClick={() => handleSelect(schema)}
            >
              {schema.name}
            </Button>
          ))}
        </div>

        <div className="space-y-3">
          <div className="grid gap-2">
            <label className="text-xs text-[color:var(--wy-text-secondary)]">
              NAME
            </label>
            <Input
              value={name}
              onChange={event => setName(event.target.value)}
              className="bg-transparent border-[color:var(--wy-border)] terminal-focus-ring tracking-wider"
            />
          </div>
          <div className="grid gap-2">
            <label className="text-xs text-[color:var(--wy-text-secondary)]">
              VERSION
            </label>
            <Input
              value={version}
              onChange={event => setVersion(event.target.value)}
              className="bg-transparent border-[color:var(--wy-border)] terminal-focus-ring tracking-wider"
            />
          </div>
          <div className="grid gap-2">
            <label className="text-xs text-[color:var(--wy-text-secondary)]">
              JSON SCHEMA
            </label>
            <Textarea
              value={jsonText}
              onChange={event => setJsonText(event.target.value)}
              className="min-h-[220px] bg-transparent border-[color:var(--wy-border)] font-mono text-xs text-foreground terminal-focus-ring"
            />
            {error ? (
              <div className="text-xs text-[color:var(--wy-red)]">{error}</div>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              className="h-8 px-3 text-xs terminal-focus-ring"
              onClick={handleSave}
            >
              SAVE
            </Button>
            {selectedSchema ? (
              <Button
                type="button"
                variant="outline"
                className="h-8 px-3 text-xs terminal-focus-ring"
                onClick={() => deleteSchema.mutate(selectedSchema.id)}
              >
                DELETE
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
