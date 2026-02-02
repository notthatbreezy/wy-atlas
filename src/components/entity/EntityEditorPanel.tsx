import { useMemo, useState } from 'react'
import { JsonForms } from '@jsonforms/react'
import { vanillaRenderers } from '@jsonforms/vanilla-renderers'
import {
  generateDefaultUISchema,
  type JsonSchema,
  type UISchemaElement,
} from '@jsonforms/core'
import addFormats from 'ajv-formats'
import Ajv2020 from 'ajv/dist/2020'
import type {
  Entity,
  EntityKind,
  EntitySchema,
  JsonValue,
} from '@/lib/tauri-bindings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { terminalRenderers } from './jsonforms/terminal-controls'
import { normalizeJsonSchema } from '@/lib/schema-normalizer'

const ajv = (() => {
  const instance = new Ajv2020({ allErrors: true, strict: false })
  addFormats(instance)
  return instance
})()

interface EntityEditorPanelProps {
  schema: EntitySchema
  onCreate: (entity: Entity) => void
  onCancel: () => void
}

export function EntityEditorPanel({
  schema,
  onCreate,
  onCancel,
}: EntityEditorPanelProps) {
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<EntityKind>('node')
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [relation, setRelation] = useState('contains')
  const [data, setData] = useState<JsonValue>({})

  const jsonSchema = useMemo(
    () => normalizeJsonSchema(schema.json_schema as JsonSchema),
    [schema]
  )
  const uiSchema = useMemo<UISchemaElement>(
    () => generateDefaultUISchema(jsonSchema),
    [jsonSchema]
  )

  const handleCreate = () => {
    const now = new Date().toISOString()
    onCreate({
      id: '',
      schema_id: schema.id,
      label: label.trim() ? label.trim() : schema.name,
      data,
      kind,
      from_id: kind === 'edge' ? fromId.trim() : null,
      to_id: kind === 'edge' ? toId.trim() : null,
      relation: kind === 'edge' ? relation.trim() : null,
      created_at: now,
      modified_at: now,
    })
  }

  return (
    <div className="terminal-box p-4 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[color:var(--wy-text-secondary)]">
            ENTITY SCHEMA
          </div>
          <div className="text-lg glow">{schema.name}</div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={kind === 'node' ? 'default' : 'outline'}
            onClick={() => setKind('node')}
          >
            NODE
          </Button>
          <Button
            type="button"
            variant={kind === 'edge' ? 'default' : 'outline'}
            onClick={() => setKind('edge')}
          >
            EDGE
          </Button>
        </div>
      </div>

      <div className="grid gap-3">
        <label className="text-xs text-[color:var(--wy-text-secondary)]">
          LABEL
        </label>
        <Input
          value={label}
          onChange={event => setLabel(event.target.value)}
          placeholder="ENTITY LABEL"
          className="bg-transparent border-[color:var(--wy-border)]"
        />
      </div>

      {kind === 'edge' ? (
        <div className="grid gap-3">
          <div className="grid gap-2">
            <label className="text-xs text-[color:var(--wy-text-secondary)]">
              FROM
            </label>
            <Input
              value={fromId}
              onChange={event => setFromId(event.target.value)}
              placeholder="FROM ENTITY ID"
              className="bg-transparent border-[color:var(--wy-border)]"
            />
          </div>
          <div className="grid gap-2">
            <label className="text-xs text-[color:var(--wy-text-secondary)]">
              TO
            </label>
            <Input
              value={toId}
              onChange={event => setToId(event.target.value)}
              placeholder="TO ENTITY ID"
              className="bg-transparent border-[color:var(--wy-border)]"
            />
          </div>
          <div className="grid gap-2">
            <label className="text-xs text-[color:var(--wy-text-secondary)]">
              RELATION
            </label>
            <Input
              value={relation}
              onChange={event => setRelation(event.target.value)}
              placeholder="RELATION (E.G. CONTAINS)"
              className="bg-transparent border-[color:var(--wy-border)]"
            />
          </div>
        </div>
      ) : null}

      <div className="terminal-box border-dashed p-3">
        <div className="entity-jsonforms">
          <JsonForms
            schema={jsonSchema}
            uischema={uiSchema}
            data={data}
            renderers={[...vanillaRenderers, ...terminalRenderers]}
            ajv={ajv}
            onChange={({ data: updated }) => {
              setData((updated ?? {}) as JsonValue)
            }}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          CANCEL
        </Button>
        <Button type="button" onClick={handleCreate}>
          CREATE
        </Button>
      </div>
    </div>
  )
}
