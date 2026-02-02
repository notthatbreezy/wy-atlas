use crate::commands::entities::{delete_schema, get_schemas, upsert_schema, EntityCatalogState};
use crate::types::EntitySchema;
use tauri::State;

/// Create or update a catalog schema.
#[tauri::command]
#[specta::specta]
pub fn upsert_entity_schema(
    state: State<EntityCatalogState>,
    schema: EntitySchema,
) -> Result<EntitySchema, String> {
    upsert_schema(&state, schema)
}

/// Get all catalog schemas.
#[tauri::command]
#[specta::specta]
pub fn get_entity_schemas(state: State<EntityCatalogState>) -> Result<Vec<EntitySchema>, String> {
    get_schemas(&state)
}

/// Delete a catalog schema by id.
#[tauri::command]
#[specta::specta]
pub fn delete_entity_schema(state: State<EntityCatalogState>, id: String) -> Result<(), String> {
    delete_schema(&state, &id)
}
