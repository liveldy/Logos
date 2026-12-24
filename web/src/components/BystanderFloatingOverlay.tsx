import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  GripHorizontal,
  Languages,
  Loader2,
  Lock,
  Pause,
  Play,
  Sparkles,
  Square,
  Unlock,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  BystanderOverlayState,
  getBystanderActions,
  getSpeakerColorStyle,
  resolveSpeakerDisplayName,
  saveBystanderSettings,
  subscribeBystander,
  updateBystanderState,
} from '../utils/bystanderBus';
import { formatRecorderDuration } from '../utils/recorderStore';

export const BystanderFloatingOverlay: React.FC = () => {
  const { tx } = useI18n();
  const [st, setSt] = useState<BystanderOverlayState | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const cardW = Math.min(560, Math.max(280, vw - 24));
    return {
      x: Math.max(10, Math.round((vw - cardW) / 2)),
      y: Math.max(64, Math.round(vh - 220)),
    };
  });
  const [locked, setLocked] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const nativeOverlayApp = (window as any)?.go?.main?.App;
  const hasNativeOverlay = Boolean(
    nativeOverlayApp &&
      typeof nativeOverlayApp.ShowBystanderOverlay === 'function' &&
      typeof nativeOverlayApp.UpdateBystanderOverlay === 'function' &&
      typeof nativeOverlayApp.HideBystanderOverlay === 'function',
  );
  const nativeShownRef = useRef(false);

  useEffect(() => subscribeBystander((next) => setSt(next)), []);

  // Re-clamp overlay cleanly on mobile rotation or viewport resize
  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = cardRef.current?.offsetWidth || Math.min(560, vw - 20);
      const h = cardRef.current?.offsetHeight || 160;
      setPos((prev) => ({
        x: Math.max(8, Math.min(Math.max(8, vw - w - 8), prev.x)),
        y: Math.max(48, Math.min(Math.max(48, vh - h - 12), prev.y)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Bridge to the single independent OS-level Win32 topmost draggable overlay on Windows Desktop
  const buildNativePayload = useCallback((stateNow: BystanderOverlayState) => {
    const focus = stateNow.activeLine || stateNow.lines[stateNow.lines.length - 1] || null;
    const ans = stateNow.activeAnswerLine || [...stateNow.lines].reverse().find((l) => l.aiAnswer || l.aiLoading) || null;
    const spkLabel = resolveSpeakerDisplayName(focus?.speakerId, focus?.speakerLabel, stateNow.speakerNames);
    return {
      status: stateNow.status,
      isSpeaking: stateNow.isSpeaking,
      timerText: formatRecorderDuration(stateNow.elapsedSec),
      sourceText: focus?.sourceText || '',
      translatedText: focus?.translatedText || '',
      speakerLabel: spkLabel,
      speakerColorIdx: focus?.speakerColorIdx ?? 0,
      showTranslation: stateNow.showTranslation,
      showAnswer: stateNow.showAnswer,
      answerLoading: Boolean(ans?.aiLoading),
      answerText: ans?.aiAnswer || '',
      answerPoints: ans?.aiPoints || [],
      errorText: stateNow.errorMsg || '',
      fontSize: stateNow.fontSize,
      opacity: stateNow.opacity,
    };
  }, []);

  useEffect(() => {
    if (!hasNativeOverlay || !st) return;
    if (st.overlayVisible) {
      const payload = buildNativePayload(st);
      if (!nativeShownRef.current) {
        nativeShownRef.current = true;
        void nativeOverlayApp.ShowBystanderOverlay(payload);
      } else {
        void nativeOverlayApp.UpdateBystanderOverlay(payload);
      }
    } else if (nativeShownRef.current) {
      nativeShownRef.current = false;
      void nativeOverlayApp.HideBystanderOverlay();
    }
  }, [hasNativeOverlay, nativeOverlayApp, st, buildNativePayload]);

  useEffect(() => {
    if (!hasNativeOverlay) return;
    const onForceShow = () => {
      nativeShownRef.current = true;
      void nativeOverlayApp.ShowBystanderOverlay(st ? buildNativePayload(st) : { status: 'idle' });
    };
    window.addEventListener('logos-bystander-show-native', onForceShow);
    return () => window.removeEventListener('logos-bystander-show-native', onForceShow);
  }, [hasNativeOverlay, nativeOverlayApp, st, buildNativePayload]);

  useEffect(() => {
    return () => {
      if (hasNativeOverlay && nativeShownRef.current) {
        nativeShownRef.current = false;
        void nativeOverlayApp.HideBystanderOverlay();
      }
    };
  }, [hasNativeOverlay, nativeOverlayApp]);

  if (!st || !st.overlayVisible || hasNativeOverlay) return null;

  const focusLine = st.activeLine || st.lines[st.lines.length - 1] || null;
  const answerLine = st.activeAnswerLine || [...st.lines].reverse().find((l) => l.aiAnswer || l.aiLoading) || null;
  const actions = getBystanderActions();
  const focusSpeakerName = resolveSpeakerDisplayName(focusLine?.speakerId, focusLine?.speakerLabel, st.speakerNames);
  const focusSpeakerColor = getSpeakerColorStyle(focusLine?.speakerColorIdx);
  const ansSpeakerName = resolveSpeakerDisplayName(answerLine?.speakerId, answerLine?.speakerLabel, st.speakerNames);

  const onPointerDown = (e: React.PointerEvent) => {
    if (locked) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = cardRef.current?.offsetWidth || Math.min(540, vw - 16);
    const h = cardRef.current?.offsetHeight || 160;
    const nextX = Math.max(8, Math.min(Math.max(8, vw - w - 8), d.origX + (e.clientX - d.startX)));
    const nextY = Math.max(48, Math.min(Math.max(48, vh - h - 10), d.origY + (e.clientY - d.startY)));
    setPos({ x: nextX, y: nextY });
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const handleCopyAnswer = () => {
    if (!answerLine?.aiAnswer) return;
    const txt = answerLine.aiPoints?.length
      ? `${answerLine.aiAnswer}\n${answerLine.aiPoints.map((p) => `- ${p}`).join('\n')}`
      : answerLine.aiAnswer;
    void navigator.clipboard?.writeText(txt).then(() => {
      setCopiedId(answerLine.id);
      window.setTimeout(() => setCopiedId(''), 1500);
    });
  };

  const fontClass = `is-fs-${st.fontSize}`;

  return (
    <div
      ref={cardRef}
      className={`byst-overlay ${fontClass} ${st.status === 'listening' ? 'is-live' : ''}`}
      style={{
        left: pos.x,
        top: pos.y,
        backgroundColor: `rgba(9, 14, 23, ${st.opacity})`,
      }}
      role="region"
      aria-label={tx('旁听者悬浮字幕', 'Bystander floating captions')}
    >
      <div
        className="byst-overlay-head"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="byst-overlay-status">
          <GripHorizontal size={14} className="byst-drag-ico" />
          <span className={`byst-dot ${st.status === 'listening' ? (st.isSpeaking ? 'is-speaking' : 'is-live') : st.status === 'paused' ? 'is-paused' : ''}`} />
          <span>
            {tx('旁听者', 'Bystander')}
            {' · '}
            {st.status === 'listening'
              ? st.isSpeaking
                ? tx('识别中', 'Speaking')
                : tx('监听中', 'Listening')
              : st.status === 'paused'
                ? tx('已暂停', 'Paused')
                : tx('待机', 'Idle')}
          </span>
          <span className="mono byst-ov-timer">{formatRecorderDuration(st.elapsedSec)}</span>
        </div>

        <div className="byst-overlay-ctrls">
          <button
            type="button"
            className={`byst-ov-btn ${st.showTranslation ? 'is-on' : ''}`}
            title={tx('切换实时译文', 'Toggle translation')}
            onClick={() => {
              const next = !st.showTranslation;
              saveBystanderSettings({ showTranslationInOverlay: next });
              updateBystanderState({ showTranslation: next });
            }}
          >
            <Languages size={13} />
          </button>
          <button
            type="button"
            className={`byst-ov-btn ${st.showAnswer ? 'is-on' : ''}`}
            title={tx('切换 AI 回答区', 'Toggle AI answer')}
            onClick={() => {
              const next = !st.showAnswer;
              saveBystanderSettings({ showAnswerInOverlay: next });
              updateBystanderState({ showAnswer: next });
            }}
          >
            <Sparkles size={13} />
          </button>
          <button
            type="button"
            className="byst-ov-btn"
            title={tx('调整字号', 'Cycle font size')}
            onClick={() => {
              const next = st.fontSize === 'sm' ? 'md' : st.fontSize === 'md' ? 'lg' : 'sm';
              saveBystanderSettings({ fontSize: next });
              updateBystanderState({ fontSize: next });
            }}
          >
            {st.fontSize === 'sm' ? 'A-' : st.fontSize === 'lg' ? 'A+' : 'A'}
          </button>
          <button
            type="button"
            className={`byst-ov-btn ${locked ? 'is-on' : ''}`}
            title={locked ? tx('解锁拖动', 'Unlock position') : tx('锁定位置', 'Lock position')}
            onClick={() => setLocked((v) => !v)}
          >
            {locked ? <Lock size={12} /> : <Unlock size={12} />}
          </button>
          {(st.status === 'listening' || st.status === 'paused') && actions.pauseOrResume && (
            <button
              type="button"
              className="byst-ov-btn"
              title={st.status === 'paused' ? tx('继续', 'Resume') : tx('暂停', 'Pause')}
              onClick={() => actions.pauseOrResume?.()}
            >
              {st.status === 'paused' ? <Play size={12} /> : <Pause size={12} />}
            </button>
          )}
          {(st.status === 'listening' || st.status === 'paused') && actions.stop && (
            <button
              type="button"
              className="byst-ov-btn is-danger"
              title={tx('停止旁听', 'Stop listening')}
              onClick={() => actions.stop?.()}
            >
              <Square size={11} />
            </button>
          )}
          <button
            type="button"
            className="byst-ov-btn"
            title={tx('隐藏悬浮窗', 'Hide overlay')}
            onClick={() => updateBystanderState({ overlayVisible: false })}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="byst-overlay-body">
        {st.errorMsg ? (
          <div className="byst-ov-err">{st.errorMsg}</div>
        ) : focusLine ? (
          <>
            {focusSpeakerName && (
              <div className="byst-ov-spk-row">
                <span
                  className="byst-spk-badge"
                  style={{
                    backgroundColor: focusSpeakerColor.bg,
                    borderColor: focusSpeakerColor.border,
                    color: focusSpeakerColor.text,
                  }}
                >
                  <span className="byst-spk-dot" style={{ backgroundColor: focusSpeakerColor.hex }} />
                  {focusSpeakerName}
                </span>
              </div>
            )}
            <div className={`byst-ov-src ${focusLine.isFinal ? '' : 'is-partial'}`}>
              {focusLine.sourceText}
              {!focusLine.isFinal && <span className="byst-cursor" />}
            </div>
            {st.showTranslation && focusLine.translatedText && focusLine.translatedText !== focusLine.sourceText && (
              <div className="byst-ov-tr">{focusLine.translatedText}</div>
            )}
          </>
        ) : (
          <div className="byst-ov-empty">
            {st.status === 'listening'
              ? tx('正在聆听系统声音 / 语音…', 'Listening for audio...')
              : tx('点击「启动旁听」后，多角色字幕与译文会实时显示在这里', 'Start Bystander to view live multi-speaker captions')}
          </div>
        )}

        {st.showAnswer && answerLine && (answerLine.aiLoading || answerLine.aiAnswer) && (
          <div className="byst-ov-answer">
            <div className="byst-ov-ans-head">
              <span className="byst-ov-ans-tag">
                {answerLine.aiLoading ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                {answerLine.aiLoading ? tx('AI 同步回答中', 'AI Streaming') : tx('AI 回答', 'AI Answer')}
                {ansSpeakerName ? ` · ${ansSpeakerName}` : ''}
              </span>
              {!answerLine.aiLoading && answerLine.aiAnswer && (
                <button type="button" className="byst-ov-btn" onClick={handleCopyAnswer} title={tx('复制回答', 'Copy answer')}>
                  {copiedId === answerLine.id ? <Check size={11} /> : <Copy size={11} />}
                </button>
              )}
            </div>
            <div className="byst-ov-ans-text">
              {answerLine.aiAnswer ? (
                <>
                  {answerLine.aiAnswer}
                  {answerLine.aiLoading && <span className="byst-cursor" />}
                </>
              ) : (
                tx('正在结合上下文生成回答…', 'Generating answer...')
              )}
            </div>
            {!answerLine.aiLoading && answerLine.aiPoints && answerLine.aiPoints.length > 0 && (
              <ul className="byst-ov-ans-pts">
                {answerLine.aiPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {focusLine && focusLine.sourceText.length >= 4 && actions.askLine && (
        <div className="byst-overlay-foot">
          <input
            type="range"
            className="byst-opacity-slider"
            min={0.5}
            max={1}
            step={0.05}
            value={st.opacity}
            title={tx('透明度', 'Opacity')}
            onChange={(e) => {
              const v = Number(e.target.value);
              saveBystanderSettings({ opacity: v });
              updateBystanderState({ opacity: v });
            }}
          />
          <button
            type="button"
            className="byst-ov-ask-btn"
            onClick={() => actions.askLine?.(focusLine)}
          >
            <Sparkles size={12} /> {tx('针对当前句回答', 'Ask AI')}
          </button>
        </div>
      )}
    </div>
  );
};
