import { useEffect, useRef, useState } from 'react';
import { compressImage, type CompressedPhoto } from '../lib/image';
import type { Member } from '../types';

interface CompleteSheetProps {
  open: boolean;
  members: Member[];
  currentMember: Member | null;
  actorMember: Member | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (performer: Member, photo: CompressedPhoto) => Promise<void>;
}

export function CompleteSheet({
  open,
  members,
  currentMember,
  actorMember,
  submitting,
  onClose,
  onConfirm,
}: CompleteSheetProps) {
  const [performerId, setPerformerId] = useState<string>('');
  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && currentMember) {
      setPerformerId(currentMember.id);
      setPhoto(null);
      setError(null);
      setProcessing(false);
    }
  }, [open, currentMember]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open || !currentMember) return null;

  const performer =
    members.find((m) => m.id === performerId) ?? currentMember;
  const isDifferentFromTurn = performer.id !== currentMember.id;
  const isProxy = Boolean(actorMember && actorMember.id !== performer.id);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessing(true);
    setError(null);
    try {
      const compressed = await compressImage(file);
      setPhoto(compressed);
    } catch {
      setError('Foto tidak bisa diproses. Coba ambil ulang.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirm = async () => {
    if (!photo || submitting) return;
    await onConfirm(performer, photo);
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-title"
      onClick={(e) => {
        if (!submitting && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <div>
            <h2 id="complete-title" className="sheet-title">
              Bukti buang sampah
            </h2>
            {isProxy && actorMember && (
              <p className="sheet-subtitle">
                Dicatat oleh {actorMember.name}
              </p>
            )}
          </div>
          <button
            type="button"
            className="text-btn"
            onClick={onClose}
            disabled={submitting}
          >
            Batal
          </button>
        </div>

        <div className="proof-body">
          <div className="field">
            <label htmlFor="performer-select" className="field-label">
              Yang membuang
            </label>
            <select
              id="performer-select"
              className="select-input"
              value={performer.id}
              onChange={(e) => setPerformerId(e.target.value)}
              disabled={submitting}
            >
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
            {isDifferentFromTurn && (
              <p className="field-hint">
                {currentMember.name} tetap di giliran pertama.
              </p>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={handleFileChange}
            disabled={processing || submitting}
          />

          {photo ? (
            <div className="proof-preview-wrap">
              <img
                src={photo.dataUrl}
                alt="Pratinjau bukti buang sampah"
                className="proof-preview"
              />
              <button
                type="button"
                className="quiet-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={processing || submitting}
              >
                Ganti foto
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="proof-picker"
              onClick={() => fileInputRef.current?.click()}
              disabled={processing || submitting}
            >
              <span className="proof-picker-title">
                {processing ? 'Memproses foto...' : 'Ambil atau pilih foto'}
              </span>
              <span className="proof-picker-hint">
                Wajib untuk menyelesaikan giliran
              </span>
            </button>
          )}

          {error && (
            <p className="inline-error proof-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className="primary-btn"
            onClick={handleConfirm}
            disabled={!photo || processing || submitting}
          >
            {submitting ? 'Menyimpan...' : 'Konfirmasi selesai'}
          </button>
        </div>
      </div>
    </div>
  );
}
