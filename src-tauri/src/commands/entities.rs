use crate::types::{
    slugify_label, validate_string_input, Entity, EntityCatalog, EntityCatalogExport, EntityFilter,
    EntityKind, EntitySchema,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SchemasIndex {
    version: u32,
    schemas: HashMap<String, EntitySchema>,
}

impl SchemasIndex {
    const CURRENT_VERSION: u32 = 1;

    fn new() -> Self {
        Self {
            version: Self::CURRENT_VERSION,
            schemas: HashMap::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct EntitiesIndex {
    version: u32,
    entities: HashMap<String, Entity>,
}

impl EntitiesIndex {
    const CURRENT_VERSION: u32 = 1;

    fn new() -> Self {
        Self {
            version: Self::CURRENT_VERSION,
            entities: HashMap::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CatalogIndex {
    version: u32,
    active_catalog_id: Option<String>,
    catalogs: HashMap<String, EntityCatalog>,
}

impl CatalogIndex {
    const CURRENT_VERSION: u32 = 1;

    fn new() -> Self {
        Self {
            version: Self::CURRENT_VERSION,
            active_catalog_id: None,
            catalogs: HashMap::new(),
        }
    }
}

#[derive(Debug, Clone)]
struct CatalogData {
    schemas_path: PathBuf,
    entities_path: PathBuf,
    schemas: SchemasIndex,
    entities: EntitiesIndex,
}

pub struct EntityCatalogState {
    index_path: PathBuf,
    catalogs_dir: PathBuf,
    index: Mutex<CatalogIndex>,
    catalog: Mutex<CatalogData>,
}

impl EntityCatalogState {
    pub fn new(app_handle: &AppHandle) -> Result<Self, String> {
        let app_data_dir = app_handle
            .path()
            .app_data_dir()
            .map_err(|e| format!("Failed to get app data dir: {e}"))?;

        std::fs::create_dir_all(&app_data_dir)
            .map_err(|e| format!("Failed to create app data dir: {e}"))?;

        let catalogs_dir = app_data_dir.join("catalogs");
        std::fs::create_dir_all(&catalogs_dir)
            .map_err(|e| format!("Failed to create catalogs dir: {e}"))?;

        let index_path = catalogs_dir.join("index.json");
        let mut index = load_index(&index_path, CatalogIndex::new())?;
        if index.catalogs.is_empty() {
            let now = Utc::now();
            let default_catalog = EntityCatalog {
                id: "default".to_string(),
                name: "Default Atlas".to_string(),
                description: Some("Default entity atlas".to_string()),
                created_at: now,
                updated_at: now,
                is_active: true,
            };
            index
                .catalogs
                .insert(default_catalog.id.clone(), default_catalog);
            index.active_catalog_id = Some("default".to_string());
            save_catalog_index(&index_path, &index)?;
        }

        let active_id = index
            .active_catalog_id
            .clone()
            .unwrap_or_else(|| "default".to_string());
        let catalog = load_catalog_data(&catalogs_dir, &active_id)?;

        Ok(Self {
            index_path,
            catalogs_dir,
            index: Mutex::new(index),
            catalog: Mutex::new(catalog),
        })
    }
}

fn load_index<T>(path: &Path, fallback: T) -> Result<T, String>
where
    T: for<'de> Deserialize<'de>,
{
    if path.exists() {
        let content =
            std::fs::read_to_string(path).map_err(|e| format!("Failed to read data file: {e}"))?;
        serde_json::from_str(&content).map_err(|e| format!("Failed to parse data file: {e}"))
    } else {
        Ok(fallback)
    }
}

fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    let temp_path = path.with_extension("tmp");
    std::fs::write(&temp_path, content).map_err(|e| format!("Failed to write temp file: {e}"))?;
    std::fs::rename(&temp_path, path).map_err(|e| format!("Failed to rename temp file: {e}"))?;
    Ok(())
}

fn save_catalog_index(path: &Path, index: &CatalogIndex) -> Result<(), String> {
    let content = serde_json::to_string_pretty(index)
        .map_err(|e| format!("Failed to serialize catalog index: {e}"))?;
    write_atomic(path, &content)
}

fn catalog_dir(base: &Path, catalog_id: &str) -> PathBuf {
    base.join(catalog_id)
}

fn load_catalog_data(base: &Path, catalog_id: &str) -> Result<CatalogData, String> {
    let catalog_path = catalog_dir(base, catalog_id);
    std::fs::create_dir_all(&catalog_path)
        .map_err(|e| format!("Failed to create catalog dir: {e}"))?;

    let schemas_path = catalog_path.join("schemas.json");
    let entities_path = catalog_path.join("entities.json");

    let mut schemas = load_index(&schemas_path, SchemasIndex::new())?;
    let seeded = ensure_default_schemas(&mut schemas);
    if seeded {
        let content = serde_json::to_string_pretty(&schemas)
            .map_err(|e| format!("Failed to serialize schemas: {e}"))?;
        write_atomic(&schemas_path, &content)?;
    }
    let entities = load_index(&entities_path, EntitiesIndex::new())?;

    Ok(CatalogData {
        schemas_path,
        entities_path,
        schemas,
        entities,
    })
}

fn default_project_schema() -> EntitySchema {
    let now = Utc::now();
    let json_schema = serde_json::json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Project",
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "Project title"
            },
            "description": {
                "type": "string",
                "description": "Project description",
                "format": "textarea"
            },
            "owner": {
                "type": "string",
                "description": "Project owner"
            },
            "priority": {
                "type": "string",
                "description": "Priority level",
                "enum": ["low", "med", "high", "crit"]
            }
        },
        "required": ["title"],
        "x-relations": [
            {
                "id": "note",
                "label": "Note",
                "kind": "attachment"
            },
            {
                "id": "contains",
                "label": "Contains",
                "kind": "relation",
                "relation": "contains"
            }
        ]
    });

    EntitySchema {
        id: "project".to_string(),
        name: "Project".to_string(),
        version: "1.0.0".to_string(),
        json_schema,
        created_at: now,
        updated_at: now,
    }
}

fn default_note_schema() -> EntitySchema {
    let now = Utc::now();
    let json_schema = serde_json::json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Note",
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "Note title"
            },
            "body": {
                "type": "string",
                "description": "Note content",
                "format": "textarea"
            }
        },
        "required": ["title"],
        "x-relations": [
            {
                "id": "contains",
                "label": "Contains",
                "kind": "relation",
                "relation": "contains"
            }
        ]
    });

    EntitySchema {
        id: "note".to_string(),
        name: "Note".to_string(),
        version: "1.0.0".to_string(),
        json_schema,
        created_at: now,
        updated_at: now,
    }
}

fn default_relation_schema() -> EntitySchema {
    let now = Utc::now();
    let json_schema = serde_json::json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Relation",
        "type": "object",
        "properties": {
            "label": {
                "type": "string",
                "description": "Relation label"
            }
        }
    });

    EntitySchema {
        id: "relation".to_string(),
        name: "Relation".to_string(),
        version: "1.0.0".to_string(),
        json_schema,
        created_at: now,
        updated_at: now,
    }
}

fn default_microservice_schema() -> EntitySchema {
    let now = Utc::now();
    let json_schema = serde_json::json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Service",
        "type": "object",
        "properties": {
            "name": {
                "type": "string",
                "description": "Service name"
            },
            "description": {
                "type": "string",
                "description": "Service description",
                "format": "textarea"
            },
            "owner": {
                "type": "string",
                "description": "Owning team"
            },
            "tier": {
                "type": "string",
                "description": "Service tier",
                "enum": ["edge", "core", "infra"]
            },
            "runtime": {
                "type": "string",
                "description": "Runtime platform"
            },
            "language": {
                "type": "string",
                "description": "Primary language"
            },
            "repo_url": {
                "type": "string",
                "description": "Repository URL"
            }
        },
        "required": ["name"],
        "x-relations": [
            {
                "id": "note",
                "label": "Note",
                "kind": "attachment"
            },
            {
                "id": "contains",
                "label": "Contains",
                "kind": "relation",
                "relation": "contains"
            },
            {
                "id": "depends_on",
                "label": "Depends On",
                "kind": "relation",
                "relation": "depends_on"
            }
        ]
    });

    EntitySchema {
        id: "service".to_string(),
        name: "Service".to_string(),
        version: "1.0.0".to_string(),
        json_schema,
        created_at: now,
        updated_at: now,
    }
}

fn ensure_default_schemas(schemas: &mut SchemasIndex) -> bool {
    let project_schema = default_project_schema();
    let note_schema = default_note_schema();
    let relation_schema = default_relation_schema();
    let microservice_schema = default_microservice_schema();
    let mut changed = false;

    if !schemas.schemas.contains_key(&project_schema.id) {
        schemas
            .schemas
            .insert(project_schema.id.clone(), project_schema);
        changed = true;
    }

    if !schemas.schemas.contains_key(&note_schema.id) {
        schemas.schemas.insert(note_schema.id.clone(), note_schema);
        changed = true;
    }

    if !schemas.schemas.contains_key(&relation_schema.id) {
        schemas
            .schemas
            .insert(relation_schema.id.clone(), relation_schema);
        changed = true;
    }

    if !schemas.schemas.contains_key(&microservice_schema.id) {
        schemas
            .schemas
            .insert(microservice_schema.id.clone(), microservice_schema);
        changed = true;
    }

    changed
}

fn compute_incomplete(schema: &EntitySchema, data: &serde_json::Value) -> bool {
    let required_fields = schema
        .json_schema
        .get("required")
        .and_then(|value| value.as_array())
        .map(|values| {
            values
                .iter()
                .filter_map(|value| value.as_str())
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    if required_fields.is_empty() {
        return false;
    }

    let data_object = match data.as_object() {
        Some(object) => object,
        None => return true,
    };

    required_fields.iter().any(|field| {
        let value = match data_object.get(*field) {
            Some(value) => value,
            None => return true,
        };

        match value {
            serde_json::Value::Null => true,
            serde_json::Value::String(text) => text.trim().is_empty(),
            serde_json::Value::Array(items) => items.is_empty(),
            serde_json::Value::Object(map) => map.is_empty(),
            _ => false,
        }
    })
}

fn validate_edge_fields(entity: &Entity) -> Result<(), String> {
    if entity.kind != EntityKind::Edge {
        return Ok(());
    }

    let from_id = entity
        .from_id
        .as_ref()
        .map(|value| value.trim())
        .unwrap_or_default();
    let to_id = entity
        .to_id
        .as_ref()
        .map(|value| value.trim())
        .unwrap_or_default();

    if from_id.is_empty() || to_id.is_empty() {
        return Err("Edge entities require fromId and toId".to_string());
    }

    Ok(())
}

fn normalize_entity_id(input: &str) -> Result<String, String> {
    let slug = slugify_label(input);
    if slug.is_empty() {
        return Err("Entity id cannot be empty".to_string());
    }
    Ok(slug)
}

fn normalize_schema_id(input: &str) -> Result<String, String> {
    let slug = slugify_label(input);
    if slug.is_empty() {
        return Err("Schema id cannot be empty".to_string());
    }
    Ok(slug)
}

fn normalize_catalog_id(input: &str) -> Result<String, String> {
    let slug = slugify_label(input);
    if slug.is_empty() {
        return Err("Catalog id cannot be empty".to_string());
    }
    Ok(slug)
}

fn save_catalog_data(catalog: &CatalogData) -> Result<(), String> {
    let schemas_content = serde_json::to_string_pretty(&catalog.schemas)
        .map_err(|e| format!("Failed to serialize schemas: {e}"))?;
    write_atomic(&catalog.schemas_path, &schemas_content)?;

    let entities_content = serde_json::to_string_pretty(&catalog.entities)
        .map_err(|e| format!("Failed to serialize entities: {e}"))?;
    write_atomic(&catalog.entities_path, &entities_content)
}

/// Create a new entity (node or edge).
#[tauri::command]
#[specta::specta]
pub fn create_entity(state: State<EntityCatalogState>, entity: Entity) -> Result<Entity, String> {
    validate_edge_fields(&entity)?;
    let label = if entity.label.trim().is_empty() {
        "Untitled".to_string()
    } else {
        entity.label
    };
    validate_string_input(&label, 200, "Entity label")?;

    let schema_id = normalize_schema_id(&entity.schema_id)?;

    let mut catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;
    let schema = catalog
        .schemas
        .schemas
        .get(&schema_id)
        .ok_or_else(|| format!("Schema not found: {schema_id}"))?
        .clone();

    let mut id = if entity.id.trim().is_empty() {
        Uuid::new_v4().to_string()
    } else {
        normalize_entity_id(&entity.id)?
    };

    if !entity.id.trim().is_empty() && catalog.entities.entities.contains_key(&id) {
        return Err(format!("Entity id already exists: {id}"));
    }

    while catalog.entities.entities.contains_key(&id) {
        id = Uuid::new_v4().to_string();
    }

    let now = Utc::now();
    let incomplete = compute_incomplete(&schema, &entity.data);

    let stored = Entity {
        id: id.clone(),
        schema_id,
        label,
        data: entity.data,
        kind: entity.kind,
        from_id: entity.from_id,
        to_id: entity.to_id,
        relation: entity.relation,
        created_at: now,
        modified_at: now,
        incomplete,
    };

    catalog.entities.entities.insert(id, stored.clone());
    save_catalog_data(&catalog)?;

    Ok(stored)
}

/// Update an existing entity.
#[tauri::command]
#[specta::specta]
pub fn update_entity(state: State<EntityCatalogState>, entity: Entity) -> Result<(), String> {
    validate_edge_fields(&entity)?;
    let label = if entity.label.trim().is_empty() {
        "Untitled".to_string()
    } else {
        entity.label
    };
    validate_string_input(&label, 200, "Entity label")?;

    let id = normalize_entity_id(&entity.id)?;
    let schema_id = normalize_schema_id(&entity.schema_id)?;

    let mut catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;
    let schema = catalog
        .schemas
        .schemas
        .get(&schema_id)
        .ok_or_else(|| format!("Schema not found: {schema_id}"))?
        .clone();
    let existing = catalog
        .entities
        .entities
        .get(&id)
        .ok_or_else(|| format!("Entity not found: {id}"))?
        .clone();

    let now = Utc::now();
    let incomplete = compute_incomplete(&schema, &entity.data);

    let updated = Entity {
        id: id.clone(),
        schema_id,
        label,
        data: entity.data,
        kind: entity.kind,
        from_id: entity.from_id,
        to_id: entity.to_id,
        relation: entity.relation,
        created_at: existing.created_at,
        modified_at: now,
        incomplete,
    };

    catalog.entities.entities.insert(id, updated);
    save_catalog_data(&catalog)
}

/// Delete an entity by id.
#[tauri::command]
#[specta::specta]
pub fn delete_entity(state: State<EntityCatalogState>, id: String) -> Result<(), String> {
    let id = normalize_entity_id(&id)?;
    let mut catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;

    if catalog.entities.entities.remove(&id).is_none() {
        return Err(format!("Entity not found: {id}"));
    }

    save_catalog_data(&catalog)
}

/// Get entities filtered by schema or kind.
#[tauri::command]
#[specta::specta]
pub fn get_entities(
    state: State<EntityCatalogState>,
    filter: EntityFilter,
) -> Result<Vec<Entity>, String> {
    let catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;

    let mut results: Vec<Entity> = catalog
        .entities
        .entities
        .values()
        .filter(|entity| {
            if let Some(schema_id) = filter.schema_id.as_ref() {
                if entity.schema_id != *schema_id {
                    return false;
                }
            }
            if let Some(kind) = filter.kind.as_ref() {
                if entity.kind != *kind {
                    return false;
                }
            }
            true
        })
        .cloned()
        .collect();

    results.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));

    Ok(results)
}

pub fn has_schema_entities(state: &EntityCatalogState, schema_id: &str) -> Result<bool, String> {
    let catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;

    Ok(catalog
        .entities
        .entities
        .values()
        .any(|entity| entity.schema_id == schema_id))
}

pub fn upsert_schema(
    state: &EntityCatalogState,
    schema: EntitySchema,
) -> Result<EntitySchema, String> {
    validate_string_input(&schema.name, 200, "Schema name")?;

    let mut catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;

    let schema_id = if schema.id.trim().is_empty() {
        slugify_label(&schema.name)
    } else {
        slugify_label(&schema.id)
    };

    if schema_id.is_empty() {
        return Err("Schema id cannot be empty".to_string());
    }

    if !schema.id.trim().is_empty()
        && schema_id != schema.id
        && catalog.schemas.schemas.contains_key(&schema_id)
    {
        return Err(format!("Schema id already exists: {schema_id}"));
    }

    let now = Utc::now();
    let created_at = catalog
        .schemas
        .schemas
        .get(&schema_id)
        .map(|existing| existing.created_at)
        .unwrap_or(now);

    let stored = EntitySchema {
        id: schema_id.clone(),
        name: schema.name,
        version: schema.version,
        json_schema: schema.json_schema,
        created_at,
        updated_at: now,
    };

    catalog.schemas.schemas.insert(schema_id, stored.clone());
    save_catalog_data(&catalog)?;

    Ok(stored)
}

pub fn delete_schema(state: &EntityCatalogState, id: &str) -> Result<(), String> {
    let schema_id = normalize_schema_id(id)?;

    if has_schema_entities(state, &schema_id)? {
        return Err(format!(
            "Schema has existing entities and cannot be deleted: {schema_id}"
        ));
    }

    let mut catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;
    if catalog.schemas.schemas.remove(&schema_id).is_none() {
        return Err(format!("Schema not found: {schema_id}"));
    }

    save_catalog_data(&catalog)
}

pub fn get_schemas(state: &EntityCatalogState) -> Result<Vec<EntitySchema>, String> {
    let catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;

    let mut results: Vec<EntitySchema> = catalog.schemas.schemas.values().cloned().collect();
    results.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(results)
}

fn catalog_with_active_flag(index: &CatalogIndex) -> Vec<EntityCatalog> {
    let active_id = index.active_catalog_id.as_deref();
    let mut catalogs: Vec<EntityCatalog> = index
        .catalogs
        .values()
        .cloned()
        .map(|mut catalog| {
            catalog.is_active = active_id == Some(catalog.id.as_str());
            catalog
        })
        .collect();
    catalogs.sort_by(|a, b| a.name.cmp(&b.name));
    catalogs
}

fn set_active_catalog(
    state: &EntityCatalogState,
    catalog_id: &str,
) -> Result<EntityCatalog, String> {
    let mut index = state
        .index
        .lock()
        .map_err(|_| "Failed to lock catalog index".to_string())?;
    let catalog = index
        .catalogs
        .get(catalog_id)
        .cloned()
        .ok_or_else(|| format!("Catalog not found: {catalog_id}"))?;
    index.active_catalog_id = Some(catalog_id.to_string());
    save_catalog_index(&state.index_path, &index)?;
    drop(index);

    let loaded = load_catalog_data(&state.catalogs_dir, catalog_id)?;
    let mut state_catalog = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;
    *state_catalog = loaded;

    let mut active = catalog;
    active.is_active = true;
    Ok(active)
}

/// List all catalogs.
#[tauri::command]
#[specta::specta]
pub fn list_entity_catalogs(
    state: State<EntityCatalogState>,
) -> Result<Vec<EntityCatalog>, String> {
    let index = state
        .index
        .lock()
        .map_err(|_| "Failed to lock catalog index".to_string())?;
    Ok(catalog_with_active_flag(&index))
}

/// Create a new catalog (optionally activate it).
#[tauri::command]
#[specta::specta]
pub fn create_entity_catalog(
    state: State<EntityCatalogState>,
    name: String,
    description: Option<String>,
    set_active: bool,
) -> Result<EntityCatalog, String> {
    validate_string_input(&name, 200, "Catalog name")?;
    let catalog_id = normalize_catalog_id(&name)?;

    let mut index = state
        .index
        .lock()
        .map_err(|_| "Failed to lock catalog index".to_string())?;
    if index.catalogs.contains_key(&catalog_id) {
        return Err(format!("Catalog already exists: {catalog_id}"));
    }

    let now = Utc::now();
    let catalog = EntityCatalog {
        id: catalog_id.clone(),
        name,
        description,
        created_at: now,
        updated_at: now,
        is_active: false,
    };
    index.catalogs.insert(catalog_id.clone(), catalog.clone());
    if set_active {
        index.active_catalog_id = Some(catalog_id.clone());
    }
    save_catalog_index(&state.index_path, &index)?;
    drop(index);

    let data = load_catalog_data(&state.catalogs_dir, &catalog_id)?;
    save_catalog_data(&data)?;

    if set_active {
        let mut state_catalog = state
            .catalog
            .lock()
            .map_err(|_| "Failed to lock catalog".to_string())?;
        *state_catalog = data.clone();
        let mut active = catalog;
        active.is_active = true;
        return Ok(active);
    }

    Ok(catalog)
}

/// Switch the active catalog.
#[tauri::command]
#[specta::specta]
pub fn set_active_entity_catalog(
    state: State<EntityCatalogState>,
    catalog_id: String,
) -> Result<EntityCatalog, String> {
    let catalog_id = normalize_catalog_id(&catalog_id)?;
    set_active_catalog(&state, &catalog_id)
}

/// Export the active catalog as a portable payload.
#[tauri::command]
#[specta::specta]
pub fn export_entity_catalog(
    state: State<EntityCatalogState>,
) -> Result<EntityCatalogExport, String> {
    let index = state
        .index
        .lock()
        .map_err(|_| "Failed to lock catalog index".to_string())?;
    let active_id = index
        .active_catalog_id
        .as_ref()
        .ok_or_else(|| "No active catalog".to_string())?
        .clone();
    let catalog = index
        .catalogs
        .get(&active_id)
        .cloned()
        .ok_or_else(|| format!("Catalog not found: {active_id}"))?;
    drop(index);

    let data = state
        .catalog
        .lock()
        .map_err(|_| "Failed to lock catalog".to_string())?;

    let schemas = data.schemas.schemas.values().cloned().collect::<Vec<_>>();
    let entities = data.entities.entities.values().cloned().collect::<Vec<_>>();

    Ok(EntityCatalogExport {
        name: catalog.name,
        description: catalog.description,
        schemas,
        entities,
    })
}

/// Import a catalog payload, optionally activating it.
#[tauri::command]
#[specta::specta]
pub fn import_entity_catalog(
    state: State<EntityCatalogState>,
    catalog: EntityCatalogExport,
    set_active: bool,
) -> Result<EntityCatalog, String> {
    validate_string_input(&catalog.name, 200, "Catalog name")?;
    let catalog_id = normalize_catalog_id(&catalog.name)?;

    let mut index = state
        .index
        .lock()
        .map_err(|_| "Failed to lock catalog index".to_string())?;
    if index.catalogs.contains_key(&catalog_id) {
        return Err(format!("Catalog already exists: {catalog_id}"));
    }

    let now = Utc::now();
    let new_catalog = EntityCatalog {
        id: catalog_id.clone(),
        name: catalog.name,
        description: catalog.description,
        created_at: now,
        updated_at: now,
        is_active: false,
    };
    index
        .catalogs
        .insert(catalog_id.clone(), new_catalog.clone());
    if set_active {
        index.active_catalog_id = Some(catalog_id.clone());
    }
    save_catalog_index(&state.index_path, &index)?;
    drop(index);

    let mut schemas_index = SchemasIndex::new();
    for schema in catalog.schemas {
        schemas_index.schemas.insert(schema.id.clone(), schema);
    }
    ensure_default_schemas(&mut schemas_index);

    let mut entities_index = EntitiesIndex::new();
    for entity in catalog.entities {
        entities_index.entities.insert(entity.id.clone(), entity);
    }

    let catalog_path = catalog_dir(&state.catalogs_dir, &catalog_id);
    std::fs::create_dir_all(&catalog_path)
        .map_err(|e| format!("Failed to create catalog dir: {e}"))?;
    let data = CatalogData {
        schemas_path: catalog_path.join("schemas.json"),
        entities_path: catalog_path.join("entities.json"),
        schemas: schemas_index,
        entities: entities_index,
    };
    save_catalog_data(&data)?;

    if set_active {
        let mut state_catalog = state
            .catalog
            .lock()
            .map_err(|_| "Failed to lock catalog".to_string())?;
        *state_catalog = data;
        let mut active = new_catalog;
        active.is_active = true;
        return Ok(active);
    }

    Ok(new_catalog)
}
