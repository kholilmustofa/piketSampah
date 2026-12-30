import { useEffect } from 'react';

interface InstallSheetProps {
  open: boolean;
  isIos: boolean;
  onClose: () => void;
}

export function InstallSheet({ open, isIos, onClose }: InstallSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="install-title" className="sheet-title">
            Install ke HP
          </h2>
          <button type="button" className="text-btn" onClick={onClose}>
            Tutup
          </button>
        </div>

        <div className="install-body">
          {isIos ? (
            <ol className="install-steps">
              <li>
                Ketuk tombol <strong>Share</strong> di bagian bawah Safari.
              </li>
              <li>
                Pilih <strong>Add to Home Screen</strong> (Tambahkan ke Layar
                Utama).
              </li>
            </ol>
          ) : (
            <ol className="install-steps">
              <li>
                Ketuk menu titik tiga (<strong>⋮</strong>) di pojok kanan atas
                browser.
              </li>
              <li>
                Pilih <strong>Install app</strong> atau{' '}
                <strong>Tambahkan ke layar utama</strong>.
              </li>
            </ol>
          )}

          <button type="button" className="primary-btn" onClick={onClose}>
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
