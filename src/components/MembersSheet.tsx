import { useEffect, useState } from 'react';
import type { Member } from '../types';

interface MembersSheetProps {
  open: boolean;
  members: Member[];
  onClose: () => void;
  onSave: (nextMembers: Member[]) => Promise<void>;
}

export function MembersSheet({
  open,
  members,
  onClose,
  onSave,
}: MembersSheetProps) {
  const [draft, setDraft] = useState<Member[]>(members);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(members.map((m) => ({ ...m })));
    }
  }, [open, members]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const updateName = (id: string, name: string) => {
    setDraft((prev) => prev.map((m) => (m.id === id ? { ...m, name } : m)));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.length) return;
    setDraft((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeItem = (id: string) => {
    if (draft.length <= 2) return;
    setDraft((prev) => prev.filter((m) => m.id !== id));
  };

  const addItem = () => {
    const id = `member-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setDraft((prev) => [...prev, { id, name: `Anggota ${prev.length + 1}` }]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft
      .map((m) => ({ ...m, name: m.name.trim() }))
      .filter((m) => m.name.length > 0);

    if (cleaned.length === 0) return;

    setSaving(true);
    try {
      await onSave(cleaned);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="sheet-title" className="sheet-title">
            Daftar anggota
          </h2>
          <button
            type="button"
            className="text-btn"
            onClick={onClose}
            disabled={saving}
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="sheet-form">
          <div className="sheet-list">
            {draft.map((member, index) => (
              <div key={member.id} className="member-edit-row">
                <span className="row-index">{index + 1}</span>
                <input
                  type="text"
                  className="member-input"
                  value={member.name}
                  onChange={(e) => updateName(member.id, e.target.value)}
                  placeholder={`Nama anggota ${index + 1}`}
                  maxLength={32}
                  required
                />
                <div className="row-controls">
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => moveItem(index, -1)}
                    disabled={index === 0}
                    aria-label={`Naikkan ${member.name}`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => moveItem(index, 1)}
                    disabled={index === draft.length - 1}
                    aria-label={`Turunkan ${member.name}`}
                  >
                    ↓
                  </button>
                  {draft.length > 2 && (
                    <button
                      type="button"
                      className="mini-btn mini-btn-danger"
                      onClick={() => removeItem(member.id)}
                      aria-label={`Hapus ${member.name}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="sheet-footer">
            <button type="button" className="text-btn" onClick={addItem}>
              + Tambah anggota
            </button>
            <button type="submit" className="primary-btn sheet-save" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
