# CLI Guide (WY Notes)

This document explains how to use the bundled CLI for catalogs, schemas, and entities. It also includes "AI skills" prompt patterns so agents can operate the CLI safely.

## Overview

The CLI binary is named `wy_notes_cli` and is bundled with desktop releases as an external binary. It operates on the same catalog data as the app.

- **Default data directory**: platform app data directory for the app identifier
- **Override data directory**: `--data-dir <path>` (useful for testing or automation)
- **All output is JSON-friendly** (export commands print JSON when no output path is provided)

## Building the CLI (Dev)

Use:

```
npm run cli:build
```

The binary is copied into `src-tauri/bin/` with the target triple suffix so it can be bundled.

## Common Paths

Where the CLI is installed depends on the OS and packaging. If you need an explicit path, use the app data directory override:

```
wy_notes_cli --data-dir "C:\\path\\to\\data"
```

## Catalog Commands

List and switch catalogs ("Atlas" in the UI):

```
wy_notes_cli catalog list
wy_notes_cli catalog use my-atlas
```

Export/import catalogs:

```
wy_notes_cli catalog export --output my.atlas.json
wy_notes_cli catalog import --input my.atlas.json --activate
```

Replace active catalog (creates a backup first):

```
wy_notes_cli catalog replace --input my.atlas.json
```

Manual backup/restore:

```
wy_notes_cli catalog backup
wy_notes_cli catalog restore --input catalogs/backups/catalog-default-YYYYMMDD-HHMMSS.json
```

## Entity Commands

List entities:

```
wy_notes_cli entity list
```

Add/update/delete:

```
wy_notes_cli entity add --schema-id project --label "Alpha" --data "{\"title\":\"Alpha\"}"
wy_notes_cli entity update --id <id> --label "Alpha v2"
wy_notes_cli entity delete --id <id>
```

Delete triggers an automatic backup.

## Schema Commands

List and upsert:

```
wy_notes_cli schema list
wy_notes_cli schema upsert "Service" --json "{\"title\":\"Service\",\"type\":\"object\"}"
```

Delete (triggers backup):

```
wy_notes_cli schema delete --id service
```

## Backup Policy

Backups are written to:

```
<app_data_dir>/catalogs/backups/
```

Backups are created automatically before destructive operations:

- `catalog replace`
- `entity delete`
- `schema delete`

## AI Skills (Prompt Patterns)

Use these patterns for agent-run automation. They are written as instructions you can paste into an agent session.

### 1) Export active catalog to JSON

```
Run: wy_notes_cli catalog export --output <path>
Then: read the JSON and summarize schemas + entity counts.
```

### 2) Create a catalog from a JSON file

```
Run: wy_notes_cli catalog import --input <path> --activate
Then: wy_notes_cli catalog list to confirm active catalog.
```

### 3) Add a new entity with schema data

```
Run: wy_notes_cli entity add --schema-id <schema> --label "<label>" --data "<json>"
Then: wy_notes_cli entity list and verify the entity exists.
```

### 4) Safe destructive change (with restore plan)

```
Run: wy_notes_cli catalog backup
Run: wy_notes_cli entity delete --id <id>
If needed: wy_notes_cli catalog restore --input <backup-file>
```

### 5) Schema update

```
Run: wy_notes_cli schema upsert "<name>" --json "<schema-json>"
Then: wy_notes_cli schema list to confirm.
```
