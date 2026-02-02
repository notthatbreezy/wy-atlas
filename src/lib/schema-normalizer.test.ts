import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalizeJsonSchema } from './schema-normalizer'

const loadSampleSchema = () => {
  const path = resolve(process.cwd(), 'docs', 'developer', 'sample-schema.json')
  return JSON.parse(readFileSync(path, 'utf-8')) as {
    $defs: Record<string, unknown>
  }
}

const buildRefSchema = (
  root: { $defs: Record<string, unknown> },
  ref: string
) => ({
  $ref: ref,
  $defs: root.$defs,
})

describe('normalizeJsonSchema', () => {
  it('dereferences refs and merges allOf definitions', () => {
    const root = loadSampleSchema()
    const epicSchema = buildRefSchema(root, '#/$defs/Epic')
    const normalized = normalizeJsonSchema(epicSchema)
    const properties = (normalized as { properties?: Record<string, unknown> })
      .properties

    expect(properties?.title).toBeDefined()
    expect(properties?.status).toBeDefined()
    expect(properties?.description).toBeDefined()
  })

  it('converts nullable anyOf/oneOf into nullable fields', () => {
    const root = loadSampleSchema()
    const featureSchema = buildRefSchema(root, '#/$defs/Feature')
    const normalized = normalizeJsonSchema(featureSchema)
    const epic = (
      normalized as {
        properties?: Record<string, Record<string, unknown>>
      }
    ).properties?.epic

    expect(epic).toBeDefined()
    expect(epic?.anyOf).toBeUndefined()
    expect(epic?.oneOf).toBeUndefined()

    const nullable =
      epic?.nullable === true ||
      (Array.isArray(epic?.type) && epic?.type.includes('null'))
    expect(nullable).toBe(true)
  })
})
