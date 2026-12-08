"use client";

import { useState, type FormEvent } from "react";

interface SourceDialogProps {
  currentPath: string;
  onSubmit: (path: string) => Promise<string | null>;
  onClose: () => void;
}

export function SourceDialog({ currentPath, onSubmit, onClose }: SourceDialogProps) {
  const [path, setPath] = useState(currentPath);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const message = await onSubmit(path);
    setBusy(false);
    if (message) setError(message);
  }

  return (
    <div className="overlay" role="presentation" onClick={onClose}>
      <form
        className="dialog card"
        role="dialog"
        aria-modal="true"
        aria-label="Źródło danych"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2 className="section-title">ŹRÓDŁO DANYCH</h2>
        <p className="meta">Ścieżka do pliku CSV lub folderu z plikami miesięcznymi (na komputerze z serwerem).</p>
        <input
          className="text-input"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          autoFocus
          spellCheck={false}
          aria-label="Ścieżka do pliku lub folderu"
        />
        {error && <div className="error-text">{error}</div>}
        <div className="nav-row">
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !path.trim()}>
            Wczytaj
          </button>
        </div>
      </form>
    </div>
  );
}
