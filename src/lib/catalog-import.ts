import type {
  Entity,
  EntityCatalogExport,
  EntitySchema,
  JsonValue,
} from '@/lib/tauri-bindings'

type JsonObject = Record<string, JsonValue>

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const getField = (value: JsonValue, key: string): JsonValue => {
  if (!isObject(value)) return null
  return value[key] ?? null
}

const getString = (value: JsonValue): string | null =>
  typeof value === 'string' ? value : null

const toArray = (value: JsonValue): JsonValue[] =>
  Array.isArray(value) ? value : []

const nowIso = () => new Date().toISOString()

const labelFieldByType: Record<string, string> = {
  initiative: 'title',
  epic: 'title',
  feature: 'title',
  story: 'title',
  service: 'name',
  library: 'name',
  team: 'name',
  person: 'name',
  kafka_topic: 'name',
  http_relation: 'id',
}

const RELATION = {
  contains: 'contains',
  belongsTo: 'belongs_to',
  dependsOn: 'depends_on',
  produces: 'produces',
  consumes: 'consumes',
  http: 'http',
}

const uuid = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `edge_${Math.random().toString(36).slice(2, 10)}`
}

const extractDefs = (schemaDoc: JsonValue): JsonObject => {
  const defs = getField(schemaDoc, '$defs')
  return (isObject(defs) ? defs : {}) as JsonObject
}

const extractEntityTypes = (defs: JsonObject): string[] => {
  const entityType = getField(defs, 'EntityType')
  if (isObject(entityType) && Array.isArray(entityType.enum)) {
    return entityType.enum.filter(item => typeof item === 'string') as string[]
  }
  return [
    'initiative',
    'epic',
    'feature',
    'story',
    'service',
    'library',
    'team',
    'person',
    'kafka_topic',
    'http_relation',
  ]
}

const deriveSchemaId = (schema: JsonObject, fallback: string): string => {
  const typeField = getField(schema, 'properties')
  const typeFieldValue = getField(typeField, 'type')
  if (isObject(typeFieldValue)) {
    const typeConst = getField(typeFieldValue, 'const')
    if (typeof typeConst === 'string') return typeConst
  }
  return fallback
}

const createEntitySchemas = (
  schemaDoc: JsonValue,
  defs: JsonObject
): EntitySchema[] => {
  const entityTypes = new Set(extractEntityTypes(defs))
  const baseSchemaUrl = getString(getField(schemaDoc, '$schema'))
  const now = nowIso()

  const schemas: EntitySchema[] = []

  Object.entries(defs)
    .filter(([_, value]) => isObject(value))
    .forEach(([defName, defValue]) => {
      const schemaId = deriveSchemaId(defValue as JsonObject, defName)
      if (!entityTypes.has(schemaId)) return

      schemas.push({
        id: schemaId,
        name: defName,
        version: '1.0.0',
        json_schema: {
          $schema:
            baseSchemaUrl ?? 'https://json-schema.org/draft/2020-12/schema',
          title: defName,
          $ref: `#/$defs/${defName}`,
          $defs: defs,
        },
        created_at: now,
        updated_at: now,
      })
    })
  return schemas
}

const buildEntity = (payload: JsonObject, fallbackType: string): Entity => {
  const schemaId = getString(getField(payload, 'type')) ?? fallbackType
  const id = getString(getField(payload, 'id')) ?? uuid()
  const labelField = labelFieldByType[schemaId] ?? 'id'
  const labelValue = getString(getField(payload, labelField)) ?? id
  const createdAt = getString(getField(payload, 'createdAt')) ?? nowIso()
  const updatedAt = getString(getField(payload, 'updatedAt')) ?? createdAt

  return {
    id,
    schema_id: schemaId,
    label: labelValue,
    data: payload,
    kind: 'node',
    created_at: createdAt,
    modified_at: updatedAt,
  }
}

const collectEntities = (dataDoc: JsonValue): Entity[] => {
  if (!isObject(dataDoc)) return []
  const work = getField(dataDoc, 'work')
  const org = getField(dataDoc, 'org')

  const result: Entity[] = []

  toArray(getField(work, 'initiatives')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'initiative'))
  })
  toArray(getField(work, 'epics')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'epic'))
  })
  toArray(getField(work, 'features')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'feature'))
  })
  toArray(getField(work, 'stories')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'story'))
  })
  toArray(getField(org, 'services')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'service'))
  })
  toArray(getField(org, 'libraries')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'library'))
  })
  toArray(getField(org, 'teams')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'team'))
  })
  toArray(getField(org, 'people')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'person'))
  })
  toArray(getField(org, 'kafkaTopics')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'kafka_topic'))
  })
  toArray(getField(org, 'httpRelations')).forEach(item => {
    if (isObject(item)) result.push(buildEntity(item, 'http_relation'))
  })

  return result
}

const extractRefId = (value: JsonValue): string | null => {
  if (!isObject(value)) return null
  return getString(getField(value, 'id'))
}

const addEdge = (
  edges: Entity[],
  nodeIds: Set<string>,
  fromId: string | null,
  toId: string | null,
  relation: string
) => {
  if (!fromId || !toId) return
  if (!nodeIds.has(fromId) || !nodeIds.has(toId)) return
  const now = nowIso()
  edges.push({
    id: uuid(),
    schema_id: 'relation',
    label: relation,
    data: { label: relation },
    kind: 'edge',
    from_id: fromId,
    to_id: toId,
    relation,
    created_at: now,
    modified_at: now,
  })
}

const collectEdges = (dataDoc: JsonValue, entities: Entity[]): Entity[] => {
  if (!isObject(dataDoc)) return []
  const work = getField(dataDoc, 'work')
  const org = getField(dataDoc, 'org')
  const nodeIds = new Set(entities.map(entity => entity.id))
  const edges: Entity[] = []

  toArray(getField(work, 'initiatives')).forEach(item => {
    if (!isObject(item)) return
    const fromId = getString(getField(item, 'id'))
    toArray(getField(item, 'epics')).forEach(ref => {
      addEdge(edges, nodeIds, fromId, extractRefId(ref), RELATION.contains)
    })
  })

  toArray(getField(work, 'epics')).forEach(item => {
    if (!isObject(item)) return
    const fromId = getString(getField(item, 'id'))
    toArray(getField(item, 'features')).forEach(ref => {
      addEdge(edges, nodeIds, fromId, extractRefId(ref), RELATION.contains)
    })
  })

  toArray(getField(work, 'features')).forEach(item => {
    if (!isObject(item)) return
    const fromId = getString(getField(item, 'id'))
    toArray(getField(item, 'stories')).forEach(ref => {
      addEdge(edges, nodeIds, fromId, extractRefId(ref), RELATION.contains)
    })
    addEdge(
      edges,
      nodeIds,
      fromId,
      extractRefId(getField(item, 'epic')),
      RELATION.belongsTo
    )
  })

  toArray(getField(work, 'stories')).forEach(item => {
    if (!isObject(item)) return
    const fromId = getString(getField(item, 'id'))
    addEdge(
      edges,
      nodeIds,
      fromId,
      extractRefId(getField(item, 'feature')),
      RELATION.belongsTo
    )
  })

  toArray(getField(org, 'services')).forEach(item => {
    if (!isObject(item)) return
    const fromId = getString(getField(item, 'id'))
    toArray(getField(item, 'dependencies')).forEach(ref => {
      addEdge(edges, nodeIds, fromId, extractRefId(ref), RELATION.dependsOn)
    })
  })

  toArray(getField(org, 'kafkaTopics')).forEach(item => {
    if (!isObject(item)) return
    const topicId = getString(getField(item, 'id'))
    toArray(getField(item, 'inputs')).forEach(ref => {
      addEdge(edges, nodeIds, extractRefId(ref), topicId, RELATION.produces)
    })
    toArray(getField(item, 'outputs')).forEach(ref => {
      addEdge(edges, nodeIds, topicId, extractRefId(ref), RELATION.consumes)
    })
  })

  toArray(getField(org, 'httpRelations')).forEach(item => {
    if (!isObject(item)) return
    addEdge(
      edges,
      nodeIds,
      extractRefId(getField(item, 'from')),
      extractRefId(getField(item, 'to')),
      RELATION.http
    )
  })

  return edges
}

export interface CatalogImportResult {
  catalog: EntityCatalogExport
  stats: {
    schemas: number
    entities: number
    relations: number
  }
}

export const buildCatalogImportFromDocuments = (
  schemaDoc: JsonValue,
  dataDoc: JsonValue
): CatalogImportResult => {
  const defs = extractDefs(schemaDoc)
  const schemas = createEntitySchemas(schemaDoc, defs)
  const entities = collectEntities(dataDoc)
  const edges = collectEdges(dataDoc, entities)
  const name =
    getString(getField(dataDoc, 'title')) ??
    getString(getField(schemaDoc, 'title')) ??
    `Atlas ${new Date().toISOString().slice(0, 10)}`

  return {
    catalog: {
      name,
      description: null,
      schemas,
      entities: [...entities, ...edges],
    },
    stats: {
      schemas: schemas.length,
      entities: entities.length,
      relations: edges.length,
    },
  }
}
