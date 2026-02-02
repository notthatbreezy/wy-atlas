# WY-NOTES UI Redesign Plan

## Overview

Transform the sticky notes app into a Weyland-Yutani themed terminal interface inspired by the Alien franchise. The design emulates 1980s CRT terminal aesthetics with phosphor green displays, scanline effects, and a retro-futuristic corporate aesthetic.

**Reference**: Wireframes in `/wireframes/`

---

## Design System

### Color Palette

```css
:root {
  /* Core colors - extracted from wireframes */
  --wy-black: #0a0f0a; /* Deep black background */
  --wy-green: #33ff33; /* Primary phosphor green */
  --wy-green-dim: #1a661a; /* Dimmed green for borders */
  --wy-green-glow: #39ff14; /* Bright green for glow effects */
  --wy-amber: #ff9900; /* Amber accent (cursor, highlights) */
  --wy-red: #ff3333; /* Danger/warning red */
  --wy-red-dim: #661a1a; /* Dimmed red for borders */

  /* Semantic colors */
  --wy-text-primary: var(--wy-green);
  --wy-text-secondary: #66aa66; /* Muted green for secondary text */
  --wy-border: var(--wy-green-dim);
  --wy-border-active: var(--wy-green);
  --wy-cursor: var(--wy-amber);
}
```

### Typography

**Primary Font**: [VT323](https://fonts.google.com/specimen/VT323) - Authentic DEC VT320 terminal glyphs
**Fallback**: [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono) - Modern monospace alternative

```css
@import url('https://fonts.googleapis.com/css2?family=VT323&family=IBM+Plex+Mono:wght@400;500;700&display=swap');

:root {
  --font-terminal: 'VT323', 'IBM Plex Mono', monospace;
  --font-size-base: 16px;
  --font-size-lg: 20px;
  --font-size-xl: 24px;
  --font-size-sm: 14px;
}

/* All text uppercase for terminal aesthetic */
body {
  font-family: var(--font-terminal);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
```

### Visual Effects

```css
/* Scanline overlay effect */
.scanlines::after {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    0deg,
    rgba(0, 0, 0, 0.15) 0px,
    rgba(0, 0, 0, 0.15) 1px,
    transparent 1px,
    transparent 2px
  );
  pointer-events: none;
}

/* Text glow effect */
.glow {
  text-shadow:
    0 0 5px var(--wy-green),
    0 0 10px var(--wy-green),
    0 0 20px var(--wy-green-glow);
}

/* Box border style (double-line terminal boxes) */
.terminal-box {
  border: 1px solid var(--wy-border);
  box-shadow: inset 0 0 0 1px var(--wy-border);
  background: var(--wy-black);
}

/* Active/focused state */
.terminal-box:focus-within,
.terminal-box.active {
  border-color: var(--wy-green);
  box-shadow:
    inset 0 0 0 1px var(--wy-green),
    0 0 10px rgba(51, 255, 51, 0.3);
}
```

---

## Component Specifications

### 1. Window Frame / Chrome

Based on wireframe header pattern:

```
┌─────────────────────────────────────────────────────────────┐
│ WY-NOTES :: [SCREEN TITLE]              STATUS  [+] [CFG] X │
│ [SUBTITLE / BREADCRUMB]                                     │
└─────────────────────────────────────────────────────────────┘
```

```tsx
interface WindowFrameProps {
  title: string // "WY-NOTES"
  subtitle: string // Screen title after ::
  breadcrumb?: string // Secondary info line
  status?: StatusInfo // Top-right status indicators
  onNew?: () => void // + button
  onConfig?: () => void // CFG button
  onClose?: () => void // X button
}

// Status indicators shown in header
interface StatusInfo {
  link?: 'OK' | 'WARN' | 'ERR' // Connection status
  phosphor?: number // Display brightness %
  rec?: string // Recording timer
}
```

### 2. Log Index List

Based on `wy_notes_wireframe_index.png`:

```
┌─────────────────────────────────────────────────────────────┐
│ LOG INDEX (LOCAL CACHE)                          SORT:DATE↓ │
├─────────────────────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────────────────────┐ │
│ │ LOG 0291         COFFEE: OUT              2121-01-29    │ │
│ │                  PRIORITY: LOW                          │ │
│ └─────────────────────────────────────────────────────────┘ │
│ ┌─────────────────────────────────────────────────────────┐ │
│ │ LOG 0290         ENGINE NOISE             2121-01-28    │ │
│ │                  PRIORITY: MED                          │ │
│ └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

```tsx
interface LogEntry {
  id: string
  logNumber: number // Sequential LOG XXXX number
  title: string // First line / summary
  date: string // ISO date displayed as YYYY-MM-DD
  priority: 'LOW' | 'MED' | 'HIGH' | 'CRIT'
  projectId?: string // For grouping
  tags: string[]
}

interface LogIndexProps {
  entries: LogEntry[]
  sortBy: 'date' | 'priority' | 'number'
  sortDir: 'asc' | 'desc'
  selectedId?: string
  onSelect: (id: string) => void
  onSort: (field: string) => void
}
```

### 3. Editor View

Based on `wy_notes_wireframe_editor.png`:

```
┌─────────────────────────────────────────────────────────────┐
│ DATE: 2121-01-29    TAGS: [MAINT] [COFFEE]                  │
├─────────────────────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────────────────────┐ │
│ │ 01  NOTE: COFFEE DISPENSER REPORTS LOW PRESSURE.        │ │
│ │ 02  REQUESTED SERVICE: FILTER / VALVE / LINES.          │ │
│ │ 03  STATUS: TEMPORARY BYPASS ENABLED.                   │ │
│ │ 04  REMINDER: DO NOT TELL MU/TH/UR.                     │ │
│ │ ▌5  _                                                   │ │
│ └─────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────┤
│ [EMPH] [ITAL] [UL] [STRK] [LIST] [ATTACH] │ [PRINT] [PURGE]│
└─────────────────────────────────────────────────────────────┘
```

Features:

- Line numbers displayed (01, 02, 03...)
- Amber cursor block
- Tags displayed as `[TAG]`
- Bottom toolbar with formatting and actions
- PURGE button in red (destructive)

### 4. Confirmation Dialog

Based on `wy_notes_wireframe_confirm.png`:

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│   ┌───────────────────────────────────────────────────┐     │
│   │            PURGE LOG 0291 ?                       │     │  (red border)
│   │                                                   │     │
│   │    THIS WILL ZERO LOCAL STORAGE                   │     │
│   │    AND MARK FOR SHIPBOARD DELETION.               │     │
│   │                                                   │     │
│   │   [CANCEL [N]]              [CONFIRM [Y]]         │     │
│   └───────────────────────────────────────────────────┘     │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

```tsx
interface ConfirmDialogProps {
  title: string // "PURGE LOG 0291 ?"
  message: string[] // Array of message lines
  confirmLabel: string // "CONFIRM"
  confirmKey: string // "Y"
  cancelLabel: string // "CANCEL"
  cancelKey: string // "N"
  variant: 'danger' | 'warning' | 'info'
  onConfirm: () => void
  onCancel: () => void
}
```

### 5. Settings Panel

Based on `wy_notes_wireframe_settings.png`:

Sections with label-value rows:

- DISPLAY section: PHOSPHOR, SCANLINES, GLOW, FONTSHAPE
- SYNC section: MODE, ARCHIVE, EXPORT

### 6. Status Bar (Footer)

```
┌─────────────────────────────────────────────────────────────┐
│ F1:NEW   F2:OPEN   F3:ARCHIVE   F4:PURGE   ESC:EXIT         │
└─────────────────────────────────────────────────────────────┘
```

Shows available keyboard shortcuts for current context.

---

## New Feature: Entity Catalog & Graph

### Data Model

```typescript
// Catalog schema (JSON Schema Draft 2020-12)
interface EntitySchema {
  id: string
  name: string // "PROJECT", "MEETING", "PERSON"
  version: string
  jsonSchema: Record<string, unknown> // Full JSON Schema
  createdAt: string
  updatedAt: string
}

// Node + edge entities are both stored as entities
interface Entity {
  id: string
  schemaId: string
  label: string // Display name (auto-slugified for ID)
  data: Record<string, unknown> // JSON schema-conformant payload
  kind: 'node' | 'edge'
  // Edge-specific fields (only when kind === 'edge')
  fromId?: string
  toId?: string
  relation?: string
  createdAt: string
  modifiedAt: string
  incomplete?: boolean // True when required schema fields are missing
}
```

### Rust Backend Commands

```rust
// Catalog schemas
#[tauri::command]
pub async fn upsert_entity_schema(schema: EntitySchema) -> Result<(), String>;

#[tauri::command]
pub async fn get_entity_schemas() -> Result<Vec<EntitySchema>, String>;

#[tauri::command]
pub async fn delete_entity_schema(id: String) -> Result<(), String>;

// Entities (nodes + edges)
#[tauri::command]
pub async fn create_entity(entity: Entity) -> Result<Entity, String>;

#[tauri::command]
pub async fn update_entity(entity: Entity) -> Result<(), String>;

#[tauri::command]
pub async fn delete_entity(id: String) -> Result<(), String>;

#[tauri::command]
pub async fn get_entities(filter: EntityFilter) -> Result<Vec<Entity>, String>;
```

### UI Integration

- Entity catalog manager UI (load/import JSON schema)
- Entity list with filtering by schema type and top-level visibility toggles
- Create entity from schema → opens schema-driven editor window
- Edge creation flow (select from/to, relation)
- Incomplete entities are allowed, but visibly marked with a warning indicator

### CLI

- CLI commands to ingest/dump/update schemas and entities
- Support JSON input/output for automation and agents

---

## Implementation Phases

### Phase 1: Design System Foundation

**Files to modify:**

- `src/theme-variables.css` - Replace with WY color system
- `src/App.css` - Global terminal styles
- `src/index.html` - Add Google Fonts

**Success Criteria:**

- [ ] All colors match wireframe palette
- [ ] VT323 font loads and displays correctly
- [ ] Scanline effect visible (toggleable in settings)
- [ ] Text glow effect working
- [ ] All text renders uppercase

### Phase 2: Window Chrome Component

**Files to create/modify:**

- `src/components/ui/window-frame.tsx` - New component
- `src/components/ui/status-bar.tsx` - Footer with shortcuts

**Success Criteria:**

- [ ] Header matches wireframe exactly: title :: subtitle format
- [ ] Status indicators display in top-right
- [ ] +, CFG, X buttons functional
- [ ] Window is draggable from header area
- [ ] Footer shows context-sensitive shortcuts

### Phase 3: Log Index Redesign

**Files to modify:**

- `src/components/StickyNotesApp.tsx` → rename to `LogIndex.tsx`
- `src/components/NoteCard.tsx` → rename to `LogEntry.tsx`
- Update hooks and types

**Success Criteria:**

- [ ] List displays LOG XXXX format with auto-incrementing numbers
- [ ] Each entry shows: number, title, date, priority
- [ ] Priority displayed as LOW/MED/HIGH/CRIT with color coding
- [ ] Sort controls visible (SORT:DATE↓)
- [ ] Selected entry has bright green border
- [ ] Search field styled as "QUERY:" with terminal input

### Phase 4: Editor Redesign

**Files to modify:**

- `src/components/NoteEditor.tsx` → `LogEditor.tsx`
- `src/components/NoteEditorWindow.tsx` → `LogEditorWindow.tsx`

**Success Criteria:**

- [ ] Line numbers display (01, 02, 03...)
- [ ] Amber block cursor
- [ ] Green text on black background
- [ ] Tags displayed as [TAG] format
- [ ] Bottom toolbar with formatting buttons
- [ ] PURGE button in red with confirmation
- [ ] Emacs keybindings still work

### Phase 5: Entity Catalog & Graph (Backend)

**Files to create:**

- `src-tauri/src/commands/entities.rs`
- `src-tauri/src/commands/schemas.rs`
- `src-tauri/src/types.rs` - Add `EntitySchema` + `Entity` types

**Success Criteria:**

- [ ] Schema CRUD operations work (JSON Schema Draft 2020-12)
- [ ] Entity CRUD operations work for nodes and edges (from/to required)
- [ ] Entities stored in separate persistent JSON files (schema + entity data)
- [ ] Human-readable IDs auto-slugified from labels
- [ ] TypeScript bindings generated

### Phase 6: Entity Catalog & Graph (Frontend)

**Files to create/modify:**

- `src/components/EntitySchemaManager.tsx`
- `src/components/EntityList.tsx`
- `src/components/EntityEditorWindow.tsx`
- `src/hooks/useEntities.ts`
- `src/hooks/useEntitySchemas.ts`
- Update `LogIndex.tsx` with schema filtering and top-level visibility controls

**Success Criteria:**

- [ ] Schema import/edit/delete UI works
- [ ] Entity list can filter by schema
- [ ] Top-level visibility filter for schema types
- [ ] Creating entity opens schema-driven editor window
- [ ] Edge entities can be created and edited
- [ ] Notes are a base entity type and can be linked to other entities
- [ ] Incomplete entities show warning styling

### Phase 7: Dialogs, Modals, CLI

**Files to create:**

- `src/components/ui/confirm-dialog.tsx`
- `src/components/ui/terminal-modal.tsx`
- `src-tauri/src/cli/` (or `src-tauri/src/commands/cli.rs`) for entity CLI

**Success Criteria:**

- [ ] Confirm dialog matches wireframe (red border for danger)
- [ ] Keyboard shortcuts work (Y/N)
- [ ] Modal has terminal box styling
- [ ] Backdrop with scanline effect
- [ ] CLI can dump/ingest/update schemas and entities
- [ ] CLI is bundled with desktop release
- [ ] Destructive operations create backups alongside data files
- [ ] Restore UI flow exists in Settings for backups

### Phase 8: Settings Panel

**Files to modify:**

- `src/components/preferences/` - Restyle all panes

**Success Criteria:**

- [ ] Settings layout matches wireframe
- [ ] Display settings: PHOSPHOR (brightness), SCANLINES, GLOW
- [ ] Section headers styled correctly
- [ ] Values right-aligned
- [ ] APPLY [F10], REVERT [F9], EXIT [ESC] shortcuts

### Phase 9: Polish & Effects

**Optional enhancements:**

- [ ] CRT screen curvature effect (subtle)
- [ ] Phosphor persistence/ghosting on scroll
- [ ] Boot sequence animation on app start
- [ ] Typing sound effects (optional setting)
- [ ] Screen flicker on certain actions

---

## File Structure After Redesign

```
src/
├── components/
│   ├── ui/
│   │   ├── window-frame.tsx      # Header chrome
│   │   ├── status-bar.tsx        # Footer with shortcuts
│   │   ├── terminal-box.tsx      # Styled container
│   │   ├── terminal-button.tsx   # Button with [KEY] hint
│   │   ├── terminal-input.tsx    # Input field
│   │   ├── confirm-dialog.tsx    # Confirmation modal
│   │   └── terminal-modal.tsx    # Base modal
│   ├── log/
│   │   ├── LogIndex.tsx          # Main list view
│   │   ├── LogEntry.tsx          # Single log item
│   │   ├── LogEditor.tsx         # CodeMirror wrapper
│   │   └── LogEditorWindow.tsx   # Editor window
│   ├── project/
│   │   ├── ProjectSelector.tsx   # Project dropdown
│   │   └── ProjectManager.tsx    # CRUD for projects
│   ├── settings/
│   │   ├── SettingsPanel.tsx
│   │   └── panes/
│   │       ├── DisplayPane.tsx   # Visual settings
│   │       └── SyncPane.tsx      # Data settings
│   └── App.tsx
├── hooks/
│   ├── useNotes.ts → useLogs.ts
│   └── useProjects.ts            # New
├── lib/
│   └── notes-types.ts → log-types.ts
├── styles/
│   ├── terminal.css              # Core terminal styles
│   ├── effects.css               # Scanlines, glow, etc.
│   └── theme.css                 # Color variables
└── store/
    └── ui-store.ts               # Add project selection state
```

---

## Code Examples

### Terminal Box Component

```tsx
// src/components/ui/terminal-box.tsx
import { cn } from '@/lib/utils'

interface TerminalBoxProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'active' | 'danger'
  glow?: boolean
}

export function TerminalBox({
  className,
  variant = 'default',
  glow = false,
  children,
  ...props
}: TerminalBoxProps) {
  return (
    <div
      className={cn(
        'border border-wy-border bg-wy-black',
        'shadow-[inset_0_0_0_1px_var(--wy-border)]',
        variant === 'active' &&
          'border-wy-green shadow-[inset_0_0_0_1px_var(--wy-green),0_0_10px_rgba(51,255,51,0.3)]',
        variant === 'danger' &&
          'border-wy-red shadow-[inset_0_0_0_1px_var(--wy-red)]',
        glow && 'shadow-[0_0_20px_rgba(51,255,51,0.2)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}
```

### Terminal Button Component

```tsx
// src/components/ui/terminal-button.tsx
import { cn } from '@/lib/utils'

interface TerminalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'danger'
  shortcut?: string // e.g., "F1", "Y", "N"
}

export function TerminalButton({
  className,
  variant = 'default',
  shortcut,
  children,
  ...props
}: TerminalButtonProps) {
  return (
    <button
      className={cn(
        'px-4 py-2 font-terminal uppercase tracking-wider',
        'border transition-all duration-150',
        variant === 'default' && [
          'border-wy-green text-wy-green',
          'hover:bg-wy-green hover:text-wy-black',
          'focus:outline-none focus:ring-1 focus:ring-wy-green',
        ],
        variant === 'danger' && [
          'border-wy-red text-wy-red',
          'hover:bg-wy-red hover:text-wy-black',
          'focus:outline-none focus:ring-1 focus:ring-wy-red',
        ],
        className
      )}
      {...props}
    >
      {children}
      {shortcut && <span className="ml-2 opacity-70">[{shortcut}]</span>}
    </button>
  )
}
```

### Window Frame Component

```tsx
// src/components/ui/window-frame.tsx
import { TerminalBox } from './terminal-box'
import { X, Plus, Settings } from 'lucide-react'

interface WindowFrameProps {
  title?: string
  subtitle: string
  breadcrumb?: string
  children: React.ReactNode
  onNew?: () => void
  onConfig?: () => void
  onClose?: () => void
}

export function WindowFrame({
  title = 'WY-NOTES',
  subtitle,
  breadcrumb,
  children,
  onNew,
  onConfig,
  onClose,
}: WindowFrameProps) {
  return (
    <div className="h-screen flex flex-col bg-wy-black text-wy-green scanlines">
      {/* Header */}
      <TerminalBox className="m-2 mb-0" data-tauri-drag-region>
        <div className="px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-terminal glow">
              {title} <span className="text-wy-green-dim">::</span> {subtitle}
            </h1>
            {breadcrumb && (
              <p className="text-sm text-wy-text-secondary mt-1">
                {breadcrumb}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onNew && (
              <button
                onClick={onNew}
                className="w-10 h-10 border border-wy-border hover:border-wy-green flex items-center justify-center"
              >
                <Plus className="w-5 h-5" />
              </button>
            )}
            {onConfig && (
              <button
                onClick={onConfig}
                className="w-10 h-10 border border-wy-border hover:border-wy-green flex items-center justify-center text-sm"
              >
                CFG
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="w-10 h-10 hover:text-wy-red flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </TerminalBox>

      {/* Content */}
      <div className="flex-1 overflow-hidden m-2 mt-2">{children}</div>
    </div>
  )
}
```

### CSS Variables (theme.css)

```css
/* src/styles/theme.css */
:root {
  /* WY Terminal Colors */
  --wy-black: #0a0f0a;
  --wy-green: #33ff33;
  --wy-green-dim: #1a661a;
  --wy-green-glow: #39ff14;
  --wy-amber: #ff9900;
  --wy-red: #ff3333;
  --wy-red-dim: #661a1a;

  /* Semantic */
  --wy-text-primary: var(--wy-green);
  --wy-text-secondary: #66aa66;
  --wy-border: var(--wy-green-dim);
  --wy-border-active: var(--wy-green);
  --wy-cursor: var(--wy-amber);

  /* Typography */
  --font-terminal: 'VT323', 'IBM Plex Mono', monospace;

  /* Spacing */
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
}

/* Force dark theme globally */
html,
body {
  background-color: var(--wy-black);
  color: var(--wy-text-primary);
}
```

### Scanlines Effect (effects.css)

```css
/* src/styles/effects.css */

/* Scanline overlay */
.scanlines::before {
  content: '';
  position: fixed;
  inset: 0;
  background: repeating-linear-gradient(
    0deg,
    rgba(0, 0, 0, 0.15) 0px,
    rgba(0, 0, 0, 0.15) 1px,
    transparent 1px,
    transparent 2px
  );
  pointer-events: none;
  z-index: 9999;
}

/* Text glow */
.glow {
  text-shadow:
    0 0 5px var(--wy-green),
    0 0 10px var(--wy-green),
    0 0 15px var(--wy-green-glow);
}

/* Amber cursor glow */
.cursor-glow {
  box-shadow:
    0 0 5px var(--wy-amber),
    0 0 10px var(--wy-amber);
}

/* Screen flicker animation (subtle) */
@keyframes flicker {
  0%,
  100% {
    opacity: 1;
  }
  92% {
    opacity: 1;
  }
  93% {
    opacity: 0.8;
  }
  94% {
    opacity: 1;
  }
}

.screen-flicker {
  animation: flicker 8s infinite;
}

/* CRT curvature (optional, very subtle) */
.crt-curve {
  border-radius: 20px / 10px;
  box-shadow:
    inset 0 0 100px rgba(0, 0, 0, 0.5),
    inset 0 0 10px rgba(0, 0, 0, 0.3);
}
```

---

## Success Criteria Summary

### Visual Fidelity

- [ ] App matches wireframe aesthetic at first glance
- [ ] Colors are exactly as specified (green/amber/red on black)
- [ ] Typography is all uppercase, terminal-style
- [ ] Borders use double-line box style
- [ ] Scanline effect is visible and toggleable

### Functionality

- [ ] All existing note functionality preserved
- [ ] Projects can be created, edited, deleted
- [ ] Notes can be assigned to projects
- [ ] Filtering by project works
- [ ] Keyboard shortcuts work (F1-F4, Y/N, ESC)
- [ ] Emacs keybindings still work in editor

### Performance

- [ ] App loads quickly (< 2s)
- [ ] Scanline effect doesn't cause lag
- [ ] Smooth scrolling in log index
- [ ] No visual glitches

### Code Quality

- [ ] Components are reusable
- [ ] Tailwind classes follow project conventions
- [ ] TypeScript types are complete
- [ ] No console errors

---

## Resources

### Fonts

- [VT323 - Google Fonts](https://fonts.google.com/specimen/VT323)
- [IBM Plex Mono - Google Fonts](https://fonts.google.com/specimen/IBM+Plex+Mono)

### Inspiration

- [Cool Retro Term](https://github.com/Swordfish90/cool-retro-term)
- [Old Timey Terminal Styling - CSS-Tricks](https://css-tricks.com/old-timey-terminal-styling/)
- [Retro CRT Terminal in CSS](https://dev.to/ekeijl/retro-crt-terminal-screen-in-css-js-4afh)

### Color References

- P1 Phosphor Green: `#33ff33`
- P3 Phosphor Amber: `#ffb000`
- CRT Black: `#0a0f0a`

---

## Notes

- Remove all system theme detection - force dark mode only
- Remove existing shadcn/ui component styling in favor of terminal aesthetic
- Keep shadcn/ui component logic but restyle completely
- Preserve Emacs keybindings - they fit the terminal aesthetic perfectly
- Consider adding boot sequence animation for immersion
