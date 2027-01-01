import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatChinaDate, formatChinaTime } from '../utils/chinaTime';
import {
  Download,
  Ear,
  FilePlus,
  FileText,
  Languages,
  Loader2,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api, isAbortError, loadModelLibraryPrefs, saveBlobToDevice } from '../api';
import { LLMModelInfo } from '../types';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import {
  BYSTANDER_REPLY_STYLES,
  BYSTANDER_SPEED_MODES,
  BYSTANDER_TARGET_LANGS,
  BystanderAudioSource,
  BystanderReplyStyle,
  BystanderSpeedMode,
  BystanderSubtitleLine,
  getSpeakerColorStyle,
  loadBystanderSettings,
  resolveSpeakerDisplayName,
  saveBystanderSettings,
  setBystanderActions,
  updateBystanderState,
} from '../utils/bystanderBus';
import {
  acquireBystanderStream,
  computeLocalAgreementPrefix,
  computeRMS,
  concatFloat32,
  detectLikelyQuestion,
  downsampleTo16k,
  encodePCMToWavBlob,
  formatBystanderTranscriptMarkdown,
  isSameLanguage,
  normalizeSentence,
  splitCompletedTurnText,
} from '../utils/bystanderEngine';
import {
  audioExtFromMime,
  blobToBase64,
  buildRecorderTranscribePayload,
  createLiveSpeechSession,
  formatRecorderBytes,
  formatRecorderDuration,
  formatRecorderMarkdown,
  formatRecorderSrt,
  getSpeechRecognitionCtor,
  idbDeleteRecorderItem,
  idbGetRecorderBlob,
  idbListRecorderItems,
  idbSaveRecorderItem,
  LiveSpeechSession,
  loadRecorderSTTPrefs,
  pickSupportedAudioMime,
  RECORDER_LANG_OPTIONS,
  RecorderItem,
  RecorderSegment,
  RecorderSTTEngineMode,
  RecorderSTTStatus,
  saveRecorderSTTPrefs,
} from '../utils/recorderStore';
import { taskStatus } from '../utils/taskStatus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';

export interface RecorderWorkbenchProps {
  ownerKey?: string;
  onInsertToDoc?: (markdown: string) => void;
  onCreateDocFromTool?: (title: string, markdown: string) => Promise<boolean | void> | boolean | void;
  onSendToAssistant?: (prompt: string) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function makeLocalId(): string {
  return 'rec_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export const RecorderWorkbenchPanel: React.FC<RecorderWorkbenchProps> = ({
  ownerKey = 'guest',
  onInsertToDoc,
  onCreateDocFromTool,
  onSendToAssistant,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();

  const [panelTab, setPanelTab] = useState<'bystander' | 'archive'>('bystander');
  const [items, setItems] = useState<RecorderItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [detailTab, setDetailTab] = useState<'transcript' | 'notes'>('transcript');
  const [saving, setSaving] = useState(false);

  // Bystander live listening state (NEVER auto-records; strictly opt-in)
  const initialBystPrefs = useMemo(() => loadBystanderSettings(), []);
  const [bystStatus, setBystStatus] = useState<'idle' | 'listening' | 'paused'>('idle');
  const [bystSource, setBystSource] = useState<BystanderAudioSource>(initialBystPrefs.audioSource);
  const [bystTargetLang, setBystTargetLang] = useState<string>(initialBystPrefs.targetLang);
  const [bystTranslateOn, setBystTranslateOn] = useState<boolean>(initialBystPrefs.enableTranslate);
  const [bystAutoAnswerOn, setBystAutoAnswerOn] = useState<boolean>(initialBystPrefs.enableAutoAnswer);
  const [bystDiarOn, setBystDiarOn] = useState<boolean>(initialBystPrefs.enableDiarization);
  const [bystSpeedMode, setBystSpeedMode] = useState<BystanderSpeedMode>(initialBystPrefs.speedMode);
  const [bystSpeakerNames, setBystSpeakerNames] = useState<Record<string, string>>(initialBystPrefs.speakerNames);
  const [editingSpkId, setEditingSpkId] = useState<string>('');
  const [editingSpkDraft, setEditingSpkDraft] = useState<string>('');
  const [bystReplyStyle, setBystReplyStyle] = useState<BystanderReplyStyle>(initialBystPrefs.replyStyle);
  const [bystSaveAudio, setBystSaveAudio] = useState<boolean>(initialBystPrefs.saveRecording);
  const [bystAudioEngineMode, setBystAudioEngineMode] = useState<'ai' | 'local'>(initialBystPrefs.audioEngineMode);
  const [bystAudioProfileId, setBystAudioProfileId] = useState<string>(initialBystPrefs.audioProfileId);
  const [bystAudioModel, setBystAudioModel] = useState<string>(initialBystPrefs.audioModel);
  const [bystLlmProfileId, setBystLlmProfileId] = useState<string>(initialBystPrefs.llmProfileId);
  const [bystAudioModels, setBystAudioModels] = useState<LLMModelInfo[]>([]);
  const [bystAudioModelsLoading, setBystAudioModelsLoading] = useState(false);
  const [bystAudioModelsErr, setBystAudioModelsErr] = useState('');
  const [bystLines, setBystLines] = useState<BystanderSubtitleLine[]>([]);
  const [bystActiveLine, setBystActiveLine] = useState<BystanderSubtitleLine | null>(null);
  const [bystElapsed, setBystElapsed] = useState(0);
  const [bystSpeaking, setBystSpeaking] = useState(false);
  const [bystErr, setBystErr] = useState('');
  const [bystLevel, setBystLevel] = useState(0);

  const bystSessionIdRef = useRef<string>('byst_' + Math.random().toString(36).slice(2, 10));
  const bystCleanupRef = useRef<(() => void) | null>(null);
  const bystAudioCtxRef = useRef<AudioContext | null>(null);
  const bystProcRef = useRef<ScriptProcessorNode | null>(null);
  const bystTimerRef = useRef<number | null>(null);
  const bystStartTsRef = useRef(0);
  const bystPausedRef = useRef(false);
  const bystActiveChunksRef = useRef<Float32Array[]>([]);
  const bystLastVoiceTsRef = useRef(0);
  const bystUtterStartTsRef = useRef(0);
  const bystLastChunkSentTsRef = useRef(0);
  const bystInFlightChunkRef = useRef(false);
  const bystCurLineRef = useRef<BystanderSubtitleLine | null>(null);
  const bystPrevHypRef = useRef('');
  const bystLinesRef = useRef<BystanderSubtitleLine[]>([]);
  const bystTrTimerRef = useRef<number | null>(null);
  const bystTrLastTextRef = useRef('');
  const bystAnsweredSetRef = useRef<Set<string>>(new Set());
  const bystOptRecorderRef = useRef<MediaRecorder | null>(null);
  const bystOptChunksRef = useRef<Blob[]>([]);
  const bystLiveSrRef = useRef<LiveSpeechSession | null>(null);
  const bystFeedEndRef = useRef<HTMLDivElement | null>(null);
  const bystRunningRef = useRef(false);
  const bystAbortRef = useRef<AbortController | null>(null);
  const bystTranslateOnRef = useRef(bystTranslateOn);
  const bystDiarOnRef = useRef(bystDiarOn);
  const bystTargetLangRef = useRef(bystTargetLang);
  const bystAutoAnswerOnRef = useRef(bystAutoAnswerOn);
  const bystSpeakerNamesRef = useRef(bystSpeakerNames);

  useEffect(() => {
    bystTranslateOnRef.current = bystTranslateOn;
    bystDiarOnRef.current = bystDiarOn;
    bystTargetLangRef.current = bystTargetLang;
    bystAutoAnswerOnRef.current = bystAutoAnswerOn;
    bystSpeakerNamesRef.current = bystSpeakerNames;
  }, [bystTranslateOn, bystDiarOn, bystTargetLang, bystAutoAnswerOn, bystSpeakerNames]);

  useEffect(() => {
    saveBystanderSettings({
      audioSource: bystSource,
      targetLang: bystTargetLang,
      enableTranslate: bystTranslateOn,
      enableAutoAnswer: bystAutoAnswerOn,
      enableDiarization: bystDiarOn,
      speedMode: bystSpeedMode,
      speakerNames: bystSpeakerNames,
      replyStyle: bystReplyStyle,
      saveRecording: bystSaveAudio,
      audioEngineMode: bystAudioEngineMode,
      audioProfileId: bystAudioProfileId,
      audioModel: bystAudioModel,
      llmProfileId: bystLlmProfileId,
    });
    updateBystanderState({
      targetLang: bystTargetLang,
      speakerNames: bystSpeakerNames,
    });
  }, [bystSource, bystTargetLang, bystTranslateOn, bystAutoAnswerOn, bystDiarOn, bystSpeedMode, bystSpeakerNames, bystReplyStyle, bystSaveAudio, bystAudioEngineMode, bystAudioProfileId, bystAudioModel, bystLlmProfileId]);

  useEffect(() => {
    bystLinesRef.current = bystLines;
  }, [bystLines]);

  // Audio playback
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string>('');
  const objectUrlRef = useRef<string>('');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDur, setAudioDur] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  // Recording state
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [liveCaptionsOn, setLiveCaptionsOn] = useState(true);
  const [liveDraftText, setLiveDraftText] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recStartTsRef = useRef<number>(0);
  const pausedAccumRef = useRef<number>(0);
  const pauseStartTsRef = useRef<number>(0);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const liveSessionRef = useRef<LiveSpeechSession | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // STT config & status (persisted so Assistant & Teaching voice input share the exact same settings)
  const initialSttPrefs = useMemo(() => loadRecorderSTTPrefs(), []);
  const [sttStatus, setSttStatus] = useState<RecorderSTTStatus | null>(null);
  const [sttEngine, setSttEngine] = useState<RecorderSTTEngineMode>(initialSttPrefs.engine);
  const [sttLang, setSttLang] = useState<string>(initialSttPrefs.language);
  const [sttModelSize, setSttModelSize] = useState<string>(initialSttPrefs.modelSize);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(initialSttPrefs.profileId);
  const [transcribing, setTranscribing] = useState(false);

  useEffect(() => {
    saveRecorderSTTPrefs({
      engine: sttEngine,
      language: sttLang,
      modelSize: sttModelSize,
      profileId: selectedProfileId,
    });
  }, [sttEngine, sttLang, sttModelSize, selectedProfileId]);

  // Tag editor
  const [tagInput, setTagInput] = useState('');
  const saveTimerRef = useRef<number | null>(null);

  const modelProfiles = useMemo(() => {
    const uid = ownerKey === 'guest' ? '' : ownerKey;
    return loadModelLibraryPrefs(null, uid).filter((p) => p && (p.base_url || p.id === 'official'));
  }, [ownerKey]);

  const speechAvailable = Boolean(getSpeechRecognitionCtor());

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = '';
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeObjectUrl();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      try {
        liveSessionRef.current?.stop();
      } catch {}
      try {
        transcribeAbortRef.current?.abort();
      } catch {}
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
      try {
        audioCtxRef.current?.close();
      } catch {}
    };
  }, [revokeObjectUrl]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      if (IS_PORTABLE_EDITION) {
        const list = await idbListRecorderItems();
        setItems(list);
        setSelectedId((prev) => (prev && list.some((x) => x.id === prev) ? prev : list[0]?.id || ''));
      } else {
        const [list, st] = await Promise.all([
          api.recorderListItems(),
          api.recorderGetSTTStatus().catch(() => null),
        ]);
        setItems(list);
        if (st) setSttStatus(st);
        setSelectedId((prev) => (prev && list.some((x) => x.id === prev) ? prev : list[0]?.id || ''));
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('加载录音记录失败', 'Failed to load recordings'), 'error');
    } finally {
      setLoading(false);
    }
  }, [dialog, tx]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, ownerKey]);

  const selected = useMemo(() => items.find((x) => x.id === selectedId) || null, [items, selectedId]);

  // Load playable audio URL whenever selection changes
  useEffect(() => {
    let cancelled = false;
    setPlaying(false);
    setCurrentTime(0);
    setAudioDur(selected?.duration_sec || 0);
    revokeObjectUrl();
    setAudioSrc('');
    if (!selected || !selected.has_audio) return;

    const loadAudio = async () => {
      try {
        if (IS_PORTABLE_EDITION) {
          const blob = await idbGetRecorderBlob(selected.id);
          if (!cancelled && blob) {
            const url = URL.createObjectURL(blob);
            objectUrlRef.current = url;
            setAudioSrc(url);
          }
        } else {
          const blob = await api.recorderFetchAudioBlob(selected.id);
          if (!cancelled && blob) {
            const url = URL.createObjectURL(blob);
            objectUrlRef.current = url;
            setAudioSrc(url);
          }
        }
      } catch {
        // Fallback silently; user can still edit transcript/notes
      }
    };
    void loadAudio();
    return () => {
      cancelled = true;
    };
  }, [selected?.id, selected?.has_audio, revokeObjectUrl]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, audioSrc]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (x) =>
        x.title.toLowerCase().includes(q) ||
        x.transcript.toLowerCase().includes(q) ||
        x.notes.toLowerCase().includes(q) ||
        x.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [items, query]);

  const persistPatch = useCallback(
    async (item: RecorderItem, patch: Partial<RecorderItem>) => {
      const next: RecorderItem = { ...item, ...patch, updated_at: new Date().toISOString() };
      setSaving(true);
      try {
        if (IS_PORTABLE_EDITION) {
          await idbSaveRecorderItem(next, null);
        } else {
          const saved = await api.recorderUpdateItem(item.id, patch);
          setItems((prev) => prev.map((x) => (x.id === item.id ? saved : x)));
        }
      } catch (e: any) {
        dialog.toast(e?.message || tx('保存失败', 'Save failed'), 'error');
      } finally {
        setSaving(false);
      }
    },
    [dialog, tx],
  );

  const patchSelected = useCallback(
    (patch: Partial<RecorderItem>, immediate = false) => {
      if (!selected) return;
      const updated: RecorderItem = { ...selected, ...patch, updated_at: new Date().toISOString() };
      setItems((prev) => prev.map((x) => (x.id === selected.id ? updated : x)));
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (immediate) {
        void persistPatch(selected, patch);
      } else {
        const snapshot = selected;
        saveTimerRef.current = window.setTimeout(() => {
          void persistPatch(snapshot, patch);
        }, 700);
      }
    },
    [selected, persistPatch],
  );

  const drawWaveform = useCallback(() => {
    const canvas = waveCanvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bufLen = analyser.frequencyBinCount;
    const data = new Uint8Array(bufLen);

    const render = () => {
      analyser.getByteFrequencyData(data);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const barCount = 44;
      const gap = 3;
      const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);
      for (let i = 0; i < barCount; i++) {
        const idx = Math.min(bufLen - 1, Math.floor((i / barCount) * bufLen * 0.65));
        const val = data[idx] / 255;
        const bh = Math.max(4, Math.round(val * (h - 8)));
        const x = i * (barW + gap);
        const y = (h - bh) / 2;
        ctx.fillStyle = recState === 'paused' ? 'rgba(148, 163, 184, 0.55)' : `rgba(37, 99, 235, ${0.35 + val * 0.6})`;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, bh, 2);
        ctx.fill();
      }
      rafRef.current = requestAnimationFrame(render);
    };
    rafRef.current = requestAnimationFrame(render);
  }, [recState]);

  const stopLiveSpeech = () => {
    try {
      liveSessionRef.current?.stop();
    } catch {}
  };

  const startLiveSpeech = () => {
    if (!liveCaptionsOn || !getSpeechRecognitionCtor()) return;
    if (!liveSessionRef.current) {
      liveSessionRef.current = createLiveSpeechSession({
        lang: sttLang,
        getElapsedSec: () => (Date.now() - recStartTsRef.current - pausedAccumRef.current) / 1000,
        shouldRestart: () => Boolean(mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording'),
        onText: (txt) => setLiveDraftText(txt),
      });
    }
    liveSessionRef.current.start();
  };

  const finalizeAndSaveBlob = useCallback(
    async (blob: Blob, title: string, durationSec: number, transcript = '', segments: RecorderSegment[] = []) => {
      const mimeType = blob.type || 'audio/webm';
      const nowIso = new Date().toISOString();
      const tid = taskStatus.start({
        title: tx('保存录音文件', 'Saving recording'),
        detail: title,
      });
      try {
        if (IS_PORTABLE_EDITION) {
          const item: RecorderItem = {
            id: makeLocalId(),
            title,
            mime_type: mimeType,
            size_bytes: blob.size,
            duration_sec: durationSec,
            language: sttLang,
            transcript,
            segments,
            notes: '',
            summary: '',
            tags: [],
            stt_engine: transcript ? 'browser-speech' : '',
            has_audio: true,
            created_at: nowIso,
            updated_at: nowIso,
          };
          await idbSaveRecorderItem(item, blob);
          setItems((prev) => [item, ...prev]);
          setSelectedId(item.id);
        } else {
          const saved = await api.recorderCreateItem({
            title,
            blob,
            filename: `${title}${audioExtFromMime(mimeType)}`,
            mimeType,
            durationSec,
            language: sttLang,
            transcript,
            segments,
            sttEngine: transcript ? 'browser-speech' : '',
          });
          setItems((prev) => [saved, ...prev]);
          setSelectedId(saved.id);
        }
        taskStatus.finish(tid, tx('录音已保存', 'Recording saved'));
        dialog.toast(tx('录音已保存', 'Recording saved'), 'success');
      } catch (e: any) {
        taskStatus.fail(tid, e?.message || tx('保存录音失败', 'Failed to save recording'));
        dialog.toast(e?.message || tx('保存录音失败', 'Failed to save recording'), 'error');
      }
    },
    [sttLang, tx, dialog],
  );

  const startRecording = async () => {
    if (recState !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      dialog.toast(tx('当前环境不支持麦克风录音', 'Microphone recording unavailable here'), 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      liveSessionRef.current = null;
      setLiveDraftText('');
      pausedAccumRef.current = 0;

      const mimePref = pickSupportedAudioMime();
      const mr = mimePref ? new MediaRecorder(stream, { mimeType: mimePref }) : new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const dur = Math.max(0.5, (Date.now() - recStartTsRef.current - pausedAccumRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const d = new Date();
        const title = `${tx('录音记录', 'Recording')} ${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const finalText = liveSessionRef.current?.getFinalText() || '';
        const finalSegs = liveSessionRef.current?.getSegments() || [];
        liveSessionRef.current = null;
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        try {
          audioCtxRef.current?.close();
        } catch {}
        audioCtxRef.current = null;
        analyserRef.current = null;
        if (blob.size > 0) {
          void finalizeAndSaveBlob(blob, title, dur, finalText, finalSegs);
        }
      };

      // AudioContext for live waveform visualization
      const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      if (AudioCtx) {
        const actx = new AudioCtx();
        const src = actx.createMediaStreamSource(stream);
        const analyser = actx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        audioCtxRef.current = actx;
        analyserRef.current = analyser;
      }

      mr.start(500);
      recStartTsRef.current = Date.now();
      setRecElapsed(0);
      setRecState('recording');
      timerRef.current = window.setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          setRecElapsed(Math.max(0, (Date.now() - recStartTsRef.current - pausedAccumRef.current) / 1000));
        }
      }, 200);
      startLiveSpeech();
      requestAnimationFrame(() => drawWaveform());
    } catch (e: any) {
      dialog.toast(e?.message || tx('无法访问麦克风，请检查权限', 'Microphone permission denied'), 'error');
    }
  };

  const togglePauseRecording = () => {
    const mr = mediaRecorderRef.current;
    if (!mr) return;
    if (mr.state === 'recording') {
      mr.pause();
      pauseStartTsRef.current = Date.now();
      setRecState('paused');
      stopLiveSpeech();
    } else if (mr.state === 'paused') {
      pausedAccumRef.current += Math.max(0, Date.now() - pauseStartTsRef.current);
      mr.resume();
      setRecState('recording');
      startLiveSpeech();
    }
  };

  const stopRecording = () => {
    stopLiveSpeech();
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    }
    mediaRecorderRef.current = null;
    setRecState('idle');
    setRecElapsed(0);
    setLiveDraftText('');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const baseName = file.name.replace(/\.[^.]+$/, '') || tx('导入音频', 'Imported Audio');
    let dur = 0;
    try {
      const tmpUrl = URL.createObjectURL(file);
      dur = await new Promise<number>((res) => {
        const a = new Audio();
        a.preload = 'metadata';
        a.onloadedmetadata = () => {
          const d = Number.isFinite(a.duration) ? a.duration : 0;
          URL.revokeObjectURL(tmpUrl);
          res(d);
        };
        a.onerror = () => {
          URL.revokeObjectURL(tmpUrl);
          res(0);
        };
        a.src = tmpUrl;
      });
    } catch {}
    await finalizeAndSaveBlob(file, baseName, dur);
  };

  const handleDelete = async (item: RecorderItem) => {
    const ok = await dialog.confirm({
      title: tx('删除录音记录', 'Delete Recording'),
      message: tx(`确定删除录音「${item.title}」及其转写内容吗？`, `Delete recording "${item.title}" and its transcript?`),
      danger: true,
    });
    if (!ok) return;
    try {
      if (IS_PORTABLE_EDITION) {
        await idbDeleteRecorderItem(item.id);
      } else {
        await api.recorderDeleteItem(item.id);
      }
      setItems((prev) => {
        const next = prev.filter((x) => x.id !== item.id);
        if (selectedId === item.id) setSelectedId(next[0]?.id || '');
        return next;
      });
      dialog.toast(tx('已删除', 'Deleted'), 'success');
    } catch (e: any) {
      dialog.toast(e?.message || tx('删除失败', 'Delete failed'), 'error');
    }
  };

  const handleTranscribe = async () => {
    if (!selected || transcribing) return;
    if (!selected.has_audio) {
      dialog.toast(tx('该记录没有关联音频文件', 'No audio file attached'), 'error');
      return;
    }
    setTranscribing(true);
    const ctrl = new AbortController();
    transcribeAbortRef.current = ctrl;
    const tid = taskStatus.start({
      title: tx('语音转文字', 'Transcribing audio'),
      detail: selected.title,
      onCancel: () => ctrl.abort(),
    });
    try {
      const prof = selectedProfileId ? modelProfiles.find((p) => p.id === selectedProfileId) : modelProfiles[0];
      let audioBase64: string | undefined;
      let filename: string | undefined;
      let mimeType: string | undefined;
      if (IS_PORTABLE_EDITION) {
        const blob = await idbGetRecorderBlob(selected.id);
        if (!blob) throw new Error(tx('未找到本地音频文件', 'Local audio blob missing'));
        if (!prof?.base_url || !prof?.api_key) {
          throw new Error(tx('离线版语音转写需在模型库配置支持 Whisper 的接口地址与密钥，或在录音时开启「实时字幕」', 'Configure a Whisper-compatible endpoint in Model Library, or enable Live Captions while recording.'));
        }
        audioBase64 = await blobToBase64(blob);
        filename = `${selected.title}${audioExtFromMime(selected.mime_type)}`;
        mimeType = selected.mime_type;
      }
      const payload = buildRecorderTranscribePayload({
        engine: IS_PORTABLE_EDITION ? 'cloud' : sttEngine,
        language: sttLang,
        modelSize: sttModelSize,
        profile: prof || null,
        itemId: IS_PORTABLE_EDITION ? undefined : selected.id,
        audioBase64,
        filename,
        mimeType,
      });

      const res = await api.recorderTranscribe(payload, ctrl.signal);
      const nextPatch: Partial<RecorderItem> = {
        transcript: res.text,
        segments: res.segments || [],
        stt_engine: res.engine,
        language: res.language || selected.language,
        duration_sec: selected.duration_sec > 0 ? selected.duration_sec : res.duration || 0,
      };
      setItems((prev) => prev.map((x) => (x.id === selected.id ? { ...x, ...nextPatch } : x)));
      if (IS_PORTABLE_EDITION) {
        await idbSaveRecorderItem({ ...selected, ...nextPatch, updated_at: new Date().toISOString() }, null);
      }
      setDetailTab('transcript');
      taskStatus.finish(tid, tx(`转写完成 · ${res.engine}`, `Transcribed · ${res.engine}`));
      dialog.toast(tx(`转写完成（${res.engine}）`, `Transcribed (${res.engine})`), 'success');
    } catch (e: any) {
      if (ctrl.signal.aborted || isAbortError(e)) {
        taskStatus.cancel(tid, tx('已取消语音转写', 'Transcription canceled'));
      } else {
        taskStatus.fail(tid, e?.message || tx('语音转写失败', 'Transcription failed'));
        dialog.toast(e?.message || tx('语音转写失败', 'Transcription failed'), 'error');
      }
    } finally {
      if (transcribeAbortRef.current === ctrl) transcribeAbortRef.current = null;
      setTranscribing(false);
    }
  };

  const handleSeek = (sec: number) => {
    const a = audioElRef.current;
    if (!a) return;
    a.currentTime = Math.max(0, sec);
    void a.play().catch(() => {});
  };

  const handleTogglePlay = () => {
    const a = audioElRef.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => {});
    else a.pause();
  };

  const handleExport = async (kind: 'md' | 'srt' | 'txt' | 'audio') => {
    if (!selected) return;
    const base = (selected.title || 'recording').replace(/[\\/:*?"<>|]+/g, '_');
    try {
      if (kind === 'audio') {
        const blob = IS_PORTABLE_EDITION
          ? await idbGetRecorderBlob(selected.id)
          : await api.recorderFetchAudioBlob(selected.id);
        if (!blob) throw new Error(tx('无可用音频文件', 'No audio file available'));
        await saveBlobToDevice(blob, `${base}${audioExtFromMime(selected.mime_type)}`);
      } else if (kind === 'md') {
        const content = formatRecorderMarkdown(selected);
        await saveBlobToDevice(new Blob([content], { type: 'text/markdown;charset=utf-8' }), `${base}.md`);
      } else if (kind === 'srt') {
        const content = formatRecorderSrt(selected);
        await saveBlobToDevice(new Blob([content], { type: 'text/plain;charset=utf-8' }), `${base}.srt`);
      } else {
        await saveBlobToDevice(new Blob([selected.transcript || ''], { type: 'text/plain;charset=utf-8' }), `${base}.txt`);
      }
      dialog.toast(tx('已导出', 'Exported'), 'success');
    } catch (e: any) {
      dialog.toast(e?.message || tx('导出失败', 'Export failed'), 'error');
    }
  };

  const handleSaveToKB = async () => {
    if (!selected || !onCreateDocFromTool) return;
    const md = formatRecorderMarkdown(selected);
    const ok = await onCreateDocFromTool(selected.title || tx('录音纪要', 'Recording Notes'), md);
    if (ok !== false) dialog.toast(tx('已保存到知识库', 'Saved to Knowledge Base'), 'success');
  };

  const handleSummarizeWithAI = () => {
    if (!selected || !onSendToAssistant) return;
    const text = selected.transcript || selected.notes;
    if (!text.trim()) {
      dialog.toast(tx('请先完成转写或填写笔记', 'Transcribe or write notes first'), 'error');
      return;
    }
    const prompt = tx(
      `请将以下录音「${selected.title}」整理为结构清晰的会议/学习纪要，包含核心结论、关键要点、待办行动项（含责任人与时间节点，如原文提及）：\n\n${text}`,
      `Please organize the following transcript of "${selected.title}" into structured meeting/study minutes with key conclusions, bullet takeaways, and action items:\n\n${text}`,
    );
    onSendToAssistant(prompt);
  };

  const handleAddTag = () => {
    if (!selected) return;
    const t = tagInput.trim().replace(/^#+/, '');
    setTagInput('');
    if (!t || selected.tags.includes(t)) return;
    patchSelected({ tags: [...selected.tags, t] }, true);
  };

  const activeAudioProf = useMemo(() => {
    if (!modelProfiles.length) return null;
    return modelProfiles.find((p) => p.id === bystAudioProfileId) || modelProfiles[0];
  }, [modelProfiles, bystAudioProfileId]);

  const fetchAudioModelsFromApi = useCallback(
    async (prof: typeof activeAudioProf, resetIfMissing = false) => {
      if (!prof) {
        setBystAudioModels([]);
        setBystAudioModelsErr('');
        return;
      }
      setBystAudioModelsLoading(true);
      setBystAudioModelsErr('');
      try {
        const sendKey = prof.api_key && !prof.api_key.includes('****') ? prof.api_key : '';
        const list = await api.fetchModels(prof.base_url || '', sendKey, prof.id);
        // Sort audio/omni/whisper/asr-capable models to the top
        const isAudioLike = (m: LLMModelInfo) =>
          (m.capabilities || []).includes('音频') ||
          /omni|audio|asr|whisper|paraformer|sensevoice|speech|transcrib|tts/i.test(m.id);
        const sorted = [...list].sort((a, b) => {
          const am = isAudioLike(a) ? 0 : 1;
          const bm = isAudioLike(b) ? 0 : 1;
          if (am !== bm) return am - bm;
          return a.id.localeCompare(b.id);
        });
        setBystAudioModels(sorted);
        if (resetIfMissing && sorted.length > 0) {
          setBystAudioModel((prev) => {
            if (prev && sorted.some((m) => m.id === prev)) return prev;
            if (prof.model && sorted.some((m) => m.id === prof.model && isAudioLike(m))) return prof.model;
            const firstAudio = sorted.find(isAudioLike);
            if (firstAudio) return firstAudio.id;
            if (prof.model && sorted.some((m) => m.id === prof.model)) return prof.model;
            return sorted[0].id;
          });
        }
      } catch (e: any) {
        setBystAudioModels([]);
        setBystAudioModelsErr(e?.message || tx('无法从该接口获取模型列表', 'Failed to load models from API'));
      } finally {
        setBystAudioModelsLoading(false);
      }
    },
    [tx],
  );

  useEffect(() => {
    if (panelTab !== 'bystander') return;
    if (!IS_PORTABLE_EDITION && bystAudioEngineMode !== 'ai') return;
    if (!activeAudioProf) {
      setBystAudioModels([]);
      return;
    }
    void fetchAudioModelsFromApi(activeAudioProf, true);
  }, [panelTab, bystAudioEngineMode, activeAudioProf?.id, activeAudioProf?.base_url, fetchAudioModelsFromApi]);

  const getSelectedBystLLM = useCallback(() => {
    const prof =
      (bystLlmProfileId ? modelProfiles.find((p) => p.id === bystLlmProfileId) : undefined) ||
      modelProfiles[0];
    if (!prof) return undefined;
    if (prof.id === 'official') return { profile_id: 'official' };
    return {
      profile_id: prof.id,
      provider: prof.provider || undefined,
      base_url: prof.base_url,
      api_key: prof.api_key && !prof.api_key.includes('****') ? prof.api_key : undefined,
      model: prof.model,
    };
  }, [bystLlmProfileId, modelProfiles]);

  const clearLineTranslation = useCallback((lineId: string) => {
    if (bystCurLineRef.current && bystCurLineRef.current.id === lineId) {
      if (bystCurLineRef.current.translatedText) {
        const updated = { ...bystCurLineRef.current, translatedText: '' };
        bystCurLineRef.current = updated;
        setBystActiveLine(updated);
        updateBystanderState({ activeLine: updated });
      }
      return;
    }
    setBystLines((prev) => {
      const target = prev.find((l) => l.id === lineId);
      if (!target || !target.translatedText) return prev;
      const next = prev.map((l) => (l.id === lineId ? { ...l, translatedText: '' } : l));
      bystLinesRef.current = next;
      updateBystanderState({ lines: next });
      return next;
    });
  }, []);

  const requestLineTranslate = useCallback(
    async (lineId: string, sourceText: string, isFinal: boolean, detectedAsrLang?: string) => {
      const clean = normalizeSentence(sourceText);
      if (!bystTranslateOnRef.current || clean.length < 2) return;
      // 0ms client-side same-language check: never translate identical languages!
      if (isSameLanguage(clean, bystTargetLangRef.current, detectedAsrLang, sttLang)) {
        clearLineTranslation(lineId);
        return;
      }
      if (!isFinal && clean === bystTrLastTextRef.current) return;
      bystTrLastTextRef.current = clean;
      try {
        const ctxLines = bystLinesRef.current.slice(-4).map((l) => l.sourceText);
        const res = await api.bystanderAssist(
          {
            mode: 'translate',
            text: clean,
            source_lang: detectedAsrLang || sttLang,
            target_lang: bystTargetLangRef.current,
            context_lines: ctxLines,
            llm: getSelectedBystLLM(),
          },
          bystAbortRef.current?.signal,
        );
        if (res?.skipped_same_lang) {
          clearLineTranslation(lineId);
          return;
        }
        const tr = (res?.translation || '').trim();
        if (!tr || tr === clean) {
          clearLineTranslation(lineId);
          return;
        }
        if (bystCurLineRef.current && bystCurLineRef.current.id === lineId) {
          const updated = { ...bystCurLineRef.current, translatedText: tr };
          bystCurLineRef.current = updated;
          setBystActiveLine(updated);
          updateBystanderState({ activeLine: updated });
        } else {
          setBystLines((prev) => {
            const next = prev.map((l) => (l.id === lineId ? { ...l, translatedText: tr } : l));
            bystLinesRef.current = next;
            updateBystanderState({ lines: next });
            return next;
          });
        }
      } catch {
        // Silent during rapid mid-speech translation so captions never stall
      }
    },
    [sttLang, getSelectedBystLLM, clearLineTranslation],
  );

  const requestLineAnswer = useCallback(
    async (targetLine: BystanderSubtitleLine, force = false) => {
      const q = normalizeSentence(targetLine.sourceText);
      if (q.length < 4) return;
      const dedupKey = q.toLowerCase().slice(0, 80);
      if (!force && bystAnsweredSetRef.current.has(dedupKey)) return;
      if (!force) bystAnsweredSetRef.current.add(dedupKey);

      const patchLine = (val: boolean, patch?: Partial<BystanderSubtitleLine>, clearActiveAns = false) => {
        setBystLines((prev) => {
          const exists = prev.some((l) => l.id === targetLine.id);
          const next = exists
            ? prev.map((l) => (l.id === targetLine.id ? { ...l, aiLoading: val, ...patch } : l))
            : [...prev, { ...targetLine, aiLoading: val, ...patch }];
          bystLinesRef.current = next;
          const ansLine = next.find((l) => l.id === targetLine.id) || null;
          updateBystanderState({
            lines: next,
            activeAnswerLine: clearActiveAns
              ? null
              : ansLine && (ansLine.aiLoading || ansLine.aiAnswer)
                ? ansLine
                : undefined,
          });
          return next;
        });
      };

      patchLine(true, { isQuestion: true, aiAnswer: '', aiPoints: [], aiError: '' });
      try {
        const ctxLines = bystLinesRef.current.slice(-6).map((l) => {
          const r = resolveSpeakerDisplayName(l.speakerId, l.speakerLabel, bystSpeakerNamesRef.current);
          return r ? `${r}: ${l.sourceText}` : l.sourceText;
        });
        const res = await api.bystanderAssistStream(
          {
            text: q,
            target_lang: bystTargetLangRef.current,
            context_lines: ctxLines,
            reply_style: bystReplyStyle,
            force,
            llm: getSelectedBystLLM(),
          },
          (accumText) => {
            patchLine(true, { isQuestion: true, aiAnswer: accumText, aiError: '' });
          },
          bystAbortRef.current?.signal,
        );
        if (res?.is_question && res.answer) {
          patchLine(false, {
            isQuestion: true,
            aiAnswer: res.answer,
            aiPoints: [],
          });
        } else {
          patchLine(false, { isQuestion: false, aiAnswer: '' }, true);
        }
      } catch (e: any) {
        if (!isAbortError(e)) {
          patchLine(false, { aiError: e?.message || tx('AI 回答失败', 'AI answer failed') }, true);
        }
      }
    },
    [bystReplyStyle, getSelectedBystLLM, tx],
  );

  const finalizeLineAndAssist = useCallback(
    (finalized: BystanderSubtitleLine) => {
      setBystLines((prev) => {
        const next = [...prev.slice(-119), finalized];
        bystLinesRef.current = next;
        updateBystanderState({ lines: next });
        return next;
      });
      // Fire final translation (if needed) and streaming AI Q&A concurrently!
      if (bystTranslateOnRef.current) {
        void requestLineTranslate(finalized.id, finalized.sourceText, true, finalized.detectedLang);
      }
      if (bystAutoAnswerOnRef.current && detectLikelyQuestion(finalized.sourceText)) {
        void requestLineAnswer(finalized, false);
      }
    },
    [requestLineTranslate, requestLineAnswer],
  );

  const commitActiveUtterance = useCallback(() => {
    const cur = bystCurLineRef.current;
    bystActiveChunksRef.current = [];
    bystUtterStartTsRef.current = 0;
    bystPrevHypRef.current = '';
    bystTrLastTextRef.current = '';
    if (bystTrTimerRef.current) {
      window.clearTimeout(bystTrTimerRef.current);
      bystTrTimerRef.current = null;
    }
    if (!cur || !cur.sourceText.trim()) {
      bystCurLineRef.current = null;
      setBystActiveLine(null);
      updateBystanderState({ activeLine: null, isSpeaking: false });
      return;
    }
    const finalized: BystanderSubtitleLine = { ...cur, isFinal: true };
    bystCurLineRef.current = null;
    setBystActiveLine(null);
    updateBystanderState({ activeLine: null, isSpeaking: false });
    finalizeLineAndAssist(finalized);
  }, [finalizeLineAndAssist]);

  const trimActiveChunksToLatest = useCallback((maxSamples: number) => {
    const list = bystActiveChunksRef.current;
    let total = 0;
    for (const c of list) total += c.length;
    while (total > maxSamples && list.length > 1) {
      const removed = list.shift();
      if (removed) total -= removed.length;
    }
  }, []);

  const commitSpeakerRename = useCallback((speakerId: string, rawName: string) => {
    const trimmed = rawName.trim().slice(0, 24);
    setEditingSpkId('');
    setEditingSpkDraft('');
    if (!speakerId) return;
    setBystSpeakerNames((prev) => {
      const next = { ...prev };
      if (trimmed) next[speakerId] = trimmed;
      else delete next[speakerId];
      return next;
    });
  }, []);

  const stopBystander = useCallback(() => {
    bystRunningRef.current = false;
    bystPausedRef.current = false;
    if (bystTimerRef.current) {
      window.clearInterval(bystTimerRef.current);
      bystTimerRef.current = null;
    }
    if (bystTrTimerRef.current) {
      window.clearTimeout(bystTrTimerRef.current);
      bystTrTimerRef.current = null;
    }
    commitActiveUtterance();
    try {
      bystLiveSrRef.current?.stop();
    } catch {}
    bystLiveSrRef.current = null;
    try {
      bystAbortRef.current?.abort();
    } catch {}
    bystAbortRef.current = null;
    try {
      if (bystOptRecorderRef.current && bystOptRecorderRef.current.state !== 'inactive') {
        bystOptRecorderRef.current.stop();
      }
    } catch {}
    bystOptRecorderRef.current = null;
    try {
      bystProcRef.current?.disconnect();
    } catch {}
    bystProcRef.current = null;
    try {
      bystAudioCtxRef.current?.close();
    } catch {}
    bystAudioCtxRef.current = null;
    try {
      bystCleanupRef.current?.();
    } catch {}
    bystCleanupRef.current = null;
    setBystStatus('idle');
    setBystSpeaking(false);
    setBystLevel(0);
    updateBystanderState({ status: 'idle', isSpeaking: false });
  }, [commitActiveUtterance]);

  const togglePauseBystander = useCallback(() => {
    if (!bystRunningRef.current) return;
    const nextPaused = !bystPausedRef.current;
    bystPausedRef.current = nextPaused;
    if (nextPaused) {
      commitActiveUtterance();
      setBystStatus('paused');
      setBystSpeaking(false);
      updateBystanderState({ status: 'paused', isSpeaking: false });
    } else {
      setBystStatus('listening');
      updateBystanderState({ status: 'listening' });
    }
  }, [commitActiveUtterance]);

  const startBystander = useCallback(async () => {
    if (bystRunningRef.current) return;
    setBystErr('');
    bystAbortRef.current = new AbortController();
    try {
      const bundle = await acquireBystanderStream(bystSource);
      bystCleanupRef.current = bundle.cleanup;
      bystRunningRef.current = true;
      bystPausedRef.current = false;
      bystStartTsRef.current = Date.now();
      bystActiveChunksRef.current = [];
      bystUtterStartTsRef.current = 0;
      bystLastVoiceTsRef.current = 0;
      bystLastChunkSentTsRef.current = 0;
      bystCurLineRef.current = null;
      bystPrevHypRef.current = '';
      bystTrLastTextRef.current = '';
      bystOptChunksRef.current = [];
      bystAnsweredSetRef.current.clear();
      const newSessionId = 'byst_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      bystSessionIdRef.current = newSessionId;
      void api.recorderSpeakerReset(newSessionId);

      // Optional recording ONLY when user explicitly enabled the switch
      if (bystSaveAudio && typeof MediaRecorder !== 'undefined') {
        try {
          const mimePref = pickSupportedAudioMime();
          const mr = mimePref ? new MediaRecorder(bundle.stream, { mimeType: mimePref }) : new MediaRecorder(bundle.stream);
          bystOptRecorderRef.current = mr;
          mr.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) bystOptChunksRef.current.push(ev.data);
          };
          mr.onstop = () => {
            const dur = Math.max(0.5, (Date.now() - bystStartTsRef.current) / 1000);
            const blob = new Blob(bystOptChunksRef.current, { type: mr.mimeType || 'audio/webm' });
            bystOptChunksRef.current = [];
            if (blob.size > 0) {
              const d = new Date();
              const title = `${tx('旁听存档', 'Bystander')} ${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              const textJoin = bystLinesRef.current.map((l) => l.sourceText).join('\n');
              void finalizeAndSaveBlob(blob, title, dur, textJoin, []);
            }
          };
          mr.start(1000);
        } catch {}
      }

      // If user chose microphone and browser SpeechRecognition is available, show zero-latency interim draft too
      if (bystSource === 'mic' && getSpeechRecognitionCtor()) {
        const sr = createLiveSpeechSession({
          lang: sttLang,
          getElapsedSec: () => (Date.now() - bystStartTsRef.current) / 1000,
          shouldRestart: () => bystRunningRef.current && !bystPausedRef.current,
          onText: (displayText) => {
            if (!bystRunningRef.current || bystPausedRef.current) return;
            const lastSeg = displayText.split('\n').pop()?.trim() || '';
            if (!lastSeg || bystInFlightChunkRef.current) return;
            if (!bystCurLineRef.current) {
              bystCurLineRef.current = {
                id: `bl_${Date.now().toString(36)}`,
                sourceText: lastSeg,
                translatedText: '',
                isFinal: false,
                timestamp: Date.now(),
              };
            } else {
              bystCurLineRef.current = { ...bystCurLineRef.current, sourceText: lastSeg };
            }
            const snap = bystCurLineRef.current;
            setBystActiveLine(snap);
            updateBystanderState({ activeLine: snap, isSpeaking: true });
            if (bystTranslateOnRef.current && !isSameLanguage(snap.sourceText, bystTargetLangRef.current, sttLang, sttLang)) {
              if (bystTrTimerRef.current) window.clearTimeout(bystTrTimerRef.current);
              bystTrTimerRef.current = window.setTimeout(() => {
                void requestLineTranslate(snap.id, snap.sourceText, false, sttLang);
              }, 320);
            }
          },
        });
        bystLiveSrRef.current = sr;
        sr.start();
      }

      // Low-latency Web Audio PCM rolling-chunk streamer (System Audio, Mic, and Mixed)
      const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      if (AudioCtx) {
        const actx = new AudioCtx();
        bystAudioCtxRef.current = actx;
        const srcNode = actx.createMediaStreamSource(bundle.stream);
        const proc = actx.createScriptProcessor(2048, 1, 1);
        bystProcRef.current = proc;
        const silenceGain = actx.createGain();
        silenceGain.gain.value = 0;
        srcNode.connect(proc);
        proc.connect(silenceGain);
        silenceGain.connect(actx.destination);

        const audioProf = activeAudioProf;
        const useCloudAI = IS_PORTABLE_EDITION || bystAudioEngineMode === 'ai';
        const speedSpec = BYSTANDER_SPEED_MODES.find((m) => m.value === bystSpeedMode) || BYSTANDER_SPEED_MODES[0];
        const chosenModel = speedSpec.modelSize;
        const MAX_ROLLING_SAMPLES = 16000 * 6; // Keep latest 6.0s for ultra-fast STT & tight payload
        const POLL_INTERVAL_MS = useCloudAI
          ? 1050
          : bystSpeedMode === 'fast'
            ? 680
            : bystSpeedMode === 'balanced'
              ? 880
              : 1150;

        proc.onaudioprocess = (ev) => {
          if (!bystRunningRef.current || bystPausedRef.current) return;
          const ch = ev.inputBuffer.getChannelData(0);
          const rms = computeRMS(ch);
          setBystLevel(Math.min(1, rms * 8));
          const now = Date.now();
          const hasVoice = rms >= 0.01;

          if (hasVoice) {
            if (bystUtterStartTsRef.current === 0) bystUtterStartTsRef.current = now;
            bystLastVoiceTsRef.current = now;
            bystActiveChunksRef.current.push(downsampleTo16k(ch, actx.sampleRate));
            trimActiveChunksToLatest(MAX_ROLLING_SAMPLES);
            setBystSpeaking(true);
            updateBystanderState({ isSpeaking: true });
          } else if (bystUtterStartTsRef.current > 0) {
            bystActiveChunksRef.current.push(downsampleTo16k(ch, actx.sampleRate));
            trimActiveChunksToLatest(MAX_ROLLING_SAMPLES);
          }

          if (bystUtterStartTsRef.current === 0) return;

          const silentMs = now - bystLastVoiceTsRef.current;
          const utterMs = now - bystUtterStartTsRef.current;
          let sampleCount = 0;
          for (const c of bystActiveChunksRef.current) sampleCount += c.length;

          const shouldSendPartial =
            !bystInFlightChunkRef.current &&
            now - bystLastChunkSentTsRef.current >= POLL_INTERVAL_MS &&
            sampleCount >= 4800; // ~0.3s+ audio
          const curTxt = (bystCurLineRef.current?.sourceText || '').trim();
          const endsWithPunct = /[。！？.!?]$/.test(curTxt);
          const shouldCommit =
            utterMs >= 7500 ||
            (endsWithPunct && silentMs >= 380 && utterMs >= 600) ||
            (silentMs >= 550 && utterMs >= 700);

          if (shouldSendPartial) {
            bystLastChunkSentTsRef.current = now;
            bystInFlightChunkRef.current = true;
            const pcm = concatFloat32(bystActiveChunksRef.current);
            const wav = encodePCMToWavBlob(pcm, 16000);
            void (async () => {
              try {
                const b64 = await blobToBase64(wav);
                const prevSpeakers = bystLinesRef.current
                  .slice(-6)
                  .filter((l) => l.speakerLabel && l.sourceText)
                  .map((l) => `${resolveSpeakerDisplayName(l.speakerId, l.speakerLabel, bystSpeakerNamesRef.current)}: ${l.sourceText.slice(0, 36)}`);
                const payload = buildRecorderTranscribePayload({
                  engine: useCloudAI ? 'ai' : 'local',
                  language: sttLang,
                  modelSize: chosenModel,
                  sessionId: bystSessionIdRef.current,
                  enableDiarization: bystDiarOnRef.current,
                  prevSpeakers: useCloudAI && bystDiarOnRef.current ? prevSpeakers : undefined,
                  modelOverride: useCloudAI ? bystAudioModel : undefined,
                  profile: useCloudAI ? audioProf || null : null,
                  audioBase64: b64,
                  filename: 'live_chunk.wav',
                  mimeType: 'audio/wav',
                });
                const res = await api.recorderLiveChunk(payload, bystAbortRef.current?.signal);
                const rawText = normalizeSentence(res?.text || '');
                if (!rawText || !bystRunningRef.current || bystPausedRef.current) return;

                if (res.diarization_engine) {
                  updateBystanderState({ diarizationEngine: res.diarization_engine });
                }

                const agreed = computeLocalAgreementPrefix(bystPrevHypRef.current, rawText);
                bystPrevHypRef.current = rawText;
                let display = rawText.length >= agreed.length ? rawText : agreed;
                const spkId = bystDiarOnRef.current ? (res.speaker_id || 'spk_1') : undefined;
                const spkLabel = bystDiarOnRef.current ? (res.speaker_label || '角色 1') : undefined;
                const spkColorIdx = bystDiarOnRef.current ? (res.speaker_color_idx ?? 0) : undefined;
                const asrLang = (res.language || '').trim() || undefined;

                const cur = bystCurLineRef.current;
                const speakerSwitched = Boolean(
                  bystDiarOnRef.current &&
                    cur &&
                    cur.sourceText.trim() &&
                    spkId &&
                    (res.speaker_changed || (cur.speakerId && cur.speakerId !== spkId)),
                );

                let nextLine: BystanderSubtitleLine;
                if (speakerSwitched && cur) {
                  const split = splitCompletedTurnText(display);
                  if (split) {
                    finalizeLineAndAssist({ ...cur, sourceText: split.head, isFinal: true });
                    display = split.tail;
                  } else {
                    finalizeLineAndAssist({ ...cur, isFinal: true });
                  }
                  trimActiveChunksToLatest(16000 * 2.0);
                  bystUtterStartTsRef.current = Date.now();
                  bystPrevHypRef.current = '';
                  bystTrLastTextRef.current = '';
                  nextLine = {
                    id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                    sourceText: display,
                    translatedText: '',
                    isFinal: false,
                    timestamp: Date.now(),
                    speakerId: spkId,
                    speakerLabel: spkLabel,
                    speakerColorIdx: spkColorIdx,
                    detectedLang: asrLang,
                  };
                } else {
                  const split = splitCompletedTurnText(display);
                  if (split && cur && !endsWithPunct) {
                    const doneLine: BystanderSubtitleLine = {
                      ...cur,
                      sourceText: split.head,
                      isFinal: true,
                      speakerId: cur.speakerId || spkId,
                      speakerLabel: cur.speakerLabel || spkLabel,
                      speakerColorIdx: cur.speakerColorIdx ?? spkColorIdx,
                      detectedLang: asrLang || cur.detectedLang,
                    };
                    finalizeLineAndAssist(doneLine);
                    trimActiveChunksToLatest(16000 * 2.2);
                    bystUtterStartTsRef.current = Date.now();
                    bystPrevHypRef.current = split.tail;
                    bystTrLastTextRef.current = '';
                    display = split.tail;
                    nextLine = {
                      id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                      sourceText: display,
                      translatedText: '',
                      isFinal: false,
                      timestamp: Date.now(),
                      speakerId: spkId,
                      speakerLabel: spkLabel,
                      speakerColorIdx: spkColorIdx,
                      detectedLang: asrLang,
                    };
                  } else {
                    nextLine = cur
                      ? {
                          ...cur,
                          sourceText: display,
                          isFinal: false,
                          speakerId: spkId || cur.speakerId,
                          speakerLabel: spkLabel || cur.speakerLabel,
                          speakerColorIdx: spkColorIdx ?? cur.speakerColorIdx,
                          detectedLang: asrLang || cur.detectedLang,
                        }
                      : {
                          id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                          sourceText: display,
                          translatedText: '',
                          isFinal: false,
                          timestamp: Date.now(),
                          speakerId: spkId,
                          speakerLabel: spkLabel,
                          speakerColorIdx: spkColorIdx,
                          detectedLang: asrLang,
                        };
                  }
                }

                bystCurLineRef.current = nextLine;
                setBystActiveLine(nextLine);
                updateBystanderState({ activeLine: nextLine, errorMsg: '' });

                if (bystTranslateOnRef.current && display !== bystTrLastTextRef.current) {
                  if (isSameLanguage(display, bystTargetLangRef.current, asrLang, sttLang)) {
                    clearLineTranslation(nextLine.id);
                  } else {
                    if (bystTrTimerRef.current) window.clearTimeout(bystTrTimerRef.current);
                    bystTrTimerRef.current = window.setTimeout(() => {
                      void requestLineTranslate(nextLine.id, display, false, asrLang);
                    }, 200);
                  }
                }
              } catch (e: any) {
                if (!isAbortError(e) && !bystLiveSrRef.current) {
                  const msg = e?.message || '';
                  if (msg) setBystErr(msg);
                }
              } finally {
                bystInFlightChunkRef.current = false;
              }
            })();
          }

          if (shouldCommit && !bystInFlightChunkRef.current) {
            commitActiveUtterance();
          }
        };
      }

      setBystStatus('listening');
      setBystElapsed(0);
      updateBystanderState({
        status: 'listening',
        source: bystSource,
        errorMsg: '',
        overlayVisible: true,
        recordingSaved: bystSaveAudio,
        targetLang: bystTargetLang,
        elapsedSec: 0,
      });

      bystTimerRef.current = window.setInterval(() => {
        if (!bystPausedRef.current) {
          const sec = Math.max(0, (Date.now() - bystStartTsRef.current) / 1000);
          setBystElapsed(sec);
          updateBystanderState({ elapsedSec: sec });
        }
      }, 500);
    } catch (e: any) {
      const msg = e?.message || tx('启动旁听失败，请检查音频权限', 'Failed to start Bystander');
      setBystErr(msg);
      dialog.toast(msg, 'error');
      stopBystander();
      updateBystanderState({ status: 'error', errorMsg: msg });
    }
  }, [
    bystSource,
    bystSaveAudio,
    bystTargetLang,
    bystSpeedMode,
    bystAudioEngineMode,
    activeAudioProf,
    bystAudioModel,
    sttLang,
    modelProfiles,
    finalizeAndSaveBlob,
    finalizeLineAndAssist,
    trimActiveChunksToLatest,
    clearLineTranslation,
    requestLineTranslate,
    commitActiveUtterance,
    stopBystander,
    tx,
    dialog,
  ]);

  useEffect(() => {
    setBystanderActions({
      pauseOrResume: togglePauseBystander,
      stop: stopBystander,
      askLine: (line) => void requestLineAnswer(line, true),
      clear: () => {
        setBystLines([]);
        bystLinesRef.current = [];
        updateBystanderState({ lines: [], activeLine: null, activeAnswerLine: null });
      },
    });
  }, [togglePauseBystander, stopBystander, requestLineAnswer]);

  useEffect(() => {
    return () => {
      if (bystRunningRef.current) stopBystander();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bystFeedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [bystLines.length, bystActiveLine?.sourceText, bystActiveLine?.translatedText]);

  const handleExportBystanderMD = async () => {
    const all = bystActiveLine ? [...bystLines, bystActiveLine] : bystLines;
    if (!all.length) {
      dialog.toast(tx('暂无可导出的旁听字幕', 'No captions to export'), 'warn');
      return;
    }
    const md = formatBystanderTranscriptMarkdown(all, tx('旁听者实时纪要', 'Bystander Live Notes'), bystSpeakerNames);
    await saveBlobToDevice(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `旁听纪要_${Date.now()}.md`);
    dialog.toast(tx('已导出 Markdown', 'Exported Markdown'), 'success');
  };

  const handleSaveBystanderToKB = async () => {
    if (!onCreateDocFromTool) return;
    const all = bystActiveLine ? [...bystLines, bystActiveLine] : bystLines;
    if (!all.length) {
      dialog.toast(tx('暂无可保存的旁听字幕', 'No captions to save'), 'warn');
      return;
    }
    const md = formatBystanderTranscriptMarkdown(all, tx('旁听者实时纪要', 'Bystander Live Notes'), bystSpeakerNames);
    const ok = await onCreateDocFromTool(`${tx('旁听纪要', 'Bystander')} ${formatChinaDate()}`, md);
    if (ok !== false) dialog.toast(tx('已存入知识库', 'Saved to Knowledge Base'), 'success');
  };

  return (
    <div className="byst-root">
      <div className="byst-mode-bar">
        <div className="byst-mode-tabs">
          <button
            type="button"
            className={`byst-mode-tab ${panelTab === 'bystander' ? 'is-active' : ''}`}
            onClick={() => setPanelTab('bystander')}
          >
            <Ear size={14} />
            <span>{tx('旁听模式', 'Live Bystander')}</span>
            {bystStatus === 'listening' && <span className="byst-dot is-live" />}
          </button>
          <button
            type="button"
            className={`byst-mode-tab ${panelTab === 'archive' ? 'is-active' : ''}`}
            onClick={() => setPanelTab('archive')}
          >
            <Mic size={14} />
            <span>{tx('录音存档', 'Recordings')}</span>
            <span className="badge mono" style={{ fontSize: 10 }}>{items.length}</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              updateBystanderState({ overlayVisible: true });
              window.dispatchEvent(new CustomEvent('logos-bystander-show-native'));
            }}
            title={tx('打开置顶可拖动悬浮字幕窗', 'Show draggable subtitle overlay')}
          >
            <Subtitles size={13} /> {tx('悬浮字幕', 'Overlay')}
          </button>
        </div>
      </div>

      {panelTab === 'bystander' ? (
        <div className="byst-studio">
          <aside className="byst-side">
            <div className="byst-card">
              <div className="byst-card-title">
                <span>{tx('音频输入源', 'Audio Source')}</span>
                <span className="mono">{formatRecorderDuration(bystElapsed)}</span>
              </div>
              <div className="byst-source-grid">
                <button
                  type="button"
                  disabled={bystStatus !== 'idle'}
                  className={`byst-source-btn ${bystSource === 'system' ? 'is-active' : ''}`}
                  onClick={() => setBystSource('system')}
                >
                  <MonitorSpeaker size={15} />
                  <span>{tx('系统声音', 'System')}</span>
                </button>
                <button
                  type="button"
                  disabled={bystStatus !== 'idle'}
                  className={`byst-source-btn ${bystSource === 'mic' ? 'is-active' : ''}`}
                  onClick={() => setBystSource('mic')}
                >
                  <Mic size={15} />
                  <span>{tx('麦克风', 'Mic')}</span>
                </button>
                <button
                  type="button"
                  disabled={bystStatus !== 'idle'}
                  className={`byst-source-btn ${bystSource === 'both' ? 'is-active' : ''}`}
                  onClick={() => setBystSource('both')}
                >
                  <Ear size={15} />
                  <span>{tx('系统+麦', 'Both')}</span>
                </button>
              </div>

              <div className="byst-wave-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                  <span className={`byst-dot ${bystStatus === 'listening' ? (bystSpeaking ? 'is-speaking' : 'is-live') : bystStatus === 'paused' ? 'is-paused' : ''}`} />
                  <span>
                    {bystStatus === 'listening'
                      ? bystSpeaking
                        ? tx('正在识别…', 'Speaking…')
                        : tx('聆听中', 'Listening')
                      : bystStatus === 'paused'
                        ? tx('已暂停', 'Paused')
                        : tx('待机 · 不主动录音', 'Idle · Opt-in')}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 2, height: 22 }}>
                  {Array.from({ length: 12 }).map((_, i) => {
                    const active = bystStatus === 'listening' && bystLevel * 12 > i * 0.7;
                    return (
                      <span
                        key={i}
                        style={{
                          width: 3,
                          height: active ? `${Math.min(20, 6 + Math.round(bystLevel * 18))}px` : '4px',
                          borderRadius: 2,
                          background: active ? 'var(--accent)' : 'var(--border)',
                          transition: 'height 80ms ease',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {bystStatus === 'idle' ? (
                  <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => void startBystander()}>
                    <Ear size={15} /> {tx('启动旁听', 'Start Bystander')}
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn" style={{ flex: 1 }} onClick={togglePauseBystander}>
                      {bystStatus === 'paused' ? <Play size={14} /> : <Pause size={14} />}
                      {bystStatus === 'paused' ? tx('继续', 'Resume') : tx('暂停', 'Pause')}
                    </button>
                    <button type="button" className="btn btn-danger" style={{ flex: 1 }} onClick={stopBystander}>
                      <Square size={13} /> {tx('停止', 'Stop')}
                    </button>
                  </>
                )}
              </div>
              {bystErr && <div style={{ fontSize: 12, color: 'var(--danger)', lineHeight: 1.5 }}>{bystErr}</div>}
            </div>

            <div className="byst-card">
              <div className="byst-card-title">{tx('实时功能', 'Live Features')}</div>
              <div className="byst-toggle-row">
                <span>{tx('音色区分多角色', 'Speaker Diarization')}</span>
                <button
                  type="button"
                  aria-pressed={bystDiarOn}
                  className={`byst-switch ${bystDiarOn ? 'is-on' : ''}`}
                  onClick={() => setBystDiarOn((v) => !v)}
                />
              </div>
              <div className="byst-toggle-row">
                <span>{tx('实时同传译文', 'Mid-speech Translation')}</span>
                <button
                  type="button"
                  aria-pressed={bystTranslateOn}
                  className={`byst-switch ${bystTranslateOn ? 'is-on' : ''}`}
                  onClick={() => setBystTranslateOn((v) => !v)}
                />
              </div>
              <div className="byst-toggle-row">
                <span>{tx('遇提问同步 AI 回答', 'Streaming AI Answer')}</span>
                <button
                  type="button"
                  aria-pressed={bystAutoAnswerOn}
                  className={`byst-switch ${bystAutoAnswerOn ? 'is-on' : ''}`}
                  onClick={() => setBystAutoAnswerOn((v) => !v)}
                />
              </div>
              <div className="byst-toggle-row">
                <span>{tx('同时录音存档（默认关）', 'Also Save Audio (off)')}</span>
                <button
                  type="button"
                  disabled={bystStatus !== 'idle'}
                  aria-pressed={bystSaveAudio}
                  className={`byst-switch ${bystSaveAudio ? 'is-on' : ''}`}
                  onClick={() => setBystSaveAudio((v) => !v)}
                />
              </div>

              <label className="byst-field">
                <span>{tx('译文 / 回答语言', 'Target Language')}</span>
                <CustomSelect
                  value={bystTargetLang}
                  onValueChange={(v) => setBystTargetLang(v)}
                  options={BYSTANDER_TARGET_LANGS.map((o) => ({ value: o.value, label: tx(o.zh, o.en) }))}
                />
              </label>

              <label className="byst-field">
                <span>{tx('AI 回答风格', 'Answer Style')}</span>
                <CustomSelect
                  value={bystReplyStyle}
                  onValueChange={(v) => setBystReplyStyle(v as BystanderReplyStyle)}
                  options={BYSTANDER_REPLY_STYLES.map((o) => ({ value: o.value, label: tx(o.zh, o.en) }))}
                />
              </label>
            </div>

            <div className="byst-card">
              <div className="byst-card-title">{tx('识别与双模型配置', 'Dual-AI Engine & Models')}</div>
              <label className="byst-field">
                <span>{tx('音频处理方式', 'Audio Processing')}</span>
                <CustomSelect
                  value={IS_PORTABLE_EDITION ? 'ai' : bystAudioEngineMode}
                  onValueChange={(v) => setBystAudioEngineMode(v === 'local' ? 'local' : 'ai')}
                  options={
                    IS_PORTABLE_EDITION
                      ? [{ value: 'ai', label: tx('AI 音频处理（转写 + 音色区分）', 'AI Audio (STT + Diarization)') }]
                      : [
                          { value: 'ai', label: tx('AI 音频处理（推荐 · 转写 + 音色区分）', 'AI Audio (STT + Diarization)') },
                          {
                            value: 'local',
                            label: sttStatus?.local_available
                              ? tx(`本地引擎 (${sttStatus.local_engine} + 声纹)`, `Local (${sttStatus.local_engine})`)
                              : tx('本地引擎（未安装）', 'Local (missing)'),
                          },
                        ]
                  }
                />
              </label>

              {(IS_PORTABLE_EDITION || bystAudioEngineMode === 'ai') ? (
                <>
                  <label className="byst-field">
                    <span>{tx('音频处理 AI（转写 / 音色区分）', 'Audio AI (STT & Speakers)')}</span>
                    {modelProfiles.length > 0 ? (
                      <CustomSelect
                        value={bystAudioProfileId || modelProfiles[0]?.id || ''}
                        onValueChange={(v) => setBystAudioProfileId(v)}
                        options={modelProfiles.map((p) => ({ value: p.id, label: p.name || p.model || p.id }))}
                      />
                    ) : (
                      <div className="byst-engine-pill">
                        {tx('请先在「设置 → 模型库」添加音频模型接口', 'Add an audio AI profile in Settings → Models')}
                      </div>
                    )}
                  </label>
                  <label className="byst-field">
                    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span>{tx('音频模型（从接口获取）', 'Audio Model (from API)')}</span>
                      {activeAudioProf && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '1px 6px', fontSize: 10.5, height: 20 }}
                          disabled={bystAudioModelsLoading}
                          onClick={() => void fetchAudioModelsFromApi(activeAudioProf, false)}
                          title={tx('从所选接口刷新可用模型列表', 'Refresh models from API')}
                        >
                          <RefreshCw size={10} className={bystAudioModelsLoading ? 'spin' : ''} />
                          {bystAudioModelsLoading ? tx('获取中', 'Loading') : tx('刷新', 'Refresh')}
                        </button>
                      )}
                    </span>
                    {bystAudioModels.length > 0 ? (
                      <CustomSelect
                        value={bystAudioModel || (bystAudioModels.some((m) => m.id === activeAudioProf?.model) ? activeAudioProf!.model : bystAudioModels[0].id)}
                        onValueChange={(v) => setBystAudioModel(v)}
                        options={bystAudioModels.map((m) => {
                          const isAudio =
                            (m.capabilities || []).includes('音频') ||
                            /omni|audio|asr|whisper|paraformer|sensevoice|speech|transcrib|tts/i.test(m.id);
                          return {
                            value: m.id,
                            label: isAudio ? `${m.id}（音频）` : m.id,
                          };
                        })}
                      />
                    ) : (
                      <input
                        className="input mono"
                        style={{ fontSize: 12 }}
                        value={bystAudioModel}
                        onChange={(e) => setBystAudioModel(e.target.value)}
                        placeholder={
                          bystAudioModelsLoading
                            ? tx('正在从接口读取模型列表…', 'Fetching models…')
                            : tx('手动输入模型名，或点击「刷新」获取', 'Enter model ID or click Refresh')
                        }
                      />
                    )}
                    {bystAudioModelsErr && (
                      <span style={{ fontSize: 11, color: 'var(--danger)', lineHeight: 1.4 }}>{bystAudioModelsErr}</span>
                    )}
                  </label>
                </>
              ) : (
                <label className="byst-field">
                  <span>{tx('本地识别档位', 'Local Latency / Model')}</span>
                  <CustomSelect
                    value={bystSpeedMode}
                    onValueChange={(v) => setBystSpeedMode(v as BystanderSpeedMode)}
                    options={BYSTANDER_SPEED_MODES.map((o) => ({ value: o.value, label: tx(o.zh, o.en) }))}
                  />
                </label>
              )}

              <label className="byst-field">
                <span>{tx('源语言', 'Source Language')}</span>
                <CustomSelect
                  value={sttLang}
                  onValueChange={(v) => setSttLang(v)}
                  options={RECORDER_LANG_OPTIONS.map((o) => ({ value: o.value, label: tx(o.zh, o.en) }))}
                />
              </label>

              <label className="byst-field">
                <span>{tx('翻译 / 回答 AI（语言模型）', 'Translation & QA AI (LLM)')}</span>
                {modelProfiles.length > 0 ? (
                  <CustomSelect
                    value={bystLlmProfileId || modelProfiles[0]?.id || ''}
                    onValueChange={(v) => setBystLlmProfileId(v)}
                    options={modelProfiles.map((p) => ({ value: p.id, label: p.name || p.model || p.id }))}
                  />
                ) : (
                  <div className="byst-engine-pill">
                    {tx('请先在「设置 → 模型库」添加语言模型', 'Add an LLM profile in Settings → Models')}
                  </div>
                )}
              </label>

              <div className="byst-engine-pill">
                {(IS_PORTABLE_EDITION || bystAudioEngineMode === 'ai')
                  ? tx('当前：音频 AI 与翻译/回答 AI 独立调用（Omni 多模态支持直接区分音色）', 'Dual-AI: Audio AI & LLM run independently')
                  : !IS_PORTABLE_EDITION && sttStatus?.diarization?.available
                    ? tx(`本地声纹：${sttStatus.diarization.engine}`, `Local Voiceprint: ${sttStatus.diarization.engine}`)
                    : tx('本地声纹：轻量化声学回退', 'Local Voiceprint: acoustic fallback')}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {onCreateDocFromTool && (
                <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => void handleSaveBystanderToKB()}>
                  <FilePlus size={13} /> {tx('存入知识库', 'Save to KB')}
                </button>
              )}
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => void handleExportBystanderMD()}>
                <Download size={13} /> {tx('导出 MD', 'Export MD')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setBystLines([]);
                  bystLinesRef.current = [];
                  setBystActiveLine(null);
                  bystAnsweredSetRef.current.clear();
                  void api.recorderSpeakerReset(bystSessionIdRef.current);
                  updateBystanderState({ lines: [], activeLine: null, activeAnswerLine: null });
                }}
              >
                {tx('清空', 'Clear')}
              </button>
            </div>
          </aside>

          <section className="byst-main">
            <div className="byst-feed">
              {bystLines.length === 0 && !bystActiveLine ? (
                <div className="byst-empty">
                  <Ear size={38} strokeWidth={1.5} style={{ color: 'var(--accent)' }} />
                  <h3>{tx('旁听者已就绪', 'Bystander Ready')}</h3>
                  <p>
                    {tx(
                      '不会自动开启麦克风或录音。点击左侧「启动旁听」并选择系统声音（会议/课程/视频），即可在悬浮字幕中实时显示转写、说话中途即出同传译文，并在遇到提问时自动生成 AI 回答。',
                      'Never records automatically. Click "Start Bystander" and select System Audio or Mic to stream live floating captions, mid-speech simultaneous translation, and automatic AI Q&A answers.',
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {bystLines.map((line) => {
                    const roleName = resolveSpeakerDisplayName(line.speakerId, line.speakerLabel, bystSpeakerNames);
                    const roleColor = getSpeakerColorStyle(line.speakerColorIdx);
                    return (
                    <article key={line.id} className="byst-line-card">
                      <div className="byst-line-top">
                        <div style={{ display: 'flex', gap: 7, alignItems: 'center', minWidth: 0 }}>
                          {roleName && line.speakerId && (
                            editingSpkId === line.speakerId ? (
                              <input
                                autoFocus
                                className="byst-spk-input"
                                value={editingSpkDraft}
                                maxLength={24}
                                onChange={(e) => setEditingSpkDraft(e.target.value)}
                                onBlur={() => commitSpeakerRename(line.speakerId!, editingSpkDraft)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitSpeakerRename(line.speakerId!, editingSpkDraft);
                                  else if (e.key === 'Escape') {
                                    setEditingSpkId('');
                                    setEditingSpkDraft('');
                                  }
                                }}
                              />
                            ) : (
                              <button
                                type="button"
                                className="byst-spk-badge"
                                title={tx('点击重命名角色', 'Click to rename speaker')}
                                style={{
                                  backgroundColor: roleColor.bg,
                                  borderColor: roleColor.border,
                                  color: roleColor.text,
                                }}
                                onClick={() => {
                                  setEditingSpkId(line.speakerId!);
                                  setEditingSpkDraft(roleName);
                                }}
                              >
                                <span className="byst-spk-dot" style={{ backgroundColor: roleColor.hex }} />
                                {roleName}
                              </button>
                            )
                          )}
                          <span className="mono">
                            {formatChinaTime(line.timestamp, { hour12: false })}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {line.isQuestion && <span className="badge badge-ok">{tx('提问', 'Question')}</span>}
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => void requestLineAnswer(line, true)}
                          >
                            <Sparkles size={11} /> {tx('问 AI', 'Ask AI')}
                          </button>
                        </div>
                      </div>
                      <div className="byst-line-src">{line.sourceText}</div>
                      {line.translatedText && line.translatedText !== line.sourceText && (
                        <div className="byst-line-tr">
                          <Languages size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                          {line.translatedText}
                        </div>
                      )}
                      {(line.aiLoading || line.aiAnswer || line.aiError) && (
                        <div className="byst-line-ans">
                          <div className="byst-line-ans-head">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              {line.aiLoading ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                              {line.aiLoading ? tx('AI 同步回答中', 'AI Streaming') : tx('AI 回答', 'AI Answer')}
                            </span>
                          </div>
                          {line.aiError ? (
                            <span style={{ color: 'var(--danger)' }}>{line.aiError}</span>
                          ) : line.aiAnswer ? (
                            <>
                              <div className="byst-line-ans-stream">
                                {line.aiAnswer}
                                {line.aiLoading && <span className="byst-cursor" />}
                              </div>
                              {!line.aiLoading && line.aiPoints && line.aiPoints.length > 0 && (
                                <ul>
                                  {line.aiPoints.map((pt, idx) => (
                                    <li key={idx}>{pt}</li>
                                  ))}
                                </ul>
                              )}
                            </>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>{tx('正在生成回答…', 'Generating answer...')}</span>
                          )}
                        </div>
                      )}
                    </article>
                    );
                  })}

                  {bystActiveLine && (() => {
                    const activeRole = resolveSpeakerDisplayName(bystActiveLine.speakerId, bystActiveLine.speakerLabel, bystSpeakerNames);
                    const activeColor = getSpeakerColorStyle(bystActiveLine.speakerColorIdx);
                    return (
                    <article className="byst-line-card is-partial">
                      <div className="byst-line-top">
                        <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                          {activeRole && (
                            <span
                              className="byst-spk-badge"
                              style={{
                                backgroundColor: activeColor.bg,
                                borderColor: activeColor.border,
                                color: activeColor.text,
                              }}
                            >
                              <span className="byst-spk-dot" style={{ backgroundColor: activeColor.hex }} />
                              {activeRole}
                            </span>
                          )}
                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                            {tx('正在说…', 'Speaking…')}
                          </span>
                        </div>
                      </div>
                      <div className="byst-line-src">
                        {bystActiveLine.sourceText}
                        <span className="byst-cursor" />
                      </div>
                      {bystActiveLine.translatedText && bystActiveLine.translatedText !== bystActiveLine.sourceText && (
                        <div className="byst-line-tr">
                          <Languages size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                          {bystActiveLine.translatedText}
                        </div>
                      )}
                    </article>
                    );
                  })()}
                  <div ref={bystFeedEndRef} />
                </>
              )}
            </div>
          </section>
        </div>
      ) : (
    <div className="rec-root">
      {/* Left column: recording studio & library list */}
      <aside className="rec-sidebar">
        <div className="rec-capture-card">
          <div className="rec-capture-head">
            <span className={`rec-status-dot${recState === 'recording' ? ' is-live' : recState === 'paused' ? ' is-paused' : ''}`} />
            <span className="rec-timer">{formatRecorderDuration(recElapsed)}</span>
            {speechAvailable && (
              <button
                type="button"
                className={`rec-chip-btn${liveCaptionsOn ? ' is-on' : ''}`}
                onClick={() => setLiveCaptionsOn((v) => !v)}
                disabled={recState !== 'idle'}
                title={tx('录音时使用浏览器实时字幕识别', 'Use live SpeechRecognition captions while recording')}
              >
                <Subtitles size={13} />
                <span>{tx('实时字幕', 'Live')}</span>
              </button>
            )}
          </div>

          <canvas ref={waveCanvasRef} className="rec-wave-canvas" width={260} height={46} />

          {recState !== 'idle' && liveDraftText && (
            <div className="rec-live-preview">{liveDraftText.slice(-180)}</div>
          )}

          <div className="rec-capture-actions">
            {recState === 'idle' ? (
              <>
                <button type="button" className="btn-primary rec-btn-record" onClick={() => void startRecording()}>
                  <Mic size={15} />
                  <span>{tx('开始录音', 'Record')}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost rec-btn-import"
                  onClick={() => fileInputRef.current?.click()}
                  title={tx('导入本地音频文件', 'Import audio file')}
                >
                  <Upload size={14} />
                  <span>{tx('导入', 'Import')}</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn-ghost rec-btn-half" onClick={togglePauseRecording}>
                  {recState === 'paused' ? <Play size={14} /> : <Pause size={14} />}
                  <span>{recState === 'paused' ? tx('继续', 'Resume') : tx('暂停', 'Pause')}</span>
                </button>
                <button type="button" className="btn-primary rec-btn-stop" onClick={stopRecording}>
                  <Square size={13} />
                  <span>{tx('停止并保存', 'Stop & Save')}</span>
                </button>
              </>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac,.aac"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportFile(e)}
          />
        </div>

        <div className="rec-search-box">
          <Search size={13} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tx('搜索录音标题或转写内容', 'Search recordings...')}
          />
        </div>

        <div className="rec-list">
          {loading ? (
            <div className="rec-empty-sm">
              <Loader2 size={16} className="spin" /> {tx('加载中...', 'Loading...')}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rec-empty-sm">{tx('暂无录音记录', 'No recordings yet')}</div>
          ) : (
            filteredItems.map((it) => (
              <button
                key={it.id}
                type="button"
                className={`rec-item-card${it.id === selectedId ? ' is-active' : ''}`}
                onClick={() => setSelectedId(it.id)}
              >
                <div className="rec-item-title">{it.title}</div>
                <div className="rec-item-meta">
                  <span>{formatRecorderDuration(it.duration_sec)}</span>
                  <span>{formatRecorderBytes(it.size_bytes)}</span>
                  {it.transcript.trim() && <span className="rec-badge-text">{tx('已转写', 'Text')}</span>}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Right column: playback, transcription & structured notes */}
      <section className="rec-main">
        {!selected ? (
          <div className="rec-placeholder">
            <Mic size={36} strokeWidth={1.4} />
            <div>{tx('开始录制或导入音频，即可保存回放并转为文字纪要', 'Record or import audio to store, replay, and transcribe')}</div>
          </div>
        ) : (
          <>
            <header className="rec-detail-header">
              <input
                className="rec-title-input"
                value={selected.title}
                onChange={(e) => patchSelected({ title: e.target.value })}
                placeholder={tx('录音标题', 'Recording title')}
              />
              <div className="rec-header-actions">
                {saving && <span className="rec-saving-pill">{tx('保存中…', 'Saving…')}</span>}
                <button
                  type="button"
                  className="btn-ghost rec-icon-btn is-danger"
                  onClick={() => void handleDelete(selected)}
                  title={tx('删除记录', 'Delete')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </header>

            <div className="rec-tags-row">
              {selected.tags.map((t) => (
                <span key={t} className="rec-tag-pill">
                  #{t}
                  <button
                    type="button"
                    onClick={() => patchSelected({ tags: selected.tags.filter((x) => x !== t) }, true)}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <div className="rec-tag-add">
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder={tx('+ 标签', '+ Tag')}
                />
                {tagInput.trim() && (
                  <button type="button" onClick={handleAddTag}>
                    <Plus size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Playback bar */}
            {selected.has_audio && (
              <div className="rec-player-bar">
                <button type="button" className="rec-play-btn" onClick={handleTogglePlay} disabled={!audioSrc}>
                  {playing ? <Pause size={15} /> : <Play size={15} />}
                </button>
                <div className="rec-player-track">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(audioDur, selected.duration_sec, 1)}
                    step={0.1}
                    value={Math.min(currentTime, Math.max(audioDur, selected.duration_sec, 1))}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCurrentTime(val);
                      if (audioElRef.current) audioElRef.current.currentTime = val;
                    }}
                  />
                  <div className="rec-player-times">
                    <span>{formatRecorderDuration(currentTime)}</span>
                    <span>{formatRecorderDuration(audioDur || selected.duration_sec)}</span>
                  </div>
                </div>
                <div className="rec-speed-wrap">
                  <CustomSelect
                    value={String(playbackRate)}
                    onValueChange={(v) => setPlaybackRate(Number(v) || 1)}
                    options={SPEED_OPTIONS.map((sp) => ({ value: String(sp), label: `${sp}×` }))}
                  />
                </div>
                <audio
                  ref={audioElRef}
                  src={audioSrc || undefined}
                  preload="metadata"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0) setAudioDur(d);
                  }}
                  style={{ display: 'none' }}
                />
              </div>
            )}

            {/* STT controls */}
            <div className="rec-stt-bar">
              <div className="rec-stt-selects">
                <CustomSelect
                  value={sttEngine}
                  onValueChange={(v) => setSttEngine(v as 'auto' | 'local' | 'cloud')}
                  options={
                    IS_PORTABLE_EDITION
                      ? [{ value: 'cloud', label: tx('云端 Whisper API', 'Cloud Whisper API') }]
                      : [
                          { value: 'auto', label: tx('自动引擎', 'Auto Engine') },
                          {
                            value: 'local',
                            label: sttStatus?.local_available
                              ? tx(`本地 ${sttStatus.local_engine}`, `Local ${sttStatus.local_engine}`)
                              : tx('本地引擎 (未安装)', 'Local (Not Installed)'),
                          },
                          { value: 'cloud', label: tx('云端 Whisper', 'Cloud Whisper') },
                        ]
                  }
                />
                <CustomSelect
                  value={sttLang}
                  onValueChange={(v) => setSttLang(v)}
                  options={RECORDER_LANG_OPTIONS.map((o) => ({ value: o.value, label: tx(o.zh, o.en) }))}
                />
                {sttEngine === 'local' && sttStatus?.models?.length ? (
                  <CustomSelect
                    value={sttModelSize}
                    onValueChange={(v) => setSttModelSize(v)}
                    options={sttStatus.models.map((m) => ({ value: m, label: m }))}
                  />
                ) : null}
                {(sttEngine === 'cloud' || sttEngine === 'auto') && modelProfiles.length > 0 && (
                  <CustomSelect
                    value={selectedProfileId || modelProfiles[0]?.id || ''}
                    onValueChange={(v) => setSelectedProfileId(v)}
                    options={modelProfiles.map((p) => ({ value: p.id, label: p.name || p.model || p.id }))}
                  />
                )}
              </div>
              <button
                type="button"
                className="btn-primary rec-btn-transcribe"
                disabled={transcribing || !selected.has_audio}
                onClick={() => void handleTranscribe()}
              >
                {transcribing ? <Loader2 size={14} className="spin" /> : <Wand2 size={14} />}
                <span>{transcribing ? tx('转写中...', 'Transcribing...') : tx('语音转文字', 'Transcribe')}</span>
              </button>
            </div>

            {!IS_PORTABLE_EDITION && sttStatus && !sttStatus.local_available && (
              <div className="rec-hint-line">
                {tx(
                  '本地引擎（faster-whisper / FunASR）暂未部署；可使用「云端 Whisper」或在录音时开启「实时字幕」',
                  'Local engine (faster-whisper / FunASR) not installed; use Cloud Whisper or Live Captions.',
                )}
              </div>
            )}

            {/* Transcript & notes tabs */}
            <div className="rec-tabs-row">
              <button
                type="button"
                className={`rec-tab-btn${detailTab === 'transcript' ? ' is-active' : ''}`}
                onClick={() => setDetailTab('transcript')}
              >
                <FileText size={13} />
                <span>{tx('转写文本', 'Transcript')}</span>
              </button>
              <button
                type="button"
                className={`rec-tab-btn${detailTab === 'notes' ? ' is-active' : ''}`}
                onClick={() => setDetailTab('notes')}
              >
                <FilePlus size={13} />
                <span>{tx('会议笔记', 'Notes')}</span>
              </button>
              {selected.stt_engine && <span className="rec-engine-tag">{selected.stt_engine}</span>}
            </div>

            <div className="rec-editor-body">
              {detailTab === 'transcript' ? (
                <div className="rec-transcript-split">
                  {selected.segments.length > 0 && (
                    <div className="rec-segments-list">
                      {selected.segments.map((seg, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="rec-seg-row"
                          onClick={() => handleSeek(seg.start)}
                        >
                          <span className="rec-seg-time">{formatRecorderDuration(seg.start)}</span>
                          <span className="rec-seg-text">{seg.text}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <textarea
                    className="rec-textarea"
                    value={selected.transcript}
                    onChange={(e) => patchSelected({ transcript: e.target.value })}
                    placeholder={tx('点击上方「语音转文字」自动生成，或在此手动编辑内容…', 'Click Transcribe above or type transcript here...')}
                  />
                </div>
              ) : (
                <textarea
                  className="rec-textarea"
                  value={selected.notes}
                  onChange={(e) => patchSelected({ notes: e.target.value })}
                  placeholder={tx('记录会议要点、决议与待办事项…', 'Write meeting notes, key decisions & action items...')}
                />
              )}
            </div>

            {/* Footer actions */}
            <footer className="rec-footer">
              <div className="rec-footer-group">
                {onCreateDocFromTool && (
                  <button type="button" className="btn-ghost" onClick={() => void handleSaveToKB()}>
                    <FilePlus size={13} />
                    <span>{tx('存入知识库', 'Save to KB')}</span>
                  </button>
                )}
                {onInsertToDoc && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      onInsertToDoc('\n\n' + formatRecorderMarkdown(selected));
                      dialog.toast(tx('已插入当前文档', 'Inserted into document'), 'success');
                    }}
                  >
                    <FileText size={13} />
                    <span>{tx('插入文档', 'Insert')}</span>
                  </button>
                )}
                {onSendToAssistant && (
                  <button type="button" className="btn-ghost" onClick={handleSummarizeWithAI}>
                    <Sparkles size={13} />
                    <span>{tx('AI 纪要', 'AI Summary')}</span>
                  </button>
                )}
              </div>
              <div className="rec-footer-group">
                <button type="button" className="btn-ghost" onClick={() => void handleExport('md')}>
                  <Download size={13} />
                  <span>MD</span>
                </button>
                <button type="button" className="btn-ghost" onClick={() => void handleExport('srt')}>
                  <Download size={13} />
                  <span>SRT</span>
                </button>
                <button type="button" className="btn-ghost" onClick={() => void handleExport('txt')}>
                  <Download size={13} />
                  <span>TXT</span>
                </button>
                {selected.has_audio && (
                  <button type="button" className="btn-ghost" onClick={() => void handleExport('audio')}>
                    <Download size={13} />
                    <span>{tx('音频', 'Audio')}</span>
                  </button>
                )}
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
      )}
    </div>
  );
};

export default RecorderWorkbenchPanel;
