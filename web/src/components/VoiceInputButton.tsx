import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, X } from 'lucide-react';
import { api, isAbortError, loadModelLibraryPrefs } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import {
  audioExtFromMime,
  blobToBase64,
  buildRecorderTranscribePayload,
  createLiveSpeechSession,
  formatRecorderDuration,
  getSpeechRecognitionCtor,
  LiveSpeechSession,
  loadRecorderSTTPrefs,
  pickSupportedAudioMime,
} from '../utils/recorderStore';
import { taskStatus } from '../utils/taskStatus';
import { useDialog } from './DialogContext';

export interface VoiceInputButtonProps {
  ownerKey?: string;
  disabled?: boolean;
  onTranscript: (text: string, meta: { engine: string; language?: string }) => void;
  className?: string;
  tipPos?: 'top' | 'bottom';
  tipAlign?: 'left' | 'center' | 'right';
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  ownerKey = 'guest',
  disabled = false,
  onTranscript,
  className = '',
  tipPos = 'top',
  tipAlign = 'left',
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();

  const [phase, setPhase] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [livePreview, setLivePreview] = useState('');

  const mrRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);
  const liveSessionRef = useRef<LiveSpeechSession | null>(null);
  const discardRef = useRef(false);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const taskIdRef = useRef<string>('');
  const mountedRef = useRef(true);

  const releaseCapture = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      liveSessionRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    streamRef.current = null;
    mrRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardRef.current = true;
      try {
        if (mrRef.current && mrRef.current.state !== 'inactive') {
          mrRef.current.stop();
        }
      } catch {
        // ignore
      }
      releaseCapture();
      abortCtrlRef.current?.abort();
      abortCtrlRef.current = null;
      if (taskIdRef.current) {
        taskStatus.remove(taskIdRef.current);
        taskIdRef.current = '';
      }
    };
  }, [releaseCapture]);

  const transcribeCaptured = useCallback(
    async (blob: Blob, liveFallback: string) => {
      const prefs = loadRecorderSTTPrefs();
      const uid = ownerKey === 'guest' ? '' : ownerKey;
      const profiles = loadModelLibraryPrefs(null, uid).filter(
        (p) => p && (p.base_url || p.id === 'official'),
      );
      const profile =
        (prefs.profileId ? profiles.find((p) => p.id === prefs.profileId) : undefined) ||
        profiles[0] ||
        null;

      const mimeType = blob.type || 'audio/webm';
      const canCallCloud = Boolean(
        profile &&
          (profile.id === 'official' ||
            (profile.base_url && profile.api_key && !profile.api_key.includes('****'))),
      );

      // In offline portable mode without a Whisper-compatible endpoint, deliver live SpeechRecognition text directly
      if (IS_PORTABLE_EDITION && !canCallCloud) {
        if (liveFallback) {
          onTranscript(liveFallback, { engine: 'browser-speech', language: prefs.language });
          dialog.toast(tx('已填入实时语音识别文本', 'Voice text inserted'), 'success');
        } else {
          dialog.toast(
            tx(
              '离线版语音转文字需在模型库配置 Whisper 兼容接口，或使用支持实时语音识别的浏览器',
              'Configure a Whisper-compatible endpoint in Model Library, or use a browser with SpeechRecognition.',
            ),
            'error',
          );
        }
        if (mountedRef.current) {
          setPhase('idle');
          setElapsed(0);
          setLivePreview('');
        }
        return;
      }

      if (blob.size === 0) {
        if (liveFallback) {
          onTranscript(liveFallback, { engine: 'browser-speech', language: prefs.language });
        }
        if (mountedRef.current) {
          setPhase('idle');
          setElapsed(0);
          setLivePreview('');
        }
        return;
      }

      const ctrl = new AbortController();
      abortCtrlRef.current = ctrl;
      if (mountedRef.current) setPhase('transcribing');

      const tid = taskStatus.start({
        title: tx('语音转文字', 'Voice to text'),
        detail: tx('正在调用旁听者转写服务…', 'Transcribing via Bystander STT…'),
        onCancel: () => {
          ctrl.abort();
        },
      });
      taskIdRef.current = tid;

      try {
        const audioBase64 = await blobToBase64(blob);
        if (ctrl.signal.aborted) {
          throw new DOMException('已取消语音转写', 'AbortError');
        }
        const payload = buildRecorderTranscribePayload({
          engine: IS_PORTABLE_EDITION ? 'cloud' : prefs.engine,
          language: prefs.language,
          modelSize: prefs.modelSize,
          profile,
          audioBase64,
          filename: `voice_input_${Date.now()}${audioExtFromMime(mimeType)}`,
          mimeType,
        });
        const res = await api.recorderTranscribe(payload, ctrl.signal);
        const text = (res.text || '').trim() || liveFallback;
        if (taskIdRef.current === tid) {
          taskStatus.finish(tid, text ? tx(`转写完成 · ${res.engine}`, `Transcribed · ${res.engine}`) : tx('未识别到有效语音', 'No speech detected'));
          taskIdRef.current = '';
        }
        if (text) {
          onTranscript(text, { engine: res.text?.trim() ? res.engine : 'browser-speech', language: res.language });
        } else {
          dialog.toast(tx('未识别到清晰语音，请重试', 'No clear speech detected'), 'info');
        }
      } catch (err: any) {
        const aborted = ctrl.signal.aborted || isAbortError(err);
        if (aborted) {
          if (taskIdRef.current === tid) {
            taskStatus.cancel(tid, tx('已取消语音转写', 'Transcription canceled'));
            taskIdRef.current = '';
          }
        } else if (liveFallback) {
          if (taskIdRef.current === tid) {
            taskStatus.finish(tid, tx('已使用浏览器实时识别回退', 'Used live speech fallback'));
            taskIdRef.current = '';
          }
          onTranscript(liveFallback, { engine: 'browser-speech', language: prefs.language });
          dialog.toast(tx('服务端转写暂不可用，已填入浏览器实时识别文本', 'Server STT unavailable; inserted live caption text'), 'info');
        } else {
          const msg = err?.message || tx('语音转文字失败', 'Voice transcription failed');
          if (taskIdRef.current === tid) {
            taskStatus.fail(tid, msg);
            taskIdRef.current = '';
          }
          dialog.toast(msg, 'error');
        }
      } finally {
        if (abortCtrlRef.current === ctrl) abortCtrlRef.current = null;
        if (mountedRef.current) {
          setPhase('idle');
          setElapsed(0);
          setLivePreview('');
        }
      }
    },
    [dialog, onTranscript, ownerKey, tx],
  );

  const startRecording = async () => {
    if (disabled || phase !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      dialog.toast(tx('当前环境不支持麦克风录音', 'Microphone recording unavailable here'), 'error');
      return;
    }
    try {
      const prefs = loadRecorderSTTPrefs();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      chunksRef.current = [];
      discardRef.current = false;
      setLivePreview('');

      const mimePref = pickSupportedAudioMime();
      const mr = mimePref ? new MediaRecorder(stream, { mimeType: mimePref }) : new MediaRecorder(stream);
      mrRef.current = mr;

      const liveSession = getSpeechRecognitionCtor()
        ? createLiveSpeechSession({
            lang: prefs.language,
            getElapsedSec: () => (Date.now() - startTsRef.current) / 1000,
            shouldRestart: () => Boolean(mrRef.current && mrRef.current.state === 'recording'),
            onText: (txt) => {
              if (mountedRef.current) setLivePreview(txt);
            },
          })
        : null;
      liveSessionRef.current = liveSession;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const shouldDiscard = discardRef.current;
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const fallbackText = liveSessionRef.current?.getFinalText() || liveSessionRef.current?.getDisplayText() || '';
        liveSessionRef.current = null;
        chunksRef.current = [];
        releaseCapture();
        if (shouldDiscard || !mountedRef.current) {
          if (mountedRef.current) {
            setPhase('idle');
            setElapsed(0);
            setLivePreview('');
          }
          return;
        }
        void transcribeCaptured(blob, fallbackText);
      };

      mr.start(300);
      startTsRef.current = Date.now();
      setElapsed(0);
      setPhase('recording');
      timerRef.current = window.setInterval(() => {
        if (mrRef.current?.state === 'recording') {
          setElapsed(Math.max(0, (Date.now() - startTsRef.current) / 1000));
        }
      }, 200);
      liveSession?.start();
    } catch (e: any) {
      releaseCapture();
      dialog.toast(e?.message || tx('无法访问麦克风，请检查权限', 'Microphone permission denied'), 'error');
    }
  };

  const stopAndTranscribe = () => {
    discardRef.current = false;
    try {
      liveSessionRef.current?.stop();
    } catch {
      // ignore
    }
    const mr = mrRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    } else {
      releaseCapture();
      setPhase('idle');
    }
  };

  const cancelRecording = () => {
    discardRef.current = true;
    try {
      liveSessionRef.current?.stop();
    } catch {
      // ignore
    }
    const mr = mrRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    } else {
      releaseCapture();
      setPhase('idle');
      setElapsed(0);
      setLivePreview('');
    }
  };

  const cancelTranscribing = () => {
    abortCtrlRef.current?.abort();
  };

  if (phase === 'recording') {
    return (
      <div className={`voice-input-pill ${className}`.trim()} role="group" aria-label={tx('正在语音输入', 'Voice recording')}>
        <span className="voice-input-dot" aria-hidden="true" />
        <span className="voice-input-timer mono">{formatRecorderDuration(elapsed)}</span>
        {livePreview && <span className="voice-input-preview" title={livePreview}>{livePreview.slice(-24)}</span>}
        <button
          type="button"
          className="voice-input-action is-confirm"
          onClick={stopAndTranscribe}
          title={tx('结束并转文字', 'Stop & transcribe')}
          aria-label={tx('结束并转文字', 'Stop & transcribe')}
        >
          <Check size={13} />
        </button>
        <button
          type="button"
          className="voice-input-action is-cancel"
          onClick={cancelRecording}
          title={tx('取消录音', 'Cancel recording')}
          aria-label={tx('取消录音', 'Cancel recording')}
        >
          <X size={13} />
        </button>
      </div>
    );
  }

  if (phase === 'transcribing') {
    return (
      <button
        type="button"
        className={`btn btn-sm voice-input-busy ${className}`.trim()}
        onClick={cancelTranscribing}
        title={tx('正在转写语音，点击取消', 'Transcribing audio — click to cancel')}
        aria-label={tx('取消语音转写', 'Cancel transcription')}
      >
        <Loader2 size={13} className="spin" />
        <span>{tx('转写中', 'STT…')}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`btn btn-sm icon-tip-btn ${className}`.trim()}
      disabled={disabled}
      data-tip={tx('语音输入', 'Voice')}
      data-tip-pos={tipPos}
      data-tip-align={tipAlign}
      aria-label={tx('语音输入', 'Voice input')}
      onClick={() => void startRecording()}
    >
      <Mic size={14} />
    </button>
  );
};
