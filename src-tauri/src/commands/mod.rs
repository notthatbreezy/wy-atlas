//! Tauri command handlers organized by domain.
//!
//! Each submodule contains related commands and their helper functions.
//! Import specific commands via their submodule (e.g., `commands::preferences::greet`).

pub mod entities;
pub mod notes;
pub mod notifications;
pub mod preferences;
pub mod recovery;
pub mod schemas;
pub mod windows;
