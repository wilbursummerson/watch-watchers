import { useEffect, useRef } from 'react'

type OnFiles = (files: File[]) => void

/** Lets exports be dropped anywhere on the page. */
export function useFileDrop(onFiles: OnFiles) {
  useEffect(() => {
    const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
    const onDragOver = (event: DragEvent) => {
      if (carriesFiles(event)) event.preventDefault()
    }
    const onDrop = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      onFiles([...(event.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [onFiles])
}

export function AddExportButton({
  loading,
  onFiles,
  className = 'button',
}: {
  loading: boolean
  onFiles: OnFiles
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={className} disabled={loading} onClick={() => input.current?.click()}>
        {loading ? 'Reading…' : 'Add export'}
      </button>
      <input
        ref={input}
        type="file"
        accept=".zip,.txt"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          // Cleared so the same file can be chosen again.
          event.target.value = ''
          if (files.length > 0) onFiles(files)
        }}
      />
    </>
  )
}

export function LoadErrors({ errors, onDismiss }: { errors: string[]; onDismiss?: () => void }) {
  if (errors.length === 0) return null
  return (
    <div className="error" role="alert">
      {errors.map((error) => (
        <p key={error}>{error}</p>
      ))}
      {onDismiss && (
        <button type="button" className="button" onClick={onDismiss}>
          Dismiss
        </button>
      )}
    </div>
  )
}

export function LoadScreen({ loading, errors, onFiles }: { loading: boolean; errors: string[]; onFiles: OnFiles }) {
  return (
    <main className="load-screen">
      <h1>Watch Watchers</h1>
      {loading ? (
        <p role="status">Reading your WhatsApp exports…</p>
      ) : (
        <p>
          In WhatsApp, open a group, choose Export chat, then drop the .zip here. Exports saved in the project’s{' '}
          <code>chats</code> folder load on their own. Nothing leaves this computer.
        </p>
      )}
      <AddExportButton loading={loading} onFiles={onFiles} className="button button-primary button-large" />
      <LoadErrors errors={errors} />
    </main>
  )
}
