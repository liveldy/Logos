import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronUp, Loader2, Square, Trash2, Volume2, XCircle } from 'lucide-react';
import { EDITION_APP_VERSION, IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { taskStatus, useTaskStatus } from '../utils/taskStatus';
import { ttsPlayer, TTSPlayerStatus } from '../utils/ttsPlayer';

interface Props {
  bookCount: number;
  docCount: number;
  cloudConnected?: boolean;
  connError?: boolean;
}

export const BottomStatusBar: React.FC<Props> = ({ bookCount, docCount, cloudConnected, connError }) => {
  const { t, tx } = useI18n();
  const { active, recent } = useTaskStatus();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [ttsState, setTtsState] = useState<TTSPlayerStatus>(() => ttsPlayer.getStatus());
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = ttsPlayer.subscribe((st) => setTtsState(st));
    return unsub;
  }, []);

  useEffect(() => {
    if (!popoverOpen) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [popoverOpen]);

  const primary = active[0] || recent || null;
  const extraCount = active.length > 1 ? active.length - 1 : 0;

  return (
    <footer ref={barRef} className={`logos-status-bar ${primary ? 'has-activity' : 'is-idle'}`} role="status" aria-live="polite">
      <div className="logos-status-left">
        {!primary ? (
          <div className="logos-status-idle">
            <span className="status-dot-ready" aria-hidden="true" />
            <span>{t('status.ready')}</span>
          </div>
        ) : (
          <button
            type="button"
            className={`logos-status-task-trigger state-${primary.state}`}
            onClick={() => {
              if (active.length > 0) {
                setPopoverOpen((v) => !v);
              } else {
                taskStatus.dismissRecent();
              }
            }}
            title={primary.detail ? `${primary.title} — ${primary.detail}` : primary.title}
          >
            {primary.state === 'running' ? (
              <Loader2 size={12} className="spin status-task-icon" />
            ) : primary.state === 'success' ? (
              <CheckCircle2 size={12} className="status-task-icon ok" />
            ) : primary.state === 'canceled' ? (
              <XCircle size={12} className="status-task-icon muted" />
            ) : (
              <AlertCircle size={12} className="status-task-icon err" />
            )}
            <span className="logos-status-task-title">{primary.title}</span>
            {primary.detail && <span className="logos-status-task-detail">{primary.detail}</span>}
            {primary.state === 'running' && (
              <span className="status-progress-track" aria-hidden="true">
                <span
                  className={`status-progress-fill ${primary.progress === undefined ? 'is-indeterminate' : ''}`}
                  style={primary.progress !== undefined ? { width: `${primary.progress}%` } : undefined}
                />
              </span>
            )}
            {primary.state === 'running' && primary.progress !== undefined && (
              <span className="logos-status-pct">{primary.progress}%</span>
            )}
            {extraCount > 0 && (
              <span className="logos-status-extra">
                <ChevronUp size={11} /> {t('status.moreTasks', { count: extraCount })}
              </span>
            )}
          </button>
        )}

        {popoverOpen && (
          <div className="status-tasks-popover" role="dialog" aria-label={t('status.taskCountTitle')}>
            <div className="status-tasks-popover-head">
              <span>{t('status.taskCountTitle')} ({active.length})</span>
              <button type="button" className="btn btn-xs" onClick={() => setPopoverOpen(false)}>
                {tx('收起', 'Collapse')}
              </button>
            </div>
            <div className="status-tasks-popover-list">
              {active.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>{t('status.empty')}</div>
              ) : (
                active.map((task) => (
                  <div key={task.id} className="status-tasks-popover-item">
                    <div className="status-tasks-popover-row">
                      <span className="status-tasks-item-title" title={task.title}>{task.title}</span>
                      <div className="status-tasks-item-right">
                        <span className="logos-status-pct">
                          {task.progress !== undefined ? `${task.progress}%` : t('status.running')}
                        </span>
                        <div className="status-tasks-item-actions">
                          {task.state === 'running' && (
                            <button
                              type="button"
                              className="status-task-action-btn is-stop"
                              onClick={(e) => {
                                e.stopPropagation();
                                taskStatus.cancel(task.id, tx(`已停止：${task.title}`, `Stopped: ${task.title}`));
                                if (active.length <= 1) setPopoverOpen(false);
                              }}
                              title={t('status.stop')}
                              aria-label={t('status.stop')}
                            >
                              <Square size={10} fill="currentColor" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="status-task-action-btn is-del"
                            onClick={(e) => {
                              e.stopPropagation();
                              taskStatus.remove(task.id);
                              if (active.length <= 1) setPopoverOpen(false);
                            }}
                            title={t('status.delete')}
                            aria-label={t('status.delete')}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                    {task.detail && <div className="status-tasks-item-detail" title={task.detail}>{task.detail}</div>}
                    <div className="status-progress-track is-wide">
                      <div
                        className={`status-progress-fill ${task.progress === undefined ? 'is-indeterminate' : ''}`}
                        style={task.progress !== undefined ? { width: `${task.progress}%` } : undefined}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <div className="logos-status-right">
        {(ttsState.state === 'playing' || ttsState.state === 'loading') && (
          <span className="logos-status-chip is-accent" title={ttsState.title || tx('朗读中', 'Reading aloud')}>
            <Volume2 size={11} />
            <span className="hide-xs-text">
              {ttsState.state === 'loading'
                ? tx('语音合成中…', 'Synthesizing voice…')
                : ttsState.progress
                ? tx('朗读 {{progress}}', 'Reading {{progress}}', { progress: ttsState.progress })
                : tx('正在朗读', 'Reading aloud')}
            </span>
          </span>
        )}
        <span className="logos-status-meta hide-xs-text">{t('status.booksDocs', { books: bookCount, docs: docCount })}</span>
        {!IS_PORTABLE_EDITION && (
          <span className={`logos-status-meta hide-xs-text ${connError ? 'is-danger' : cloudConnected ? 'is-ok' : ''}`}>
            {connError ? tx('网络离线', 'Offline') : cloudConnected ? tx('云端已连接', 'Cloud connected') : tx('本地模式', 'Local mode')}
          </span>
        )}
        <span className="logos-status-meta">
          {IS_PORTABLE_EDITION ? `Portable v${EDITION_APP_VERSION}` : `v${EDITION_APP_VERSION}`}
        </span>
      </div>
    </footer>
  );
};
