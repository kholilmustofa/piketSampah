import { useCallback, useEffect, useRef, useState } from 'react';
import { CompleteSheet } from './components/CompleteSheet';
import { IdentitySheet } from './components/IdentitySheet';
import { InstallSheet } from './components/InstallSheet';
import { MembersSheet } from './components/MembersSheet';
import { buildWhatsAppReminderUrl, formatLogTime } from './lib/format';
import type { CompressedPhoto } from './lib/image';
import {
  getCurrentPushSubscription,
  isIosDevice,
  isPushConfigured,
  isStandaloneMode,
  subscribeDevicePush,
  syncPushSubscriptionMember,
  triggerPushNotification,
  unsubscribeDevicePush,
  type BeforeInstallPromptEvent,
} from './lib/pwa';
import {
  appendLog,
  deleteLog,
  loadQueueData,
  loadSavedIdentityId,
  saveIdentityId,
  saveMembers,
  subscribeQueueChanges,
  uploadProofPhoto,
} from './lib/storage';
import { isSupabaseConfigured } from './lib/supabase';
import type { Member, QueueLog, UndoSnapshot } from './types';

type Tab = 'queue' | 'history';

export function App() {
  const [tab, setTab] = useState<Tab>('queue');
  const [members, setMembers] = useState<Member[]>([]);
  const [logs, setLogs] = useState<QueueLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [identityId, setIdentityId] = useState<string | null>(() =>
    loadSavedIdentityId(),
  );
  const [identityOpen, setIdentityOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [previewLog, setPreviewLog] = useState<QueueLog | null>(null);
  const [undo, setUndo] = useState<UndoSnapshot | null>(null);

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const undoTimerRef = useRef<number | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const data = await loadQueueData();
      setMembers(data.members);
      setLogs(data.logs);
      setError(null);
    } catch {
      setError('Gagal memuat data antrian.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
    const unsubscribe = subscribeQueueChanges(() => {
      void fetchAll();
    });
    return () => {
      unsubscribe();
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, [fetchAll]);

  // Listen for PWA install prompt & installed state
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setInstallOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Check existing Web Push subscription status
  useEffect(() => {
    void getCurrentPushSubscription().then((sub) => {
      setPushEnabled(Boolean(sub));
    });
  }, []);

  const activeIdentity = members.find((m) => m.id === identityId) ?? null;

  // Prompt identity once data loads if not yet selected or member was removed
  useEffect(() => {
    if (!loading && members.length > 0 && !activeIdentity) {
      setIdentityOpen(true);
    }
  }, [loading, members.length, activeIdentity]);

  useEffect(() => {
    if (!previewLog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewLog(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewLog]);

  const showUndoToast = (snapshot: UndoSnapshot) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndo(snapshot);
    undoTimerRef.current = window.setTimeout(() => {
      setUndo(null);
    }, 6500);
  };

  const handleSelectIdentity = (memberId: string) => {
    setIdentityId(memberId);
    saveIdentityId(memberId);
    setIdentityOpen(false);
    void syncPushSubscriptionMember(memberId);
  };

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setInstallPrompt(null);
      return;
    }
    setInstallOpen(true);
  };

  const handleTogglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setError(null);

    try {
      if (pushEnabled) {
        await unsubscribeDevicePush();
        setPushEnabled(false);
      } else {
        const result = await subscribeDevicePush(activeIdentity?.id ?? null);
        if (result.ok) {
          setPushEnabled(true);
        } else if (result.reason) {
          setError(result.reason);
        }
      }
    } catch {
      setError('Gagal mengatur notifikasi.');
    } finally {
      setPushBusy(false);
    }
  };

  const current = members[0];
  const upcoming = members.slice(1);

  const handleOpenComplete = () => {
    if (!current || busy) return;
    if (!activeIdentity) {
      setIdentityOpen(true);
      return;
    }
    setCompleteOpen(true);
  };

  const handleConfirmComplete = async (
    performer: Member,
    photo: CompressedPhoto,
  ) => {
    if (!current || busy) return;
    setBusy(true);
    setError(null);

    const previousMembers = [...members];
    const nextQueue = [
      ...members.filter((m) => m.id !== performer.id),
      performer,
    ];

    try {
      const photoUrl = await uploadProofPhoto(photo);
      const [createdLog] = await Promise.all([
        appendLog({
          memberName: performer.name,
          actorName: activeIdentity?.name ?? null,
          action: 'done',
          photoUrl,
        }),
        saveMembers(nextQueue),
      ]);

      setMembers(nextQueue);
      setLogs((prev) => [createdLog, ...prev].slice(0, 50));
      setCompleteOpen(false);

      const nextMember = nextQueue[0];
      const nextName = nextMember?.name ?? '';
      const isDifferent = performer.id !== current.id;

      void triggerPushNotification({
        performerName: performer.name,
        nextMemberId: nextMember?.id ?? '',
        nextMemberName: nextName,
      });

      showUndoToast({
        previousMembers,
        logId: createdLog.id,
        message: isDifferent
          ? `${performer.name} selesai · ${nextName} tetap pertama`
          : nextName
            ? `Selesai · Giliran ${nextName}`
            : 'Selesai',
      });
    } catch {
      setError('Gagal menyimpan bukti foto. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!undo || busy) return;
    setBusy(true);
    setError(null);

    const snapshot = undo;
    setUndo(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);

    setMembers(snapshot.previousMembers);
    setLogs((prev) => prev.filter((item) => item.id !== snapshot.logId));

    try {
      await Promise.all([
        saveMembers(snapshot.previousMembers),
        deleteLog(snapshot.logId),
      ]);
    } catch {
      setError('Gagal membatalkan aksi terakhir.');
      await fetchAll();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMembers = async (nextMembers: Member[]) => {
    setMembers(nextMembers);
    await saveMembers(nextMembers);
  };

  const formatSubline = (entry: QueueLog): string | null => {
    if (entry.actor_name && entry.actor_name !== entry.member_name) {
      return `dicatat oleh ${entry.actor_name}`;
    }
    return null;
  };

  const showInstallBtn = !installed;
  const showNotifyBtn = isPushConfigured && !pushEnabled;

  return (
    <div className="page">
      <div className="shell">
        <header className="topbar">
          <h1 className="wordmark">Piket Sampah</h1>
          <div className="topbar-actions">
            {activeIdentity && (
              <>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => setIdentityOpen(true)}
                  title="Ganti nama saya"
                >
                  {activeIdentity.name}
                </button>
                <span className="dot" aria-hidden="true">
                  ·
                </span>
              </>
            )}
            <button
              type="button"
              className="text-btn"
              onClick={() => setMembersOpen(true)}
            >
              Anggota
            </button>
          </div>
        </header>

        <nav className="segmented" aria-label="Tampilan">
          <button
            type="button"
            className={`segment ${tab === 'queue' ? 'is-active' : ''}`}
            onClick={() => setTab('queue')}
          >
            Antrian
          </button>
          <button
            type="button"
            className={`segment ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => setTab('history')}
          >
            Riwayat
          </button>
        </nav>

        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}

        <main className="content">
          {loading ? (
            <section className="hero-card skeleton" aria-busy="true">
              <div className="skeleton-line short" />
              <div className="skeleton-line tall" />
              <div className="skeleton-btn" />
            </section>
          ) : tab === 'queue' ? (
            <>
              {current && (
                <section className="hero-card" aria-label="Giliran sekarang">
                  <p className="hero-label">Giliran sekarang</p>
                  <h2 className="hero-name" key={current.id}>
                    {current.name}
                  </h2>

                  <button
                    type="button"
                    className="primary-btn"
                    onClick={handleOpenComplete}
                    disabled={busy}
                  >
                    Sudah buang
                  </button>

                  <div className="secondary-actions">
                    <a
                      className="quiet-btn"
                      href={buildWhatsAppReminderUrl(current.name)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Ingatkan
                    </a>
                  </div>
                </section>
              )}

              {(showNotifyBtn || showInstallBtn) && (
                <div className="utility-row">
                  {showNotifyBtn && (
                    <button
                      type="button"
                      className="utility-btn"
                      onClick={handleTogglePush}
                      disabled={pushBusy}
                    >
                      {pushBusy ? 'Mengaktifkan...' : 'Aktifkan notifikasi'}
                    </button>
                  )}
                  {showInstallBtn && (
                    <button
                      type="button"
                      className="utility-btn"
                      onClick={handleInstallClick}
                    >
                      Install ke HP
                    </button>
                  )}
                </div>
              )}

              {upcoming.length > 0 && (
                <section className="list-section" aria-label="Antrian berikutnya">
                  <h3 className="section-label">Berikutnya</h3>
                  <ol className="surface-list">
                    {upcoming.map((member, index) => (
                      <li key={member.id} className="queue-row">
                        <span className="row-index">{index + 2}</span>
                        <span className="row-name">{member.name}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          ) : (
            <section className="list-section" aria-label="Riwayat piket">
              {logs.length === 0 ? (
                <div className="empty-card">
                  <p className="empty-text">Belum ada riwayat.</p>
                </div>
              ) : (
                <ul className="surface-list">
                  {logs.map((entry) => {
                    const subline = formatSubline(entry);
                    return (
                      <li key={entry.id} className="history-row">
                        <div className="history-left">
                          <span className="row-name">{entry.member_name}</span>
                          {subline && (
                            <span className="history-sub">{subline}</span>
                          )}
                        </div>
                        <div className="history-right">
                          <span className="history-meta">
                            {formatLogTime(entry.created_at)}
                          </span>
                          {entry.photo_url && (
                            <button
                              type="button"
                              className="thumb-btn"
                              onClick={() => setPreviewLog(entry)}
                              aria-label={`Lihat bukti foto ${entry.member_name}`}
                            >
                              <img
                                src={entry.photo_url}
                                alt=""
                                className="thumb-img"
                                loading="lazy"
                              />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </main>

        {(pushEnabled || !isSupabaseConfigured) && (
          <footer className="quiet-footer">
            {pushEnabled && (
              <button
                type="button"
                className="footer-btn"
                onClick={handleTogglePush}
                disabled={pushBusy}
              >
                {pushBusy ? 'Memproses...' : 'Notifikasi aktif · Matikan'}
              </button>
            )}
            {!isSupabaseConfigured && (
              <span>
                Mode lokal · Hubungkan Supabase agar tersinkron di semua HP
              </span>
            )}
          </footer>
        )}
      </div>

      {undo && (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-text">{undo.message}</span>
          <button
            type="button"
            className="toast-action"
            onClick={handleUndo}
            disabled={busy}
          >
            Urungkan
          </button>
        </div>
      )}

      {previewLog?.photo_url && (
        <div
          className="lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Bukti foto"
          onClick={() => setPreviewLog(null)}
        >
          <div className="lightbox" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewLog.photo_url}
              alt={`Bukti buang sampah ${previewLog.member_name}`}
              className="lightbox-img"
            />
            <div className="lightbox-caption">
              <div>
                <p className="lightbox-name">{previewLog.member_name}</p>
                <p className="lightbox-meta">
                  {formatLogTime(previewLog.created_at)}
                  {previewLog.actor_name &&
                  previewLog.actor_name !== previewLog.member_name
                    ? ` · dicatat oleh ${previewLog.actor_name}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                className="lightbox-close"
                onClick={() => setPreviewLog(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <IdentitySheet
        open={identityOpen}
        members={members}
        selectedId={identityId}
        canClose={Boolean(activeIdentity)}
        onSelect={handleSelectIdentity}
        onClose={() => setIdentityOpen(false)}
      />

      <CompleteSheet
        open={completeOpen}
        members={members}
        currentMember={current ?? null}
        actorMember={activeIdentity}
        submitting={busy}
        onClose={() => setCompleteOpen(false)}
        onConfirm={handleConfirmComplete}
      />

      <MembersSheet
        open={membersOpen}
        members={members}
        onClose={() => setMembersOpen(false)}
        onSave={handleSaveMembers}
      />

      <InstallSheet
        open={installOpen}
        isIos={isIosDevice()}
        onClose={() => setInstallOpen(false)}
      />
    </div>
  );
}

export default App;
