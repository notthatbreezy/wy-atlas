import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildCatalogImportFromDocuments } from './catalog-import'
import type { JsonValue } from '@/lib/tauri-bindings'

const loadSampleSchema = () => {
  const path = resolve(process.cwd(), 'docs', 'developer', 'sample-schema.json')
  return JSON.parse(readFileSync(path, 'utf-8')) as unknown
}

const sampleData = {
  schemaVersion: '1.0.0',
  generatedAt: '2025-01-01T00:00:00Z',
  work: {
    initiatives: [
      {
        id: 'init-1',
        type: 'initiative',
        title: 'Launch Atlas',
        priority: 'high',
        benefitHypothesis: { statement: 'Ship faster' },
        owner: { id: 'person-1', type: 'person' },
        epics: [{ id: 'epic-1', type: 'epic' }],
        status: 'started',
        description: 'Launch the platform',
      },
    ],
    epics: [
      {
        id: 'epic-1',
        type: 'epic',
        title: 'Core Platform',
        status: 'started',
        description: 'Core platform work',
        benefitHypothesis: { statement: 'Faster onboarding' },
        features: [{ id: 'feature-1', type: 'feature' }],
      },
    ],
    features: [
      {
        id: 'feature-1',
        type: 'feature',
        title: 'Schema Import',
        status: 'started',
        description: 'Import schemas',
        benefitHypothesis: { statement: 'Less manual work' },
        team: { id: 'team-1', type: 'team' },
        stories: [{ id: 'story-1', type: 'story' }],
      },
    ],
    stories: [
      {
        id: 'story-1',
        type: 'story',
        title: 'Normalize schemas',
        status: 'started',
        description: 'Flatten refs and allOf',
        estimate: { value: 2, unit: 'points' },
        storyText: 'As a user...',
      },
    ],
  },
  org: {
    services: [
      {
        id: 'service-1',
        type: 'service',
        name: 'catalog-api',
        lifecycle: 'active',
        owners: { primary: { id: 'person-1', type: 'person' } },
        interfaces: { inputs: [], outputs: [] },
        dependencies: [{ id: 'service-2', type: 'service' }],
      },
      {
        id: 'service-2',
        type: 'service',
        name: 'schema-store',
        lifecycle: 'active',
        owners: { primary: { id: 'person-1', type: 'person' } },
        interfaces: { inputs: [], outputs: [] },
      },
    ],
    libraries: [],
    teams: [
      {
        id: 'team-1',
        type: 'team',
        name: 'Atlas Team',
        members: [{ id: 'person-1', type: 'person' }],
      },
    ],
    people: [{ id: 'person-1', type: 'person', name: 'Ripley' }],
    kafkaTopics: [
      {
        id: 'topic-1',
        type: 'kafka_topic',
        name: 'events',
        schema: 'avro',
        inputs: [{ id: 'service-1', type: 'service' }],
        outputs: [{ id: 'service-2', type: 'service' }],
      },
    ],
    httpRelations: [
      {
        id: 'rel-1',
        type: 'http_relation',
        from: { id: 'service-1', type: 'service' },
        to: { id: 'service-2', type: 'service' },
        paths: ['/v1/catalogs'],
      },
    ],
  },
}

describe('buildCatalogImportFromDocuments', () => {
  it('creates schemas, entities, and edges from a catalog instance', () => {
    const schema = loadSampleSchema() as JsonValue
    const result = buildCatalogImportFromDocuments(
      schema,
      sampleData as JsonValue
    )

    expect(result.stats.schemas).toBeGreaterThan(0)
    expect(result.stats.entities).toBeGreaterThan(0)
    expect(result.stats.relations).toBeGreaterThan(0)

    const relationEdges = result.catalog.entities.filter(
      entity => entity.kind === 'edge'
    )
    expect(relationEdges.some(edge => edge.relation === 'contains')).toBe(true)
    expect(relationEdges.some(edge => edge.relation === 'depends_on')).toBe(
      true
    )
    expect(relationEdges.some(edge => edge.relation === 'http')).toBe(true)
  })
})
