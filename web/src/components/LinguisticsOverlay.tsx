import React, { useEffect, useState } from 'react';
import { BookType, Check, Copy, Languages, Loader2, Pause, Play, Sparkles, Square, Volume2, X } from 'lucide-react';
import { loadUserLinguisticsPrefs } from '../api';
import { LinguisticsDisplayMode, TranslateResult } from '../types';
import { PhoneticProcessResult } from '../utils/linguistics';
import { ttsPlayer, TTSPlayerStatus } from '../utils/ttsPlayer';
import { useI18n } from '../i18n';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';

export interface ActiveLinguisticsBubble {
  kind: 'translate' | 'phonetic';
  title: string;
  scopeLabel: string;
  sourceText: string;
  translation?: TranslateResult;
  phonetic?: PhoneticProcessResult;
  loading?: boolean;
  error?: string;
}

export const TTSFloatingBar: React.FC<{ accountKey?: string }> = ({ accountKey }) => {
  const [st, setSt] = useState<TTSPlayerStatus>(() => ttsPlayer.getStatus());

  useEffect(() => ttsPlayer.subscribe(setSt), []);
  const { tx } = useI18n();

  if (st.state === 'idle') return null;

  return (
    <div className="tts-floating-bar" role="region" aria-label={tx('文档朗读控制器', 'Read-Aloud Controls')}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        {st.state === 'loading' ? (
          <Loader2 size={15} className="logos-spin" color="var(--accent)" />
        ) : (
          <Volume2 size={15} color="var(--accent)" />
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>
            {st.title || tx('朗读中', 'Reading Aloud')}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {st.progress || (st.state === 'paused' ? tx('已暂停', 'Paused') : tx('播报中', 'Speaking'))}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <CustomSelect
          className="select mono"
          style={{ width: 'auto', padding: '3px 6px', fontSize: 11 }}
          sheetTitle={tx('选择朗读倍速', 'Speech Speed')}
          value={String(st.rate)}
          onChange={(e) => {
            const r = Number(e.target.value);
            void ttsPlayer.setSpeed(r);
          }}
          title={tx('倍速', 'Speed')}
        >
          {[0.8, 1.0, 1.25, 1.5, 1.8].map((r) => (
            <option key={r} value={String(r)}>
              {r}x
            </option>
          ))}
        </CustomSelect>
        {st.engine !== 'android' && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => ttsPlayer.pauseOrResume()}
            title={st.state === 'playing' ? tx('暂停', 'Pause') : tx('继续', 'Resume')}
          >
            {st.state === 'playing' ? <Pause size={12} /> : <Play size={12} />}
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm btn-danger"
          onClick={() => ttsPlayer.stop()}
          title={tx('停止朗读', 'Stop Reading')}
        >
          <Square size={12} />
        </button>
      </div>
    </div>
  );
};

interface BubbleProps {
  bubble: ActiveLinguisticsBubble | null;
  accountKey?: string;
  onClose: () => void;
  onApplyMode: (mode: LinguisticsDisplayMode) => void;
  onSwitchTranslateEngine: (engine: 'free' | 'ai') => void;
}

export const LinguisticsBubblePanel: React.FC<BubbleProps> = ({
  bubble,
  accountKey,
  onClose,
  onApplyMode,
  onSwitchTranslateEngine,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const [copied, setCopied] = useState(false);

  if (!bubble) return null;

  const plainOut =
    bubble.kind === 'translate'
      ? bubble.translation?.translated_text || ''
      : bubble.phonetic?.replacedText || '';

  const copyResult = async () => {
    if (!plainOut) return;
    try {
      await navigator.clipboard.writeText(plainOut);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      dialog.toast('复制失败', 'error');
    }
  };

  const speakOut = () => {
    const target = bubble.kind === 'translate' ? plainOut || bubble.sourceText : bubble.sourceText;
    if (!target) return;
    const prefs = loadUserLinguisticsPrefs(null, accountKey || '');
    void ttsPlayer.speak(target, prefs, bubble.title).catch((e: any) => dialog.toast(e?.message || '朗读失败', 'error'));
  };

  return (
    <div className="linguistics-bubble-card" role="dialog" aria-label={bubble.title}>
      <div className="linguistics-bubble-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {bubble.kind === 'translate' ? <Languages size={15} color="var(--accent)" /> : <BookType size={15} color="var(--accent)" />}
          <strong style={{ fontSize: 13 }}>{bubble.title}</strong>
          <span className="badge" style={{ fontSize: 10.5 }}>{bubble.scopeLabel}</span>
          {bubble.translation?.engine_used && (
            <span className="badge mono" style={{ fontSize: 10.5 }}>{bubble.translation.engine_used}</span>
          )}
        </div>
        <button type="button" className="btn btn-icon" onClick={onClose} title={tx('关闭提示气泡', 'Close')} aria-label={tx('关闭', 'Close')}>
          <X size={15} />
        </button>
      </div>

      <div className="linguistics-bubble-body">
        {bubble.loading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '18px 0', color: 'var(--text-muted)', fontSize: 13 }}>
            <Loader2 size={15} className="logos-spin" color="var(--accent)" />
            <span>{bubble.kind === 'translate' ? tx('正在处理翻译…', 'Translating…') : tx('正在处理拼音与音标标注…', 'Annotating phonetics…')}</span>
          </div>
        ) : bubble.error ? (
          <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{bubble.error}</div>
        ) : bubble.kind === 'translate' && bubble.translation ? (
          bubble.translation.pairs.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {bubble.translation.pairs.map((p, idx) => (
                <div key={idx} className="linguistics-pair-item">
                  <div className="linguistics-pair-src">{p.source}</div>
                  <div className="linguistics-pair-tgt">{p.target}</div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.65 }}>
              {bubble.translation.translated_text}
            </div>
          )
        ) : bubble.kind === 'phonetic' && bubble.phonetic ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {bubble.phonetic.bubbleLines.map((tokens, lIdx) => (
              <div key={lIdx} className="phonetic-ruby-line">
                {tokens.map((tk, tIdx) =>
                  tk.phonetic ? (
                    <ruby key={tIdx} className="phonetic-ruby-token">
                      {tk.text}
                      <rt>{tk.phonetic}</rt>
                    </ruby>
                  ) : (
                    <span key={tIdx}>{tk.text}</span>
                  ),
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {!bubble.loading && !bubble.error && (
        <div className="linguistics-bubble-foot">
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {bubble.kind === 'translate' && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSwitchTranslateEngine(bubble.translation?.mode === 'ai' ? 'free' : 'ai')}
              >
                <Sparkles size={12} /> {bubble.translation?.mode === 'ai' ? tx('改用机翻', 'Use Machine') : tx('AI 精译', 'AI Refine')}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={speakOut}>
              <Volume2 size={12} /> {tx('朗读', 'Speak')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void copyResult()}>
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? tx('已复制', 'Copied') : tx('复制', 'Copy')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => onApplyMode('bilingual')}>
              {tx('写入对照', 'Insert Bilingual')}
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => onApplyMode('replace')}>
              {tx('覆盖原文', 'Replace Source')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
