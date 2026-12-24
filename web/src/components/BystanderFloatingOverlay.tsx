import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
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
  saveBystanderSettings,
  subscribeBystander,
  updateBystanderState,
} from '../utils/bystanderBus';
import { formatRecorderDuration } from '../utils/recorderStore';

function buildPipDocumentHtml(st: BystanderOverlayState): { source: string; trans: string; answerTitle: string; answerBody: string; points: string[]; loading: boolean; statusText: string } {
  const focus = st.activeLine || st.lines[st.lines.length - 1] || null;
  const ansLine = st.activeAnswerLine || [...st.lines].reverse().find((l) => l.aiAnswer || l.aiLoading) || null;
  const statusText =
    st.status === 'listening'
      ? st.isSpeaking
        ? '旁听中 · 正在识别'
        : '旁听中 · 等待人声'
      : st.status === 'paused'
        ? '已暂停'
        : '已就绪';
  return {
    source: focus?.sourceText || '等待系统声音或语音输入…',
    trans: st.showTranslation && focus?.translatedText && focus.translatedText !== focus.sourceText ? focus.translatedText : '',
    answerTitle: ansLine ? ansLine.sourceText.slice(0, 60) : '',
    answerBody: ansLine?.aiAnswer || '',
    points: ansLine?.aiPoints || [],
    loading: Boolean(ansLine?.aiLoading),
    statusText,
  };
}

export const BystanderFloatingOverlay: React.FC = () => {
  const { tx } = useI18n();
  const [st, setSt] = useState<BystanderOverlayState | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: Math.max(16, Math.round((typeof window !== 'undefined' ? window.innerWidth : 1200) / 2 - 280)),
    y: Math.max(68, Math.round((typeof window !== 'undefined' ? window.innerHeight : 800) - 230)),
  }));
  const [locked, setLocked] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [pipActive, setPipActive] = useState(false);
  const pipWinRef = useRef<Window | null>(null);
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

  // Bridge to independent OS-level Win32 topmost draggable overlay on Windows Desktop
  const buildNativePayload = useCallback((stateNow: BystanderOverlayState) => {
    const focus = stateNow.activeLine || stateNow.lines[stateNow.lines.length - 1] || null;
    const ans = stateNow.activeAnswerLine || [...stateNow.lines].reverse().find((l) => l.aiAnswer || l.aiLoading) || null;
    return {
      status: stateNow.status,
      isSpeaking: stateNow.isSpeaking,
      timerText: formatRecorderDuration(stateNow.elapsedSec),
      sourceText: focus?.sourceText || '',
      translatedText: focus?.translatedText || '',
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

  const syncPipWindow = useCallback((stateNow: BystanderOverlayState) => {
    const pip = pipWinRef.current;
    if (!pip || pip.closed) {
      if (pipWinRef.current) {
        pipWinRef.current = null;
        setPipActive(false);
      }
      return;
    }
    const doc = pip.document;
    const data = buildPipDocumentHtml(stateNow);
    const elStatus = doc.getElementById('bp-status');
    const elTime = doc.getElementById('bp-time');
    const elSrc = doc.getElementById('bp-src');
    const elTr = doc.getElementById('bp-tr');
    const elAnsWrap = doc.getElementById('bp-ans-wrap');
    const elAns = doc.getElementById('bp-ans');
    const elPts = doc.getElementById('bp-pts');
    if (elStatus) elStatus.textContent = data.statusText;
    if (elTime) elTime.textContent = formatRecorderDuration(stateNow.elapsedSec);
    if (elSrc) elSrc.textContent = data.source;
    if (elTr) {
      elTr.textContent = data.trans;
      elTr.style.display = data.trans ? 'block' : 'none';
    }
    if (elAnsWrap && elAns && elPts) {
      const showAns = stateNow.showAnswer && (data.loading || Boolean(data.answerBody));
      elAnsWrap.style.display = showAns ? 'block' : 'none';
      elAns.textContent = data.loading ? 'AI 正在生成回答…' : data.answerBody;
      elPts.innerHTML = '';
      if (!data.loading && data.points.length > 0) {
        for (const p of data.points) {
          const li = doc.createElement('li');
          li.textContent = p;
          elPts.appendChild(li);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (st && pipActive) {
      syncPipWindow(st);
    }
  }, [st, pipActive, syncPipWindow]);

  useEffect(() => {
    return () => {
      try {
        pipWinRef.current?.close();
      } catch {}
    };
  }, []);

  const openDocumentPip = async () => {
    const pipApi = (window as any).documentPictureInPicture;
    if (!pipApi || typeof pipApi.requestWindow !== 'function') {
      return;
    }
    if (pipWinRef.current && !pipWinRef.current.closed) {
      pipWinRef.current.focus();
      return;
    }
    try {
      const win: Window = await pipApi.requestWindow({ width: 520, height: 220 });
      pipWinRef.current = win;
      const doc = win.document;
      doc.title = '旁听者 · 实时悬浮字幕';
      const style = doc.createElement('style');
      style.textContent = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: "Inter", "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif;
          background: #0b111b;
          color: #f1f5f9;
          padding: 10px 14px;
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-height: 100vh;
        }
        .head { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #94a3b8; }
        .dot { display: inline-block; width: 7px; height: 7px; border-radius: 99px; background: #10b981; margin-right: 6px; }
        .src { font-size: 15px; line-height: 1.42; font-weight: 600; color: #f8fafc; word-break: break-word; }
        .tr { font-size: 14px; line-height: 1.45; color: #7dd3fc; word-break: break-word; }
        .ans {
          margin-top: 2px;
          padding: 7px 10px;
          border-radius: 8px;
          background: rgba(16, 185, 129, 0.12);
          border: 1px solid rgba(16, 185, 129, 0.28);
          font-size: 12.5px;
          line-height: 1.45;
          color: #d1fae5;
        }
        .ans ul { margin: 4px 0 0 16px; }
      `;
      doc.head.appendChild(style);
      doc.body.innerHTML = `
        <div class="head">
          <div><span class="dot"></span><span id="bp-status">旁听中</span></div>
          <div id="bp-time" style="font-variant-numeric: tabular-nums;">00:00</div>
        </div>
        <div class="src" id="bp-src">等待系统声音或语音输入…</div>
        <div class="tr" id="bp-tr" style="display:none"></div>
        <div class="ans" id="bp-ans-wrap" style="display:none">
          <div id="bp-ans"></div>
          <ul id="bp-pts"></ul>
        </div>
      `;
      win.addEventListener('pagehide', () => {
        pipWinRef.current = null;
        setPipActive(false);
      });
      setPipActive(true);
      if (st) syncPipWindow(st);
    } catch {
      pipWinRef.current = null;
      setPipActive(false);
    }
  };

  useEffect(() => {
    const onPopPip = () => {
      void openDocumentPip();
    };
    window.addEventListener('logos-bystander-open-pip', onPopPip);
    return () => window.removeEventListener('logos-bystander-open-pip', onPopPip);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);

  if (!st || !st.overlayVisible || hasNativeOverlay) return null;

  const focusLine = st.activeLine || st.lines[st.lines.length - 1] || null;
  const answerLine = st.activeAnswerLine || [...st.lines].reverse().find((l) => l.aiAnswer || l.aiLoading) || null;
  const actions = getBystanderActions();
  const pipSupported = typeof (window as any).documentPictureInPicture?.requestWindow === 'function';

  const onPointerDown = (e: React.PointerEvent) => {
    if (locked) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const w = cardRef.current?.offsetWidth || 520;
    const h = cardRef.current?.offsetHeight || 160;
    const nextX = Math.max(8, Math.min(window.innerWidth - Math.min(w, window.innerWidth - 16) - 8, d.origX + (e.clientX - d.startX)));
    const nextY = Math.max(52, Math.min(window.innerHeight - Math.min(h, window.innerHeight - 60) - 8, d.origY + (e.clientY - d.startY)));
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
          {pipSupported && (
            <button
              type="button"
              className={`byst-ov-btn ${pipActive ? 'is-on' : ''}`}
              title={tx('弹出独立置顶浮窗', 'Pop out always-on-top window')}
              onClick={() => void openDocumentPip()}
            >
              <ExternalLink size={12} />
            </button>
          )}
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
              : tx('点击「启动旁听」后，字幕与同传译文会实时显示在这里', 'Start Bystander to view live captions & translation')}
          </div>
        )}

        {st.showAnswer && answerLine && (answerLine.aiLoading || answerLine.aiAnswer) && (
          <div className="byst-ov-answer">
            <div className="byst-ov-ans-head">
              <span className="byst-ov-ans-tag">
                {answerLine.aiLoading ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                {tx('AI 回答', 'AI Answer')}
              </span>
              {!answerLine.aiLoading && answerLine.aiAnswer && (
                <button type="button" className="byst-ov-btn" onClick={handleCopyAnswer} title={tx('复制回答', 'Copy answer')}>
                  {copiedId === answerLine.id ? <Check size={11} /> : <Copy size={11} />}
                </button>
              )}
            </div>
            <div className="byst-ov-ans-text">
              {answerLine.aiLoading ? tx('正在结合上下文生成回答…', 'Generating answer...') : answerLine.aiAnswer}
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
