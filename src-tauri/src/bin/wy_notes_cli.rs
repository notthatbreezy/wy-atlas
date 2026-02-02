use clap::{Parser, Subcommand};
use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri_app_lib::types::{
    slugify_label, Entity, EntityCatalog, EntityCatalogExport, EntitySchema,
};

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

#[derive(Parser)]
#[command(name = "wy-notes-cli", version, about = "WY Notes catalog CLI")]
struct Cli {
    /// Override the app data directory
    #[arg(long)]
    data_dir: Option<PathBuf>,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    Catalog {
        #[command(subcommand)]
        command: CatalogCommand,
    },
    Entity {
        #[command(subcommand)]
        command: EntityCommand,
    },
    Schema {
        #[command(subcommand)]
        command: SchemaCommand,
    },
}

#[derive(Subcommand)]
enum CatalogCommand {
    List,
    Use {
        id: String,
    },
    Export {
        output: Option<PathBuf>,
    },
    Import {
        input: PathBuf,
        #[arg(long)]
        activate: bool,
    },
    Replace {
        input: PathBuf,
    },
    Backup,
    Restore {
        input: PathBuf,
    },
}

#[derive(Subcommand)]
enum EntityCommand {
    List,
    Add {
        schema_id: String,
        label: String,
        #[arg(long)]
        data: Option<String>,
    },
    Update {
        id: String,
        #[arg(long)]
        label: Option<String>,
        #[arg(long)]
        data: Option<String>,
    },
    Delete {
        id: String,
    },
}

#[derive(Subcommand)]
enum SchemaCommand {
    List,
    Upsert {
        name: String,
        #[arg(long)]
        id: Option<String>,
        #[arg(long, default_value = "1.0.0")]
        version: String,
        #[arg(long)]
        json: String,
    },
    Delete {
        id: String,
    },
}

fn main() -> Result<(), String> {
    let cli = Cli::parse();
    let data_dir = resolve_data_dir(cli.data_dir)?;
    let catalogs_dir = data_dir.join("catalogs");
    fs::create_dir_all(&catalogs_dir).map_err(|e| format!("Failed to create catalog dir: {e}"))?;

    let index_path = catalogs_dir.join("index.json");
    let mut index = load_index(&index_path, CatalogIndex::new())?;
    if index.catalogs.is_empty() {
        let now = chrono::Utc::now();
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
        save_index(&index_path, &index)?;
    }

    match cli.command {
        Command::Catalog { command } => {
            handle_catalog(command, &catalogs_dir, &mut index, &index_path)
        }
        Command::Entity { command } => {
            handle_entity(command, &catalogs_dir, &mut index, &index_path)
        }
        Command::Schema { command } => {
            handle_schema(command, &catalogs_dir, &mut index, &index_path)
        }
    }
}

fn handle_catalog(
    command: CatalogCommand,
    catalogs_dir: &Path,
    index: &mut CatalogIndex,
    index_path: &Path,
) -> Result<(), String> {
    match command {
        CatalogCommand::List => {
            let active_id = index.active_catalog_id.as_deref();
            for catalog in index.catalogs.values() {
                let marker = if active_id == Some(catalog.id.as_str()) {
                    "*"
                } else {
                    " "
                };
                println!("{marker} {} ({})", catalog.name, catalog.id);
            }
            Ok(())
        }
        CatalogCommand::Use { id } => {
            let catalog_id = normalize_catalog_id(&id)?;
            if !index.catalogs.contains_key(&catalog_id) {
                return Err(format!("Catalog not found: {catalog_id}"));
            }
            index.active_catalog_id = Some(catalog_id);
            save_index(index_path, index)
        }
        CatalogCommand::Export { output } => {
            let export = export_active_catalog(catalogs_dir, index)?;
            if let Some(path) = output {
                let content = serde_json::to_string_pretty(&export)
                    .map_err(|e| format!("Failed to serialize export: {e}"))?;
                write_atomic(&path, &content)?;
                println!("Exported catalog to {}", path.display());
            } else {
                let content = serde_json::to_string_pretty(&export)
                    .map_err(|e| format!("Failed to serialize export: {e}"))?;
                println!("{content}");
            }
            Ok(())
        }
        CatalogCommand::Import { input, activate } => {
            let content = fs::read_to_string(&input).map_err(|e| format!("Failed to read: {e}"))?;
            let catalog: EntityCatalogExport =
                serde_json::from_str(&content).map_err(|e| format!("Failed to parse JSON: {e}"))?;
            let catalog_id = normalize_catalog_id(&catalog.name)?;
            if index.catalogs.contains_key(&catalog_id) {
                return Err(format!("Catalog already exists: {catalog_id}"));
            }
            let now = chrono::Utc::now();
            let record = EntityCatalog {
                id: catalog_id.clone(),
                name: catalog.name,
                description: catalog.description,
                created_at: now,
                updated_at: now,
                is_active: false,
            };
            index.catalogs.insert(catalog_id.clone(), record);
            if activate {
                index.active_catalog_id = Some(catalog_id.clone());
            }
            save_index(index_path, index)?;

            let data_path = catalogs_dir.join(&catalog_id);
            fs::create_dir_all(&data_path)
                .map_err(|e| format!("Failed to create catalog dir: {e}"))?;
            let schemas = SchemasIndex {
                version: SchemasIndex::CURRENT_VERSION,
                schemas: catalog
                    .schemas
                    .into_iter()
                    .map(|schema| (schema.id.clone(), schema))
                    .collect(),
            };
            let entities = EntitiesIndex {
                version: EntitiesIndex::CURRENT_VERSION,
                entities: catalog
                    .entities
                    .into_iter()
                    .map(|entity| (entity.id.clone(), entity))
                    .collect(),
            };
            save_catalog_data(&data_path, &schemas, &entities)?;
            Ok(())
        }
        CatalogCommand::Replace { input } => {
            let active_id = active_catalog_id(index)?;
            let backup_path = backup_active_catalog(catalogs_dir, index)?;
            println!("Backup saved to {}", backup_path.display());

            let content = fs::read_to_string(&input).map_err(|e| format!("Failed to read: {e}"))?;
            let catalog: EntityCatalogExport =
                serde_json::from_str(&content).map_err(|e| format!("Failed to parse JSON: {e}"))?;

            let data_path = catalogs_dir.join(&active_id);
            fs::create_dir_all(&data_path)
                .map_err(|e| format!("Failed to create catalog dir: {e}"))?;
            let schemas = SchemasIndex {
                version: SchemasIndex::CURRENT_VERSION,
                schemas: catalog
                    .schemas
                    .into_iter()
                    .map(|schema| (schema.id.clone(), schema))
                    .collect(),
            };
            let entities = EntitiesIndex {
                version: EntitiesIndex::CURRENT_VERSION,
                entities: catalog
                    .entities
                    .into_iter()
                    .map(|entity| (entity.id.clone(), entity))
                    .collect(),
            };
            save_catalog_data(&data_path, &schemas, &entities)?;
            Ok(())
        }
        CatalogCommand::Backup => {
            let backup_path = backup_active_catalog(catalogs_dir, index)?;
            println!("Backup saved to {}", backup_path.display());
            Ok(())
        }
        CatalogCommand::Restore { input } => {
            let active_id = active_catalog_id(index)?;
            let content = fs::read_to_string(&input).map_err(|e| format!("Failed to read: {e}"))?;
            let catalog: EntityCatalogExport =
                serde_json::from_str(&content).map_err(|e| format!("Failed to parse JSON: {e}"))?;
            let data_path = catalogs_dir.join(&active_id);
            fs::create_dir_all(&data_path)
                .map_err(|e| format!("Failed to create catalog dir: {e}"))?;
            let schemas = SchemasIndex {
                version: SchemasIndex::CURRENT_VERSION,
                schemas: catalog
                    .schemas
                    .into_iter()
                    .map(|schema| (schema.id.clone(), schema))
                    .collect(),
            };
            let entities = EntitiesIndex {
                version: EntitiesIndex::CURRENT_VERSION,
                entities: catalog
                    .entities
                    .into_iter()
                    .map(|entity| (entity.id.clone(), entity))
                    .collect(),
            };
            save_catalog_data(&data_path, &schemas, &entities)?;
            Ok(())
        }
    }
}

fn handle_entity(
    command: EntityCommand,
    catalogs_dir: &Path,
    index: &mut CatalogIndex,
    _index_path: &Path,
) -> Result<(), String> {
    let active_id = active_catalog_id(index)?;
    let data_path = catalogs_dir.join(&active_id);
    let schemas = load_index(&data_path.join("schemas.json"), SchemasIndex::new())?;
    let mut entities = load_index(&data_path.join("entities.json"), EntitiesIndex::new())?;

    match command {
        EntityCommand::List => {
            for entity in entities.entities.values() {
                println!("{} | {} | {}", entity.id, entity.schema_id, entity.label);
            }
            Ok(())
        }
        EntityCommand::Add {
            schema_id,
            label,
            data,
        } => {
            let schema_id = normalize_schema_id(&schema_id)?;
            if !schemas.schemas.contains_key(&schema_id) {
                return Err(format!("Schema not found: {schema_id}"));
            }
            let id = uuid::Uuid::new_v4().to_string();
            let now = chrono::Utc::now();
            let payload = data
                .map(|raw| serde_json::from_str(&raw))
                .transpose()
                .map_err(|e| format!("Failed to parse data JSON: {e}"))?
                .unwrap_or_else(|| serde_json::json!({}));
            let entity = Entity {
                id: id.clone(),
                schema_id,
                label,
                data: payload,
                kind: tauri_app_lib::types::EntityKind::Node,
                from_id: None,
                to_id: None,
                relation: None,
                created_at: now,
                modified_at: now,
                incomplete: false,
            };
            entities.entities.insert(id.clone(), entity);
            save_catalog_data(&data_path, &schemas, &entities)?;
            println!("{id}");
            Ok(())
        }
        EntityCommand::Update { id, label, data } => {
            let entity = entities
                .entities
                .get_mut(&id)
                .ok_or_else(|| format!("Entity not found: {id}"))?;
            if let Some(label) = label {
                entity.label = label;
            }
            if let Some(raw) = data {
                let payload =
                    serde_json::from_str(&raw).map_err(|e| format!("Invalid JSON: {e}"))?;
                entity.data = payload;
            }
            entity.modified_at = chrono::Utc::now();
            save_catalog_data(&data_path, &schemas, &entities)
        }
        EntityCommand::Delete { id } => {
            backup_active_catalog(catalogs_dir, index)?;
            if entities.entities.remove(&id).is_none() {
                return Err(format!("Entity not found: {id}"));
            }
            save_catalog_data(&data_path, &schemas, &entities)
        }
    }
}

fn handle_schema(
    command: SchemaCommand,
    catalogs_dir: &Path,
    index: &mut CatalogIndex,
    _index_path: &Path,
) -> Result<(), String> {
    let active_id = active_catalog_id(index)?;
    let data_path = catalogs_dir.join(&active_id);
    let mut schemas = load_index(&data_path.join("schemas.json"), SchemasIndex::new())?;
    let entities = load_index(&data_path.join("entities.json"), EntitiesIndex::new())?;

    match command {
        SchemaCommand::List => {
            for schema in schemas.schemas.values() {
                println!("{} | {}", schema.id, schema.name);
            }
            Ok(())
        }
        SchemaCommand::Upsert {
            name,
            id,
            version,
            json,
        } => {
            let schema_id = normalize_schema_id(id.as_deref().unwrap_or(&name))?;
            let payload: serde_json::Value =
                serde_json::from_str(&json).map_err(|e| format!("Invalid JSON: {e}"))?;
            let now = chrono::Utc::now();
            let created_at = schemas
                .schemas
                .get(&schema_id)
                .map(|existing| existing.created_at)
                .unwrap_or(now);
            let schema = EntitySchema {
                id: schema_id.clone(),
                name,
                version,
                json_schema: payload,
                created_at,
                updated_at: now,
            };
            schemas.schemas.insert(schema_id.clone(), schema);
            save_catalog_data(&data_path, &schemas, &entities)?;
            Ok(())
        }
        SchemaCommand::Delete { id } => {
            backup_active_catalog(catalogs_dir, index)?;
            let schema_id = normalize_schema_id(&id)?;
            if schemas.schemas.remove(&schema_id).is_none() {
                return Err(format!("Schema not found: {schema_id}"));
            }
            save_catalog_data(&data_path, &schemas, &entities)
        }
    }
}

fn resolve_data_dir(override_dir: Option<PathBuf>) -> Result<PathBuf, String> {
    if let Some(dir) = override_dir {
        return Ok(dir);
    }
    let project_dirs = ProjectDirs::from("", "", "com.sticky-notes.app")
        .ok_or_else(|| "Failed to resolve app data directory".to_string())?;
    Ok(project_dirs.data_local_dir().to_path_buf())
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

fn load_index<T>(path: &Path, fallback: T) -> Result<T, String>
where
    T: for<'de> Deserialize<'de>,
{
    if path.exists() {
        let content = fs::read_to_string(path).map_err(|e| format!("Failed to read: {e}"))?;
        serde_json::from_str(&content).map_err(|e| format!("Failed to parse: {e}"))
    } else {
        Ok(fallback)
    }
}

fn save_index<T>(path: &Path, value: &T) -> Result<(), String>
where
    T: Serialize,
{
    let content =
        serde_json::to_string_pretty(value).map_err(|e| format!("Failed to serialize: {e}"))?;
    write_atomic(path, &content)
}

fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    let temp_path = path.with_extension("tmp");
    fs::write(&temp_path, content).map_err(|e| format!("Failed to write temp: {e}"))?;
    fs::rename(&temp_path, path).map_err(|e| format!("Failed to rename: {e}"))?;
    Ok(())
}

fn active_catalog_id(index: &CatalogIndex) -> Result<String, String> {
    index
        .active_catalog_id
        .clone()
        .ok_or_else(|| "No active catalog".to_string())
}

fn export_active_catalog(
    catalogs_dir: &Path,
    index: &CatalogIndex,
) -> Result<EntityCatalogExport, String> {
    let active_id = active_catalog_id(index)?;
    let catalog = index
        .catalogs
        .get(&active_id)
        .ok_or_else(|| format!("Catalog not found: {active_id}"))?;
    let data_path = catalogs_dir.join(&active_id);
    let schemas = load_index(&data_path.join("schemas.json"), SchemasIndex::new())?;
    let entities = load_index(&data_path.join("entities.json"), EntitiesIndex::new())?;
    Ok(EntityCatalogExport {
        name: catalog.name.clone(),
        description: catalog.description.clone(),
        schemas: schemas.schemas.values().cloned().collect(),
        entities: entities.entities.values().cloned().collect(),
    })
}

fn save_catalog_data(
    data_path: &Path,
    schemas: &SchemasIndex,
    entities: &EntitiesIndex,
) -> Result<(), String> {
    let schemas_content = serde_json::to_string_pretty(schemas)
        .map_err(|e| format!("Failed to serialize schemas: {e}"))?;
    write_atomic(&data_path.join("schemas.json"), &schemas_content)?;
    let entities_content = serde_json::to_string_pretty(entities)
        .map_err(|e| format!("Failed to serialize entities: {e}"))?;
    write_atomic(&data_path.join("entities.json"), &entities_content)
}

fn backup_active_catalog(catalogs_dir: &Path, index: &CatalogIndex) -> Result<PathBuf, String> {
    let export = export_active_catalog(catalogs_dir, index)?;
    let active_id = active_catalog_id(index)?;
    let backup_dir = catalogs_dir.join("backups");
    fs::create_dir_all(&backup_dir).map_err(|e| format!("Failed to create backup dir: {e}"))?;
    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S").to_string();
    let backup_path = backup_dir.join(format!("catalog-{}-{}.json", active_id, stamp));
    let content = serde_json::to_string_pretty(&export)
        .map_err(|e| format!("Failed to serialize backup: {e}"))?;
    write_atomic(&backup_path, &content)?;
    Ok(backup_path)
}
