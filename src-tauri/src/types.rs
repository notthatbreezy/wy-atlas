//! Shared types and validation functions for the Tauri application.

use chrono::{DateTime, Utc};
use regex::Regex;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::sync::LazyLock;

/// Maximum size for recovery data files (10MB)
pub const MAX_RECOVERY_DATA_BYTES: u32 = 10_485_760;

/// Pre-compiled regex pattern for filename validation.
/// Only allows alphanumeric characters, dashes, underscores, and a single extension.
pub static FILENAME_PATTERN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9]+)?$")
        .expect("Failed to compile filename regex pattern")
});

// ============================================================================
// Preferences
// ============================================================================

/// Application preferences that persist to disk.
/// Only contains settings that should be saved between sessions.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct AppPreferences {
    #[serde(default = "default_theme")]
    pub theme: String,
    /// User's preferred language (e.g., "en", "es", "de")
    /// If None, uses system locale detection
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default = "default_phosphor")]
    pub phosphor: u8,
    #[serde(default = "default_scanlines")]
    pub scanlines: bool,
    #[serde(default = "default_glow")]
    pub glow: bool,
    #[serde(default = "default_font_shape")]
    pub font_shape: String,
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            language: None,
            phosphor: default_phosphor(),
            scanlines: default_scanlines(),
            glow: default_glow(),
            font_shape: default_font_shape(),
        }
    }
}

fn default_theme() -> String {
    "system".to_string()
}

fn default_phosphor() -> u8 {
    88
}

fn default_scanlines() -> bool {
    true
}

fn default_glow() -> bool {
    true
}

fn default_font_shape() -> String {
    "normal".to_string()
}

// ============================================================================
// Entity Catalog & Graph
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum EntityKind {
    Node,
    Edge,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct EntitySchema {
    pub id: String,
    pub name: String,
    pub version: String,
    pub json_schema: serde_json::Value,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct Entity {
    pub id: String,
    pub schema_id: String,
    pub label: String,
    pub data: serde_json::Value,
    pub kind: EntityKind,
    #[serde(default)]
    pub from_id: Option<String>,
    #[serde(default)]
    pub to_id: Option<String>,
    #[serde(default)]
    pub relation: Option<String>,
    pub created_at: DateTime<Utc>,
    pub modified_at: DateTime<Utc>,
    #[serde(default)]
    pub incomplete: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, Default)]
pub struct EntityFilter {
    #[serde(default)]
    pub schema_id: Option<String>,
    #[serde(default)]
    pub kind: Option<EntityKind>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct EntityCatalog {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    #[serde(default)]
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct EntityCatalogExport {
    pub name: String,
    pub description: Option<String>,
    pub schemas: Vec<EntitySchema>,
    pub entities: Vec<Entity>,
}

// ============================================================================
// Recovery Errors
// ============================================================================

/// Error types for recovery operations (typed for frontend matching)
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "type")]
pub enum RecoveryError {
    /// File does not exist (expected case, not a failure)
    FileNotFound,
    /// Filename validation failed
    ValidationError { message: String },
    /// Data exceeds size limit
    DataTooLarge { max_bytes: u32 },
    /// File system read/write error
    IoError { message: String },
    /// JSON serialization/deserialization error
    ParseError { message: String },
}

impl std::fmt::Display for RecoveryError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RecoveryError::FileNotFound => write!(f, "File not found"),
            RecoveryError::ValidationError { message } => write!(f, "Validation error: {message}"),
            RecoveryError::DataTooLarge { max_bytes } => {
                write!(f, "Data too large (max {max_bytes} bytes)")
            }
            RecoveryError::IoError { message } => write!(f, "IO error: {message}"),
            RecoveryError::ParseError { message } => write!(f, "Parse error: {message}"),
        }
    }
}

// ============================================================================
// Validation Functions
// ============================================================================

/// Validates a filename for safe file system operations.
/// Only allows alphanumeric characters, dashes, underscores, and a single extension.
pub fn validate_filename(filename: &str) -> Result<(), String> {
    if filename.is_empty() {
        return Err("Filename cannot be empty".to_string());
    }

    if filename.chars().count() > 100 {
        return Err("Filename too long (max 100 characters)".to_string());
    }

    if !FILENAME_PATTERN.is_match(filename) {
        return Err(
            "Invalid filename: only alphanumeric characters, dashes, underscores, and dots allowed"
                .to_string(),
        );
    }

    Ok(())
}

/// Validates string input length (by character count, not bytes).
pub fn validate_string_input(input: &str, max_len: usize, field_name: &str) -> Result<(), String> {
    let char_count = input.chars().count();
    if char_count > max_len {
        return Err(format!("{field_name} too long (max {max_len} characters)"));
    }
    Ok(())
}

/// Validates theme value.
pub fn validate_theme(theme: &str) -> Result<(), String> {
    match theme {
        "light" | "dark" | "system" => Ok(()),
        _ => Err("Invalid theme: must be 'light', 'dark', or 'system'".to_string()),
    }
}

/// Validates phosphor brightness percentage (0-100).
pub fn validate_phosphor(phosphor: u8) -> Result<(), String> {
    if phosphor > 100 {
        return Err("Invalid phosphor: must be between 0 and 100".to_string());
    }
    Ok(())
}

/// Validates font shape option.
pub fn validate_font_shape(font_shape: &str) -> Result<(), String> {
    match font_shape {
        "normal" | "condensed" | "wide" => Ok(()),
        _ => Err("Invalid font shape: must be 'normal', 'condensed', or 'wide'".to_string()),
    }
}

/// Slugifies a label into a human-readable ID.
pub fn slugify_label(label: &str) -> String {
    let mut slug = String::with_capacity(label.len());
    let mut last_dash = false;

    for ch in label.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            last_dash = false;
            continue;
        }

        if !last_dash {
            slug.push('-');
            last_dash = true;
        }
    }

    slug.trim_matches('-').to_string()
}
