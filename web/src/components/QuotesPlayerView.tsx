import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { QUOTE_THEMES, QuotesDocSpec, resolveQuoteMediaUrl } from '../utils/quotesDocModel';
import { playWordPronunciation } from '../utils/wordAudio';

interface Props {
  spec: QuotesDocSpec;
  activeIndex?: number;
  onActiveIndexChange?: (idx: number) => void;
  compact?: boolean;
  emptyAction?: React.ReactNode;
}

export const QuotesPlayerView: React.FC<Props> = ({
  spec,
  activeIndex: controlledIdx,
  onActiveIndexChange,
  compact = false,
  emptyAction,
}) => {
  const { tx } = useI18n();
  const [innerIdx, setInnerIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const quotes = spec.quotes || [];
  const rawIdx = controlledIdx ?? innerIdx;
  const safeIdx = quotes.length > 0 ? Math.max(0, Math.min(rawIdx, quotes.length - 1)) : 0;
  const current = quotes[safeIdx];

  const theme = useMemo(() => QUOTE_THEMES[spec.theme] || QUOTE_THEMES.slate, [spec.theme]);
  const imageUrl = useMemo(() => resolveQuoteMediaUrl(current?.image, 'image'), [current?.image]);
  const audioUrl = useMemo(() => resolveQuoteMediaUrl(current?.audio, 'audio'), [current?.audio]);

  const setIdx = (next: number) => {
    const wrapped = quotes.length > 0 ? ((next % quotes.length) + quotes.length) % quotes.length : 0;
    if (onActiveIndexChange) onActiveIndexChange(wrapped);
    else setInnerIdx(wrapped);
  };

  const stopTts = () => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
  };

  useEffect(() => {
    setAudioPlaying(false);
    stopTts();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [safeIdx, audioUrl]);

  useEffect(() => {
    if (!autoPlay || quotes.length <= 1) return;
    const ms = Math.max(3, Math.min(60, spec.interval || 8)) * 1000;
    const timer = window.setInterval(() => {
      setIdx(safeIdx + 1);
    }, ms);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, safeIdx, quotes.length, spec.interval]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (quotes.length === 0) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIdx(safeIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIdx(safeIdx - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIdx, quotes.length]);

  const toggleVoice = () => {
    if (!current) return;
    if (audioUrl && audioRef.current) {
      if (audioPlaying) {
        audioRef.current.pause();
        setAudioPlaying(false);
      } else {
        audioRef.current.muted = muted;
        void audioRef.current.play().then(() => setAudioPlaying(true)).catch(() => setAudioPlaying(false));
      }
      return;
    }
    if (audioPlaying) {
      stopTts();
      setAudioPlaying(false);
      return;
    }
    setAudioPlaying(true);
    playWordPronunciation(current.text, { lang: 'zh-CN', rate: 0.92 });
    const estMs = Math.min(20000, Math.max(2500, current.text.length * 240));
    window.setTimeout(() => setAudioPlaying(false), estMs);
  };

  const pickRandom = () => {
    if (quotes.length <= 1) return;
    let next = Math.floor(Math.random() * quotes.length);
    if (next === safeIdx) next = (next + 1) % quotes.length;
    setIdx(next);
  };

  if (quotes.length === 0) {
    return (
      <div
        className="quotes-stage-root"
        style={{
          background: theme.bg,
          color: theme.text,
          minHeight: compact ? 280 : 420,
        }}
      >
        <div className="quotes-stage-empty">
          <div className="quotes-stage-mark">“</div>
          <div style={{ fontSize: 15, fontWeight: 500 }}>{tx('暂无语录内容', 'No quotes yet')}</div>
          {emptyAction}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`quotes-stage-root ${compact ? 'is-compact' : ''}`}
      style={{
        background: theme.bg,
        color: theme.text,
        ['--q-accent' as any]: theme.accent,
        ['--q-muted' as any]: theme.muted,
        ['--q-border' as any]: theme.border,
        ['--q-card-bg' as any]: theme.cardBg,
      }}
    >
      {imageUrl && (
        <div
          className="quotes-stage-backdrop"
          style={{ backgroundImage: `url("${imageUrl.replace(/"/g, '%22')}")` }}
          aria-hidden="true"
        />
      )}

      <div className="quotes-stage-overlay" />

      <div className="quotes-stage-inner">
        <header className="quotes-stage-head">
          <div>
            <div className="quotes-stage-title">{spec.title || tx('智者知明', 'Sage Quotes')}</div>
            {spec.subtitle && <div className="quotes-stage-subtitle">{spec.subtitle}</div>}
          </div>
          <div className="quotes-stage-counter mono">
            {String(safeIdx + 1).padStart(2, '0')} / {String(quotes.length).padStart(2, '0')}
          </div>
        </header>

        <article className="quotes-card" key={`${current.id}-${safeIdx}`}>
          {imageUrl && (
            <div className="quotes-card-media">
              <img src={imageUrl} alt={current.author || spec.title} />
            </div>
          )}
          <div className="quotes-card-body">
            <span className="quotes-glyph" aria-hidden="true">“</span>
            <blockquote className="quotes-text">{current.text}</blockquote>
            {(current.author || current.source) && (
              <div className="quotes-attribution">
                <span className="quotes-rule" />
                {current.author && <span className="quotes-author">{current.author}</span>}
                {current.author && current.source && <span className="quotes-dot">·</span>}
                {current.source && <span className="quotes-source">《{current.source}》</span>}
              </div>
            )}
            {current.note && <div className="quotes-note">{current.note}</div>}
            {current.tags && current.tags.length > 0 && (
              <div className="quotes-tags">
                {current.tags.map((t) => (
                  <span key={t} className="quotes-tag">{t}</span>
                ))}
              </div>
            )}
          </div>
        </article>

        <footer className="quotes-controls">
          <div className="quotes-controls-group">
            <button type="button" className="quotes-ctrl-btn" title={tx('上一条', 'Previous')} onClick={() => setIdx(safeIdx - 1)}>
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className={`quotes-ctrl-btn is-primary ${autoPlay ? 'is-active' : ''}`}
              title={autoPlay ? tx('暂停轮播', 'Pause Slideshow') : tx('自动轮播', 'Auto Play')}
              onClick={() => setAutoPlay((p) => !p)}
            >
              {autoPlay ? <Pause size={15} /> : <Play size={15} />}
              <span>{autoPlay ? tx('暂停', 'Pause') : tx('播放', 'Play')}</span>
            </button>
            <button type="button" className="quotes-ctrl-btn" title={tx('下一条', 'Next')} onClick={() => setIdx(safeIdx + 1)}>
              <ChevronRight size={16} />
            </button>
            <button type="button" className="quotes-ctrl-btn" title={tx('随机一条', 'Shuffle')} onClick={pickRandom}>
              <Shuffle size={15} />
            </button>
          </div>

          <div className="quotes-controls-group">
            <button
              type="button"
              className={`quotes-ctrl-btn ${audioPlaying ? 'is-active' : ''}`}
              title={audioUrl ? tx('播放语音', 'Play Audio') : tx('朗读语录', 'Read Aloud')}
              onClick={toggleVoice}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              <span>{audioUrl ? tx('语音', 'Audio') : tx('朗读', 'Speak')}</span>
            </button>
            {audioUrl && (
              <button
                type="button"
                className="quotes-ctrl-btn"
                title={muted ? tx('取消静音', 'Unmute') : tx('静音', 'Mute')}
                onClick={() => {
                  setMuted((m) => {
                    if (audioRef.current) audioRef.current.muted = !m;
                    return !m;
                  });
                }}
              >
                {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
            )}
          </div>
        </footer>

        {audioUrl && (
          <audio
            ref={audioRef}
            src={audioUrl}
            onEnded={() => setAudioPlaying(false)}
            onPause={() => setAudioPlaying(false)}
            style={{ display: 'none' }}
          />
        )}
      </div>
    </div>
  );
};
