import { useEffect } from 'react';
import type { Member } from '../types';

interface IdentitySheetProps {
  open: boolean;
  members: Member[];
  selectedId: string | null;
  canClose: boolean;
  onSelect: (memberId: string) => void;
  onClose: () => void;
}

export function IdentitySheet({
  open,
  members,
  selectedId,
  canClose,
  onSelect,
  onClose,
}: IdentitySheetProps) {
  useEffect(() => {
    if (!open || !canClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, canClose, onClose]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="identity-title"
      onClick={(e) => {
        if (canClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="identity-title" className="sheet-title">
            Kamu siapa?
          </h2>
          {canClose && (
            <button type="button" className="text-btn" onClick={onClose}>
              Tutup
            </button>
          )}
        </div>

        <div className="identity-list">
          {members.map((member) => {
            const isCurrent = member.id === selectedId;
            return (
              <button
                key={member.id}
                type="button"
                className={`identity-option ${isCurrent ? 'is-selected' : ''}`}
                onClick={() => onSelect(member.id)}
              >
                <span>{member.name}</span>
                {isCurrent && <span className="identity-check">Aktif</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
