import './App.css'
import { LogIndex } from './components/log/LogIndex'
import { NoteEditorWindow } from './components/NoteEditorWindow'
import { EntityEditorWindow } from './components/entity/EntityEditorWindow'
import { ThemeProvider } from './components/ThemeProvider'
import { ErrorBoundary } from './components/ErrorBoundary'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'

function App() {
  let label = 'main'
  try {
    label = getCurrentWebviewWindow().label
  } catch {
    label = 'main'
  }
  const isNoteWindow = label.startsWith('note-')
  const isEntityWindow = label.startsWith('entity-')
  const windowType = isNoteWindow ? 'note' : isEntityWindow ? 'entity' : 'main'
  const noteId = isNoteWindow ? label.replace('note-', '') : null
  const entityId = isEntityWindow ? label.replace('entity-', '') : null

  return (
    <ErrorBoundary>
      <ThemeProvider>
        {windowType === 'main' ? (
          <LogIndex />
        ) : windowType === 'note' ? (
          <NoteEditorWindow noteId={noteId} />
        ) : (
          <EntityEditorWindow entityId={entityId} />
        )}
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
