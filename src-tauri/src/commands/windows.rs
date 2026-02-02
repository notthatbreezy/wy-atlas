use tauri::{AppHandle, Manager, WebviewWindowBuilder};

/// Open a note in a new window
#[tauri::command]
#[specta::specta]
pub async fn open_note_window(app: AppHandle, note_id: String, pinned: bool) -> Result<(), String> {
    let window_label = format!("note-{}", note_id);

    log::info!("Opening note window for ID: {}", note_id);

    // Check if window already exists
    if let Some(window) = app.get_webview_window(&window_label) {
        log::info!("Note window already exists, focusing");
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    // Create new window - use Default::default() to load from same origin
    log::info!("Creating new note window");

    let window = WebviewWindowBuilder::new(&app, &window_label, Default::default())
        .title("Note")
        .inner_size(600.0, 700.0)
        .min_inner_size(400.0, 300.0)
        .resizable(true)
        .decorations(false)
        .build()
        .map_err(|e| format!("Failed to create window: {}", e))?;

    log::info!("Note window created successfully");

    // Set always on top if pinned
    if pinned {
        window.set_always_on_top(true).map_err(|e| e.to_string())?;
    }

    // Note: Dev tools can be opened manually with F12 if needed
    // Uncomment below to auto-open dev tools in debug builds:
    // #[cfg(debug_assertions)]
    // {
    //     let _ = window.open_devtools();
    // }

    Ok(())
}

/// Open an entity in a new window
#[tauri::command]
#[specta::specta]
pub async fn open_entity_window(app: AppHandle, entity_id: String) -> Result<(), String> {
    let window_label = format!("entity-{}", entity_id);

    log::info!("Opening entity window for ID: {}", entity_id);

    if let Some(window) = app.get_webview_window(&window_label) {
        log::info!("Entity window already exists, focusing");
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let _window = WebviewWindowBuilder::new(&app, &window_label, Default::default())
        .title("Entity")
        .inner_size(700.0, 800.0)
        .min_inner_size(520.0, 420.0)
        .resizable(true)
        .decorations(false)
        .build()
        .map_err(|e| format!("Failed to create window: {}", e))?;

    log::info!("Entity window created successfully");

    Ok(())
}

/// Toggle window always on top
#[tauri::command]
#[specta::specta]
pub fn toggle_window_pin(app: AppHandle, window_label: String) -> Result<bool, String> {
    let window = app
        .get_webview_window(&window_label)
        .ok_or_else(|| "Window not found".to_string())?;

    // Get current state (we'll need to track this differently in production)
    // For now, we'll toggle it
    let is_pinned = window.is_always_on_top().map_err(|e| e.to_string())?;

    window
        .set_always_on_top(!is_pinned)
        .map_err(|e| e.to_string())?;

    Ok(!is_pinned)
}

/// Close a note window
#[tauri::command]
#[specta::specta]
pub fn close_note_window(app: AppHandle, note_id: String) -> Result<(), String> {
    let window_label = format!("note-{}", note_id);

    if let Some(window) = app.get_webview_window(&window_label) {
        window.close().map_err(|e| e.to_string())?;
    }

    Ok(())
}
