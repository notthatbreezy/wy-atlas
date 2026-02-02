import type { JsonSchema } from '@jsonforms/core'
import type { JsonValue } from '@/lib/tauri-bindings'

type JsonObject = Record<string, JsonValue>

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const decodePointer = (segment: string) =>
  segment.replace(/~1/g, '/').replace(/~0/g, '~')

const resolvePointer = (root: JsonValue, pointer: string): JsonValue => {
  if (!pointer.startsWith('#/')) return {}
  const parts = pointer
    .slice(2)
    .split('/')
    .map(part => decodePointer(part))
  let current: JsonValue = root
  for (const part of parts) {
    if (!isObject(current)) return {}
    current = current[part] ?? null
  }
  return current
}

const mergeSchemas = (base: JsonValue, next: JsonValue): JsonValue => {
  if (!isObject(base) || !isObject(next)) {
    return next
  }

  const result: JsonObject = { ...base }

  Object.entries(next).forEach(([key, value]) => {
    if (key === 'required' && Array.isArray(result.required)) {
      const nextRequired = Array.isArray(value) ? value : []
      const merged = Array.from(new Set([...result.required, ...nextRequired]))
      result.required = merged as JsonValue
      return
    }

    if (
      key === 'properties' &&
      isObject(result.properties ?? null) &&
      isObject(value)
    ) {
      const mergedProps: JsonObject = isObject(result.properties ?? null)
        ? { ...(result.properties as JsonObject) }
        : {}
      Object.entries(value).forEach(([propKey, propValue]) => {
        mergedProps[propKey] = mergeSchemas(
          mergedProps[propKey] ?? null,
          propValue as JsonValue
        )
      })
      result.properties = mergedProps
      return
    }

    if (key === 'items' && isObject(result.items ?? null) && isObject(value)) {
      result.items = mergeSchemas(result.items ?? null, value)
      return
    }

    if (isObject(result[key] ?? null) && isObject(value)) {
      result[key] = mergeSchemas(result[key] ?? null, value)
      return
    }

    result[key] = value
  })

  return result
}

const dereferenceSchema = (
  node: JsonValue,
  root: JsonValue,
  resolving: Set<string>
): JsonValue => {
  if (Array.isArray(node)) {
    return node.map(item => dereferenceSchema(item, root, resolving))
  }

  if (!isObject(node)) return node

  if (typeof node.$ref === 'string') {
    const ref = node.$ref
    if (resolving.has(ref)) {
      return { ...node, $ref: ref }
    }
    resolving.add(ref)
    const resolved = dereferenceSchema(
      resolvePointer(root, ref),
      root,
      resolving
    )
    resolving.delete(ref)
    const { $ref: _ref, ...rest } = node
    if (Object.keys(rest).length === 0) {
      return resolved
    }
    return mergeSchemas(resolved, dereferenceSchema(rest, root, resolving))
  }

  const entries = Object.entries(node)
  const mapped: JsonObject = {}
  entries.forEach(([key, value]) => {
    mapped[key] = dereferenceSchema(value ?? null, root, resolving)
  })
  return mapped
}

const mergeAllOf = (node: JsonValue): JsonValue => {
  if (Array.isArray(node)) {
    return node.map(item => mergeAllOf(item))
  }
  if (!isObject(node)) return node

  const { allOf, ...rest } = node
  if (Array.isArray(allOf)) {
    let merged: JsonValue = mergeAllOf(rest)
    allOf.forEach(item => {
      merged = mergeSchemas(merged, mergeAllOf(item))
    })
    return merged
  }

  const mapped: JsonObject = {}
  Object.entries(rest).forEach(([key, value]) => {
    mapped[key] = mergeAllOf(value)
  })
  return mapped
}

const isNullSchema = (value: JsonValue): boolean =>
  isObject(value) && value.type === 'null'

const normalizeUnions = (node: JsonValue): JsonValue => {
  if (Array.isArray(node)) {
    return node.map(item => normalizeUnions(item))
  }
  if (!isObject(node)) return node

  const anyOf = Array.isArray(node.anyOf)
    ? node.anyOf.map(item => normalizeUnions(item))
    : null
  const oneOf = Array.isArray(node.oneOf)
    ? node.oneOf.map(item => normalizeUnions(item))
    : null

  const union = anyOf ?? oneOf
  if (union) {
    const nullIndex = union.findIndex(item => isNullSchema(item))
    if (nullIndex !== -1) {
      const nonNullSchemas = union.filter((_, index) => index !== nullIndex)
      if (nonNullSchemas.length === 1) {
        const baseSchema = nonNullSchemas[0] ?? null
        if (isObject(baseSchema)) {
          const updated: JsonObject = { ...baseSchema, nullable: true }
          const baseType = updated.type
          if (typeof baseType === 'string') {
            updated.type = [baseType, 'null']
          } else if (Array.isArray(baseType)) {
            updated.type = baseType.includes('null')
              ? baseType
              : [...baseType, 'null']
          }
          return updated
        }
        return baseSchema
      }
    }
  }

  const mapped: JsonObject = {}
  Object.entries(node).forEach(([key, value]) => {
    mapped[key] = normalizeUnions(value ?? null)
  })
  return mapped
}

export function normalizeJsonSchema(schema?: JsonSchema): JsonSchema {
  if (!schema) return {}
  const cloned = JSON.parse(JSON.stringify(schema)) as JsonValue
  const deref = dereferenceSchema(cloned, cloned, new Set())
  const merged = mergeAllOf(deref)
  const normalized = normalizeUnions(merged)
  return normalized as JsonSchema
}
