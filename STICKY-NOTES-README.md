# Sticky Notes - Tauri Edition

A modern desktop sticky notes app built with Tauri, React, TypeScript, and CodeMirror.

## Features Implemented

### ✅ Core Features

- **Create/Edit/Delete Notes** - Full CRUD operations
- **Markdown Support** - Write notes in Markdown with syntax highlighting
- **Emacs Keybindings** - CodeMirror with full Emacs key support (C-f, M-f, C-a, C-e, etc.)
- **Note Colors** - 7 color options (yellow, pink, blue, green, purple, orange, gray)
- **Tags** - Add and filter notes by tags
- **Pin Notes** - Keep important notes at the top
- **Search** - Find notes by content or tags
- **Dark Mode** - Automatic theme support

### 🏗️ Architecture

**Backend (Rust/Tauri)**

- `src-tauri/src/commands/notes.rs` - Note CRUD commands
- File-based storage in app data directory
- Individual `.md` files per note
- `metadata.json` index for fast access
- Type-safe bindings with tauri-specta

**Frontend (React/TypeScript)**

- `src/components/StickyNotesApp.tsx` - Main app component
- `src/components/NoteEditor.tsx` - CodeMirror editor with Emacs bindings
- `src/components/NoteCard.tsx` - Note preview cards
- `src/components/NoteWindow.tsx` - Note editing dialog
- `src/hooks/useNotes.ts` - React Query hooks for data fetching
- shadcn/ui components for consistent UI

### 📁 Data Storage

Notes are stored in:

```
%APPDATA%/sticky-notes/
  ├── notes/
  │   ├── {uuid}.md
  │   ├── {uuid}.md
  │   └── ...
  └── metadata.json
```

### 🎨 Theme

Note colors are defined in `src/theme-variables.css` with separate light/dark mode values.

## Development

### Prerequisites

- Node.js 20+
- Rust 1.82+
- Tauri CLI

### Commands

```bash
# Install dependencies
npm install

# Run development server
npm run tauri:dev

# Build for production
npm run tauri:build

# Run tests
npm test
npm run rust:test

# Lint and format
npm run fix:all
```

### Emacs Keybindings

CodeMirror provides built-in Emacs keybindings:

**Movement**

- `C-f` / `C-b` - Forward/backward character
- `M-f` / `M-b` - Forward/backward word
- `C-n` / `C-p` - Next/previous line
- `C-a` / `C-e` - Beginning/end of line
- `M-<` / `M->` - Beginning/end of buffer

**Editing**

- `C-d` / `M-d` - Delete character/word
- `C-k` - Kill line
- `C-y` - Yank (paste)
- `C-space` - Set mark
- `C-w` / `M-w` - Kill/copy region

**And many more!** All standard Emacs text editing commands are supported.

## What's Different from the Iced Version?

### ✅ Advantages

1. **Working Emacs Keybindings** - CodeMirror has battle-tested Emacs support
2. **Rich UI Ecosystem** - React + shadcn/ui for polished components
3. **Faster Development** - Hot reload, familiar web tools
4. **Mature Text Editor** - CodeMirror handles all edge cases
5. **Better Theming** - CSS-based theming is more flexible

### ⚠️ Trade-offs

- Larger app size (~50MB vs ~10MB) due to webview
- Slightly higher memory usage
- Different architecture (web-based vs native UI)

## Next Steps

### Phase 8: System Tray

- [ ] Add system tray icon
- [ ] Quick note creation from tray
- [ ] Show note count in tray

### Phase 9: Import/Export

- [ ] Export all notes as ZIP
- [ ] Import notes from files
- [ ] Markdown preview mode

### Phase 10: Advanced Features

- [ ] Note linking
- [ ] Attachments
- [ ] Cloud sync (optional)

## License

MIT
