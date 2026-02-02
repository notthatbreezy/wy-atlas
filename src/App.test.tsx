import { render, screen } from '@/test/test-utils'
import { describe, it, expect, vi } from 'vitest'
import App from './App'

// Tauri bindings are mocked globally in src/test/setup.ts
vi.mock('@/hooks/useNotes', () => ({
  useNotes: () => ({ data: [], isLoading: false }),
  useCreateNote: () => ({ mutateAsync: vi.fn() }),
  useDeleteNote: () => ({ mutate: vi.fn() }),
  useUpdateNoteMetadata: () => ({ mutate: vi.fn() }),
}))

describe('App', () => {
  it('renders main window layout', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { name: /wy-notes/i })
    ).toBeInTheDocument()
  })

  it('renders title bar with traffic light buttons', () => {
    render(<App />)
    expect(screen.getByLabelText('New log')).toBeInTheDocument()
    expect(screen.getByLabelText('Configure')).toBeInTheDocument()
    expect(screen.getByLabelText('Close')).toBeInTheDocument()
  })
})
