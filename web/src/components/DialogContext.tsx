import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { bringOverlayToFront } from '../utils/overlayStack';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warn' | 'error';
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

export interface ChoiceOption {
  label: string;
  value: string;
  variant?: 'primary' | 'danger' | 'default';
}

export interface ChoiceOptions {
  title: string;
  message: string;
  options: ChoiceOption[];
}

export interface PromptOptions {
  title: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
}

interface DialogContextValue {
  toast: (message: string, tone?: ToastItem['tone']) => void;
  alert: (title: string, message: string) => Promise<void>;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  choice: (opts: ChoiceOptions) => Promise<string | null>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export const useDialog = (): DialogContextValue => {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used inside DialogProvider');
  }
  return ctx;
};

type ActiveModal =
  | { kind: 'alert'; title: string; message: string; resolve: () => void }
  | { kind: 'confirm'; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: 'choice'; opts: ChoiceOptions; resolve: (v: string | null) => void }
  | { kind: 'prompt'; opts: PromptOptions; resolve: (v: string | null) => void };

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tx } = useI18n();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modal, setModal] = useState<ActiveModal | null>(null);
  const [promptVal, setPromptVal] = useState('');

  const toastDedupRef = useRef<Map<string, number>>(new Map());
  const modalBackdropRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (modal && modalBackdropRef.current) {
      bringOverlayToFront(modalBackdropRef.current);
    }
  }, [modal]);

  const toast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const cleanMsg = String(message || '').trim();
    if (!cleanMsg) return;
    const now = Date.now();
    const key = `${tone}:${cleanMsg}`;
    const last = toastDedupRef.current.get(key) || 0;
    // Deduplicate identical toasts inside a 3.5s window to prevent storming/DOM bloat
    if (now - last < 3500) return;
    toastDedupRef.current.set(key, now);
    if (toastDedupRef.current.size > 60) {
      for (const [k, ts] of toastDedupRef.current) {
        if (now - ts > 10000) toastDedupRef.current.delete(k);
      }
    }
    const id = 't_' + now.toString(36) + Math.random().toString(36).slice(2, 6);
    setToasts((prev) => [...prev.slice(-3), { id, message: cleanMsg, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 3400);
  }, []);

  const alert = useCallback((title: string, message: string) => {
    return new Promise<void>((resolve) => {
      setModal({ kind: 'alert', title, message, resolve });
    });
  }, []);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setModal({ kind: 'confirm', opts, resolve });
    });
  }, []);

  const choice = useCallback((opts: ChoiceOptions) => {
    return new Promise<string | null>((resolve) => {
      setModal({ kind: 'choice', opts, resolve });
    });
  }, []);

  const prompt = useCallback((opts: PromptOptions) => {
    setPromptVal(opts.defaultValue || '');
    return new Promise<string | null>((resolve) => {
      setModal({ kind: 'prompt', opts, resolve });
    });
  }, []);

  const dismissModal = useCallback(() => {
    setModal((prev) => {
      if (!prev) return null;
      if (prev.kind === 'alert') prev.resolve();
      else if (prev.kind === 'confirm') prev.resolve(false);
      else prev.resolve(null);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismissModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, dismissModal]);

  const ctxValue = useMemo<DialogContextValue>(
    () => ({ toast, alert, confirm, choice, prompt }),
    [toast, alert, confirm, choice, prompt],
  );

  return (
    <DialogContext.Provider value={ctxValue}>
      {children}

      {toasts.length > 0 && typeof document !== 'undefined' && createPortal(
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast-item toast-${t.tone}`}>
              {t.tone === 'success' ? (
                <CheckCircle2 size={15} />
              ) : t.tone === 'error' || t.tone === 'warn' ? (
                <AlertCircle size={15} />
              ) : (
                <Info size={15} />
              )}
              <span style={{ flex: 1 }}>{t.message}</span>
              <button
                type="button"
                className="btn btn-icon"
                style={{ width: 22, height: 22, padding: 2, border: 'none', background: 'transparent' }}
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}

      {modal && typeof document !== 'undefined' && createPortal(
        <div ref={modalBackdropRef} className="modal-backdrop dialog-backdrop">
          <div className="modal-card dialog-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>
                {modal.kind === 'alert' ? modal.title : modal.opts.title}
              </h3>
              <button className="btn btn-icon" onClick={dismissModal} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
                <X size={15} />
              </button>
            </div>

            {modal.kind === 'alert' && (
              <>
                <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                  {modal.message}
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      modal.resolve();
                      setModal(null);
                    }}
                  >
                    {tx('确定', 'OK')}
                  </button>
                </div>
              </>
            )}

            {modal.kind === 'confirm' && (
              <>
                <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                  {modal.opts.message}
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      modal.resolve(false);
                      setModal(null);
                    }}
                  >
                    {modal.opts.cancelText || tx('取消', 'Cancel')}
                  </button>
                  <button
                    className={`btn btn-sm ${modal.opts.danger ? 'btn-danger' : 'btn-primary'}`}
                    onClick={() => {
                      modal.resolve(true);
                      setModal(null);
                    }}
                  >
                    {modal.opts.confirmText || tx('确认', 'Confirm')}
                  </button>
                </div>
              </>
            )}

            {modal.kind === 'choice' && (
              <>
                <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                  {modal.opts.message}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {modal.opts.options.map((opt) => (
                    <button
                      key={opt.value}
                      className={`btn ${opt.variant === 'danger' ? 'btn-danger' : opt.variant === 'primary' ? 'btn-primary' : ''}`}
                      onClick={() => {
                        modal.resolve(opt.value);
                        setModal(null);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    className="btn"
                    onClick={() => {
                      modal.resolve(null);
                      setModal(null);
                    }}
                  >
                    {tx('取消', 'Cancel')}
                  </button>
                </div>
              </>
            )}

            {modal.kind === 'prompt' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  modal.resolve(promptVal);
                  setModal(null);
                }}
              >
                {modal.opts.message && (
                  <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-muted)' }}>{modal.opts.message}</p>
                )}
                <input
                  className="input"
                  autoFocus
                  value={promptVal}
                  onChange={(e) => setPromptVal(e.target.value)}
                  placeholder={modal.opts.placeholder || ''}
                  style={{ marginBottom: 14 }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      modal.resolve(null);
                      setModal(null);
                    }}
                  >
                    {tx('取消', 'Cancel')}
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    {modal.opts.confirmText || tx('确定', 'OK')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>,
        document.body,
      )}
    </DialogContext.Provider>
  );
};
