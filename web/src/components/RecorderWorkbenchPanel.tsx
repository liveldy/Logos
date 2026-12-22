import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FilePlus,
  FileText,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api, loadModelLibraryPrefs, saveBlobToDevice } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import {
  audioExtFromMime,
  blobToBase64,
  formatRecorderBytes,
  formatRecorderDuration,
  formatRecorderMarkdown,
  formatRecorderSrt,
  idbDeleteRecorderItem,
  idbGetRecorderBlob,
  idbListRecorderItems,
  idbSaveRecorderItem,
  RecorderItem,
  RecorderSegment,
  RecorderSTTStatus,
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

const LANG_OPTIONS = [
  { value: 'auto', zh: '自动检测', en: 'Auto detect' },
  { value: 'zh', zh: '中文', en: 'Chinese' },
  { value: 'en', zh: 'English', en: 'English' },
  { value: 'ja', zh: '日本語', en: 'Japanese' },
  { value: 'ko', zh: '한국어', en: 'Korean' },
  { value: 'fr', zh: 'Français', en: 'French' },
  { value: 'de', zh: 'Deutsch', en: 'German' },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function makeLocalId(): string {
  return 'rec_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function getSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export const RecorderWorkbenchPanel: React.FC<RecorderWorkbenchProps> = ({
  ownerKey = 'guest',
  onInsertToDoc,
  onCreateDocFromTool,
  onSendToAssistant,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();

  const [items, setItems] = useState<RecorderItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [detailTab, setDetailTab] = useState<'transcript' | 'notes'>('transcript');
  const [saving, setSaving] = useState(false);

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
  const speechRecRef = useRef<any>(null);
  const liveFinalRef = useRef<string>('');
  const liveSegmentsRef = useRef<RecorderSegment[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // STT config & status
  const [sttStatus, setSttStatus] = useState<RecorderSTTStatus | null>(null);
  const [sttEngine, setSttEngine] = useState<'auto' | 'local' | 'cloud'>(IS_PORTABLE_EDITION ? 'cloud' : 'auto');
  const [sttLang, setSttLang] = useState<string>('auto');
  const [sttModelSize, setSttModelSize] = useState<string>('small');
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [transcribing, setTranscribing] = useState(false);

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
        speechRecRef.current?.stop();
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
      speechRecRef.current?.stop();
    } catch {}
    speechRecRef.current = null;
  };

  const startLiveSpeech = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !liveCaptionsOn) return;
    try {
      const sr = new Ctor();
      sr.continuous = true;
      sr.interimResults = true;
      sr.lang = sttLang === 'en' ? 'en-US' : sttLang === 'ja' ? 'ja-JP' : sttLang === 'ko' ? 'ko-KR' : 'zh-CN';
      sr.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const txt = String(res[0]?.transcript || '').trim();
          if (!txt) continue;
          if (res.isFinal) {
            const elapsedSec = Math.max(0, (Date.now() - recStartTsRef.current - pausedAccumRef.current) / 1000);
            liveFinalRef.current = liveFinalRef.current ? `${liveFinalRef.current}\n${txt}` : txt;
            liveSegmentsRef.current.push({
              start: Math.max(0, elapsedSec - Math.min(elapsedSec, 4)),
              end: elapsedSec,
              text: txt,
            });
          } else {
            interim += txt;
          }
        }
        setLiveDraftText((liveFinalRef.current + (interim ? `\n${interim}` : '')).trim());
      };
      sr.onerror = () => {};
      sr.onend = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          try {
            sr.start();
          } catch {}
        }
      };
      sr.start();
      speechRecRef.current = sr;
    } catch {
      // ignore unsupported browser speech recognition errors
    }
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
      liveFinalRef.current = '';
      liveSegmentsRef.current = [];
      setLiveDraftText('');
      pausedAccumRef.current = 0;

      const mimePref = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) =>
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
      );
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
        const finalText = liveFinalRef.current.trim();
        const finalSegs = [...liveSegmentsRef.current];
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
    const tid = taskStatus.start({
      title: tx('语音转文字', 'Transcribing audio'),
      detail: selected.title,
    });
    try {
      const prof = selectedProfileId ? modelProfiles.find((p) => p.id === selectedProfileId) : modelProfiles[0];
      const payload: Parameters<typeof api.recorderTranscribe>[0] = {
        engine: IS_PORTABLE_EDITION ? 'cloud' : sttEngine,
        language: sttLang,
        model_size: sttModelSize,
      };
      if (prof) {
        if (prof.id === 'official') {
          payload.profile_id = 'official';
        } else {
          payload.base_url = prof.base_url;
          if (prof.api_key && !prof.api_key.includes('****')) payload.api_key = prof.api_key;
          if (/whisper|audio|transcrib/i.test(prof.model || '')) payload.model = prof.model;
        }
      }
      if (IS_PORTABLE_EDITION) {
        const blob = await idbGetRecorderBlob(selected.id);
        if (!blob) throw new Error(tx('未找到本地音频文件', 'Local audio blob missing'));
        if (!payload.base_url || !payload.api_key) {
          throw new Error(tx('离线版语音转写需在模型库配置支持 Whisper 的接口地址与密钥，或在录音时开启「实时字幕」', 'Configure a Whisper-compatible endpoint in Model Library, or enable Live Captions while recording.'));
        }
        payload.audio_base64 = await blobToBase64(blob);
        payload.filename = `${selected.title}${audioExtFromMime(selected.mime_type)}`;
        payload.mime_type = selected.mime_type;
      } else {
        payload.item_id = selected.id;
      }

      const res = await api.recorderTranscribe(payload);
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
      taskStatus.fail(tid, e?.message || tx('语音转写失败', 'Transcription failed'));
      dialog.toast(e?.message || tx('语音转写失败', 'Transcription failed'), 'error');
    } finally {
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

  return (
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
                  options={LANG_OPTIONS.map((o) => ({ value: o.value, label: tx(o.zh, o.en) }))}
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
  );
};

export default RecorderWorkbenchPanel;
