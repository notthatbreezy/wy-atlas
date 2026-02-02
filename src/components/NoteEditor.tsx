import { useCallback, useEffect, useMemo, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorView, lineNumbers } from '@codemirror/view'
import { keymap } from '@codemirror/view'
import { defaultKeymap, indentWithTab } from '@codemirror/commands'

interface NoteEditorProps {
  value: string
  onChange: (value: string) => void
  className?: string
}

export function NoteEditor({
  value,
  onChange,
  className = '',
}: NoteEditorProps) {
  const [localValue, setLocalValue] = useState(value)

  useEffect(() => {
    setLocalValue(value)
  }, [value])

  const handleChange = useCallback(
    (val: string) => {
      setLocalValue(val)
      onChange(val)
    },
    [onChange]
  )

  // Using baseTheme for higher specificity to override default CodeMirror styles
  const editorTheme = useMemo(
    () =>
      EditorView.baseTheme({
        '&.cm-editor': {
          backgroundColor: 'var(--wy-black)',
          height: '100%',
          border: '1px solid var(--wy-border)',
          boxShadow: 'inset 0 0 0 1px var(--wy-border)',
        },
        '.cm-scroller': {
          backgroundColor: 'var(--wy-black)',
        },
        '.cm-content': {
          fontFamily: 'var(--font-terminal)',
          fontSize: '14px',
          lineHeight: '1.6',
          padding: '16px',
          color: 'var(--wy-text-primary)',
          caretColor: 'transparent',
        },
        '.cm-line': {
          color: 'var(--wy-text-primary)',
        },
        '.cm-gutters': {
          backgroundColor: 'var(--wy-black)',
          border: 'none',
          color: 'var(--wy-text-secondary)',
        },
        '.cm-gutterElement': {
          padding: '0 6px 0 12px',
        },
        '&.cm-focused': {
          outline: 'none',
          boxShadow:
            'inset 0 0 0 1px var(--wy-green), 0 0 12px rgba(51, 255, 51, 0.2)',
        },
        '.cm-cursor': {
          borderLeft: 'none',
          backgroundColor: 'var(--wy-cursor)',
          width: '0.7em',
        },
        '&.cm-focused .cm-selectionBackground, ::selection': {
          backgroundColor: 'rgba(255, 153, 0, 0.2)',
        },
      }),
    []
  )

  const extensions = [
    markdown(),
    keymap.of([...defaultKeymap, indentWithTab]),
    lineNumbers({
      formatNumber: value => String(value).padStart(2, '0'),
    }),
    editorTheme,
    EditorView.lineWrapping,
  ]

  return (
    <div className={`h-full w-full ${className}`}>
      <CodeMirror
        value={localValue}
        onChange={handleChange}
        extensions={extensions}
        theme="none"
        basicSetup={{
          lineNumbers: false,
          foldGutter: false,
          highlightActiveLine: false,
          highlightActiveLineGutter: false,
        }}
        className="h-full"
      />
    </div>
  )
}
