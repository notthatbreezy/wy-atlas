use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

/// Note color options
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type, PartialEq, Eq, Hash, Default)]
#[serde(rename_all = "snake_case")]
pub enum NoteColor {
    #[default]
    Yellow,
    Pink,
    Blue,
    Green,
    Purple,
    Orange,
    Gray,
}

/// Note priority levels
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type, PartialEq, Eq, Hash, Default)]
#[serde(rename_all = "snake_case")]
pub enum NotePriority {
    #[default]
    Low,
    Med,
    High,
    Crit,
}

/// Metadata for a single note
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct NoteMetadata {
    pub id: String,
    pub filename: String,
    #[serde(default = "default_title")]
    pub title: String,
    pub created_at: DateTime<Utc>,
    pub modified_at: DateTime<Utc>,
    pub color: NoteColor,
    #[serde(default)]
    pub priority: NotePriority,
    pub tags: Vec<String>,
    pub pinned: bool,
}

/// Complete note with content
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct Note {
    pub id: String,
    pub content: String,
    #[serde(default = "default_title")]
    pub title: String,
    pub created_at: DateTime<Utc>,
    pub modified_at: DateTime<Utc>,
    pub color: NoteColor,
    #[serde(default)]
    pub priority: NotePriority,
    pub tags: Vec<String>,
    pub pinned: bool,
}

/// Notes index stored in metadata.json
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotesIndex {
    pub version: u32,
    pub notes: HashMap<String, NoteMetadata>,
}

impl NotesIndex {
    const CURRENT_VERSION: u32 = 1;

    fn new() -> Self {
        Self {
            version: Self::CURRENT_VERSION,
            notes: HashMap::new(),
        }
    }
}

fn default_title() -> String {
    "Untitled Log".to_string()
}

/// Global state for notes
pub struct NotesState {
    index: Mutex<NotesIndex>,
    notes_dir: PathBuf,
    metadata_path: PathBuf,
}

impl NotesState {
    pub fn new(app_handle: &AppHandle) -> Result<Self, String> {
        let app_data_dir = app_handle
            .path()
            .app_data_dir()
            .map_err(|e| format!("Failed to get app data dir: {}", e))?;

        let notes_dir = app_data_dir.join("notes");
        let metadata_path = app_data_dir.join("metadata.json");

        // Create notes directory if it doesn't exist
        std::fs::create_dir_all(&notes_dir)
            .map_err(|e| format!("Failed to create notes directory: {}", e))?;

        // Load or create index
        let index = if metadata_path.exists() {
            let content = std::fs::read_to_string(&metadata_path)
                .map_err(|e| format!("Failed to read metadata: {}", e))?;
            serde_json::from_str(&content)
                .map_err(|e| format!("Failed to parse metadata: {}", e))?
        } else {
            NotesIndex::new()
        };

        Ok(Self {
            index: Mutex::new(index),
            notes_dir,
            metadata_path,
        })
    }

    fn save_index(&self) -> Result<(), String> {
        let index = self.index.lock().unwrap();
        let content = serde_json::to_string_pretty(&*index)
            .map_err(|e| format!("Failed to serialize index: {}", e))?;
        std::fs::write(&self.metadata_path, content)
            .map_err(|e| format!("Failed to write metadata: {}", e))?;
        Ok(())
    }

    fn note_path(&self, id: &str) -> PathBuf {
        self.notes_dir.join(format!("{}.md", id))
    }
}

/// Create a new note
#[tauri::command]
#[specta::specta]
pub fn create_note(state: State<NotesState>) -> Result<Note, String> {
    let now = Utc::now();
    let id = Uuid::new_v4().to_string();

    let note = Note {
        id: id.clone(),
        content: String::new(),
        title: default_title(),
        created_at: now,
        modified_at: now,
        color: NoteColor::default(),
        priority: NotePriority::default(),
        tags: Vec::new(),
        pinned: false,
    };

    let metadata = NoteMetadata {
        id: id.clone(),
        filename: format!("{}.md", id),
        title: note.title.clone(),
        created_at: now,
        modified_at: now,
        color: note.color,
        priority: note.priority,
        tags: note.tags.clone(),
        pinned: note.pinned,
    };

    // Save to disk
    std::fs::write(state.note_path(&id), &note.content)
        .map_err(|e| format!("Failed to write note: {}", e))?;

    // Update index
    state
        .index
        .lock()
        .unwrap()
        .notes
        .insert(id.clone(), metadata);
    state.save_index()?;

    Ok(note)
}

/// Get all note metadata (for list view)
#[tauri::command]
#[specta::specta]
pub fn get_all_notes(state: State<NotesState>) -> Result<Vec<NoteMetadata>, String> {
    let index = state.index.lock().unwrap();
    let mut notes: Vec<NoteMetadata> = index.notes.values().cloned().collect();

    // Sort: pinned first, then by modified date
    notes.sort_by(|a, b| match (a.pinned, b.pinned) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => b.modified_at.cmp(&a.modified_at),
    });

    Ok(notes)
}

/// Get a specific note with content
#[tauri::command]
#[specta::specta]
pub fn get_note(state: State<NotesState>, id: String) -> Result<Note, String> {
    let index = state.index.lock().unwrap();
    let metadata = index
        .notes
        .get(&id)
        .ok_or_else(|| format!("Note not found: {}", id))?;

    let content = std::fs::read_to_string(state.note_path(&id))
        .map_err(|e| format!("Failed to read note: {}", e))?;

    Ok(Note {
        id: metadata.id.clone(),
        content,
        title: metadata.title.clone(),
        created_at: metadata.created_at,
        modified_at: metadata.modified_at,
        color: metadata.color,
        priority: metadata.priority,
        tags: metadata.tags.clone(),
        pinned: metadata.pinned,
    })
}

/// Update note content
#[tauri::command]
#[specta::specta]
pub fn update_note_content(
    state: State<NotesState>,
    id: String,
    content: String,
) -> Result<(), String> {
    let mut index = state.index.lock().unwrap();
    let metadata = index
        .notes
        .get_mut(&id)
        .ok_or_else(|| format!("Note not found: {}", id))?;

    // Update modified time
    metadata.modified_at = Utc::now();
    drop(index);

    // Save content
    std::fs::write(state.note_path(&id), &content)
        .map_err(|e| format!("Failed to write note: {}", e))?;

    state.save_index()?;
    Ok(())
}

/// Update note metadata (color, tags, pinned)
#[tauri::command]
#[specta::specta]
pub fn update_note_metadata(
    state: State<NotesState>,
    id: String,
    color: Option<NoteColor>,
    title: Option<String>,
    priority: Option<NotePriority>,
    tags: Option<Vec<String>>,
    pinned: Option<bool>,
) -> Result<(), String> {
    let mut index = state.index.lock().unwrap();
    let metadata = index
        .notes
        .get_mut(&id)
        .ok_or_else(|| format!("Note not found: {}", id))?;

    if let Some(color) = color {
        metadata.color = color;
    }
    if let Some(title) = title {
        metadata.title = title;
    }
    if let Some(priority) = priority {
        metadata.priority = priority;
    }
    if let Some(tags) = tags {
        metadata.tags = tags;
    }
    if let Some(pinned) = pinned {
        metadata.pinned = pinned;
    }

    metadata.modified_at = Utc::now();
    drop(index);

    state.save_index()?;
    Ok(())
}

/// Delete a note
#[tauri::command]
#[specta::specta]
pub fn delete_note(state: State<NotesState>, id: String) -> Result<(), String> {
    let path = state.note_path(&id);
    if path.exists() {
        std::fs::remove_file(&path).map_err(|e| format!("Failed to delete note file: {}", e))?;
    }

    state.index.lock().unwrap().notes.remove(&id);
    state.save_index()?;

    Ok(())
}

/// Search notes by content or tags
#[tauri::command]
#[specta::specta]
pub fn search_notes(state: State<NotesState>, query: String) -> Result<Vec<Note>, String> {
    let index = state.index.lock().unwrap();
    let query_lower = query.to_lowercase();
    let mut results = Vec::new();

    for metadata in index.notes.values() {
        // Search in tags
        let tag_match = metadata
            .tags
            .iter()
            .any(|tag| tag.to_lowercase().contains(&query_lower));

        if tag_match {
            let content =
                std::fs::read_to_string(state.note_path(&metadata.id)).unwrap_or_default();
            results.push(Note {
                id: metadata.id.clone(),
                content,
                title: metadata.title.clone(),
                created_at: metadata.created_at,
                modified_at: metadata.modified_at,
                color: metadata.color,
                priority: metadata.priority,
                tags: metadata.tags.clone(),
                pinned: metadata.pinned,
            });
            continue;
        }

        // Search in content
        if let Ok(content) = std::fs::read_to_string(state.note_path(&metadata.id)) {
            if content.to_lowercase().contains(&query_lower) {
                results.push(Note {
                    id: metadata.id.clone(),
                    content,
                    title: metadata.title.clone(),
                    created_at: metadata.created_at,
                    modified_at: metadata.modified_at,
                    color: metadata.color,
                    priority: metadata.priority,
                    tags: metadata.tags.clone(),
                    pinned: metadata.pinned,
                });
            }
        }
    }

    Ok(results)
}
