import { useMemo } from 'react'
import { JsonForms } from '@jsonforms/react'
import { vanillaRenderers } from '@jsonforms/vanilla-renderers'
import {
  generateDefaultUISchema,
  type JsonSchema,
  type UISchemaElement,
} from '@jsonforms/core'
import addFormats from 'ajv-formats'
import Ajv2020 from 'ajv/dist/2020'
import type { EntitySchema, JsonValue } from '@/lib/tauri-bindings'
import { terminalRenderers } from './jsonforms/terminal-controls'
import { normalizeJsonSchema } from '@/lib/schema-normalizer'

const ajv = (() => {
  const instance = new Ajv2020({ allErrors: true, strict: false })
  addFormats(instance)
  return instance
})()

interface EntityDetailPanelProps {
  schema?: EntitySchema
  data: JsonValue
  onDataChange: (nextData: JsonValue) => void
}

export function EntityDetailPanel({
  schema,
  data,
  onDataChange,
}: EntityDetailPanelProps) {
  const jsonSchema = useMemo(
    () => normalizeJsonSchema(schema?.json_schema as JsonSchema),
    [schema]
  )
  const uiSchema = useMemo<UISchemaElement>(
    () => generateDefaultUISchema(jsonSchema),
    [jsonSchema]
  )

  return (
    <div className="terminal-box border-dashed p-3">
      <div className="entity-jsonforms">
        <JsonForms
          schema={jsonSchema}
          uischema={uiSchema}
          data={data}
          renderers={[...vanillaRenderers, ...terminalRenderers]}
          ajv={ajv}
          onChange={({ data: updated }) => {
            onDataChange((updated ?? {}) as JsonValue)
          }}
        />
      </div>
    </div>
  )
}
