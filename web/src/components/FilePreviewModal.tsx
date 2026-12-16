import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Eye,
  File,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  Music,
  PlusCircle,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, getAuthHeaders, handlePDFExportDelivery, resolveArtifactUrl, saveBlobToDevice } from '../api';
import { translateText, useI18n } from '../i18n';
import { LogosLockError, parseLockError } from '../services/localLock';
import type { LockDescriptor } from '../types';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';
import { PasswordModal } from './PasswordModal';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface FilePreviewTarget {
  filename: string;
  url?: string;
  scope?: 'uploads' | 'artifacts';
  relPath?: string;
  file?: File;
  mimeType?: string;
  sizeBytes?: number;
  exportPdfMeta?: { pdf_url: string; pdf_path?: string; filename?: string };
}

export const OPEN_FILE_PREVIEW_EVENT = 'logos-open-file-preview';

export function dispatchOpenFilePreview(target: FilePreviewTarget) {
  window.dispatchEvent(new CustomEvent<FilePreviewTarget>(OPEN_FILE_PREVIEW_EVENT, { detail: target }));
}

export function isPreviewableFileHref(href: string): boolean {
  const low = (href || '').trim().toLowerCase();
  if (!low || low.startsWith('#')) return false;
  if (
    low.includes('/artifacts/') ||
    low.includes('/api/auth/storage/download') ||
    low.includes('/api/share/items/')
  ) {
    return true;
  }
  const cleanPath = low.split('?')[0].split('#')[0];
  return /\.(pdf|docx?|pptx?|xlsx?|rtf|odt|md|markdown|txt|csv|json|log|ya?ml|xml|tex|py|go|tsx?|jsx?|css|html?|sh|sql|png|jpe?g|gif|webp|svg|bmp|ico|avif|mp3|wav|ogg|m4a|mp4|webm|mov)$/i.test(
    cleanPath,
  );
}

interface FilePreviewContextValue {
  openFilePreview: (target: FilePreviewTarget) => void;
  closeFilePreview: () => void;
}

const FilePreviewContext = createContext<FilePreviewContextValue | null>(null);

export function useFilePreview(): FilePreviewContextValue {
  const ctx = useContext(FilePreviewContext);
  if (!ctx) {
    return {
      openFilePreview: (target) => dispatchOpenFilePreview(target),
      closeFilePreview: () => {},
    };
  }
  return ctx;
}

type PreviewKind = 'pdf' | 'image' | 'markdown' | 'office' | 'text' | 'audio' | 'video' | 'binary';

function detectPreviewKind(filename: string, mimeType = ''): PreviewKind {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'].includes(ext) ||
    mime.startsWith('image/')
  ) {
    return 'image';
  }
  if (ext === 'md' || ext === 'markdown' || mime === 'text/markdown') return 'markdown';
  if (['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'rtf', 'odt'].includes(ext)) return 'office';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext) || mime.startsWith('audio/')) return 'audio';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext) || mime.startsWith('video/')) return 'video';
  if (
    [
      'txt', 'csv', 'json', 'log', 'yaml', 'yml', 'xml', 'tex', 'py', 'go', 'ts', 'tsx',
      'js', 'jsx', 'css', 'html', 'htm', 'sh', 'sql', 'ini', 'toml', 'conf', 'env',
    ].includes(ext) ||
    mime.startsWith('text/') ||
    mime === 'application/json'
  ) {
    return 'text';
  }
  return 'binary';
}

function formatPreviewBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error(translateText('读取文件失败', 'Failed to read file')));
    reader.readAsDataURL(file);
  });
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  onVisible?: (pageNumber: number) => void;
  registerRef?: (pageNumber: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  onVisible,
  registerRef,
}) => {
  const { tx } = useI18n();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inView, setInView] = useState(pageNumber <= 2);
  const [dim, setDim] = useState<{ w: number; h: number }>({ w: 680, h: 900 });

  useEffect(() => {
    registerRef?.(pageNumber, wrapRef.current);
    return () => registerRef?.(pageNumber, null);
  }, [pageNumber, registerRef]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const ent of entries) {
          if (ent.isIntersecting) {
            setInView(true);
            if (ent.intersectionRatio >= 0.35) {
              onVisible?.(pageNumber);
            }
          }
        }
      },
      { rootMargin: '320px 0px', threshold: [0.05, 0.35, 0.6] },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [pageNumber, onVisible]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        setDim({ w: Math.round(viewport.width), h: Math.round(viewport.height) });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, viewport }) as unknown as {
          cancel: () => void;
          promise: Promise<void>;
        };
        await renderTask.promise;
      } catch (e: any) {
        if (e?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error('PDF page render failed:', e);
        }
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {}
    };
  }, [pdfDoc, pageNumber, scale, inView]);

  return (
    <div
      ref={wrapRef}
      className="file-preview-page-card"
      style={{ minHeight: dim.h, width: dim.w, maxWidth: '100%' }}
    >
      <canvas ref={canvasRef} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />
      <span className="file-preview-page-badge">{tx('第 {{n}} 页', 'Page {{n}}', { n: pageNumber })}</span>
    </div>
  );
};

interface ProviderProps {
  theme: 'dark' | 'light';
  onCreateKBDoc?: (title: string, markdown: string) => void;
  children: React.ReactNode;
}

async function assertPreviewResponseOk(resp: Response, target: FilePreviewTarget, fallbackPrefix: string) {
  if (resp.ok) return;
  let errBody: any = null;
  try {
    errBody = await resp.json();
  } catch {}
  if (resp.status === 423 || errBody?.locked) {
    throw new LogosLockError(
      errBody?.error || translateText('资源已设置密码锁定，请先输入密码解锁', 'This resource is password-locked. Unlock it first.'),
      errBody?.lock || {
        target_type: 'vault',
        target_id: target.relPath || '',
        scope: target.scope || 'uploads',
        rel_path: target.relPath || '',
        title: target.filename,
        storage: 'cloud',
      },
    );
  }
  throw new Error(errBody?.error || `${fallbackPrefix} (HTTP ${resp.status})`);
}

export const FilePreviewProvider: React.FC<ProviderProps> = ({ theme, onCreateKBDoc, children }) => {
  const dialog = useDialog();
  const { tx } = useI18n();
  const [target, setTarget] = useState<FilePreviewTarget | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [lockedDesc, setLockedDesc] = useState<LockDescriptor | null>(null);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);

  // State per loaded file
  const [blobUrl, setBlobUrl] = useState('');
  const [blobRefObj, setBlobRefObj] = useState<Blob | null>(null);
  const [textContent, setTextContent] = useState('');
  const [markdownContent, setMarkdownContent] = useState('');
  const [showRawMd, setShowRawMd] = useState(false);
  const [truncated, setTruncated] = useState(false);

  // PDF viewer state
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(0);
  const [pdfCurrentPage, setPdfCurrentPage] = useState(1);
  const [pdfPageInput, setPdfPageInput] = useState('1');
  const [pdfScale, setPdfScale] = useState(1.2);
  const [imgScale, setImgScale] = useState(1);

  const stageRef = useRef<HTMLDivElement>(null);
  const pageRefsMap = useRef<Map<number, HTMLDivElement>>(new Map());
  const activePdfRef = useRef<PDFDocumentProxy | null>(null);

  const registerPageRef = useCallback((pNum: number, el: HTMLDivElement | null) => {
    if (el) pageRefsMap.current.set(pNum, el);
    else pageRefsMap.current.delete(pNum);
  }, []);

  const kind = useMemo<PreviewKind>(() => {
    if (!target) return 'binary';
    return detectPreviewKind(target.filename, target.mimeType);
  }, [target]);

  const closeFilePreview = useCallback(() => {
    setTarget(null);
  }, []);

  const openFilePreview = useCallback((next: FilePreviewTarget) => {
    setTarget(next);
  }, []);

  useEffect(() => {
    const onEvt = (e: Event) => {
      const ce = e as CustomEvent<FilePreviewTarget>;
      if (ce.detail && ce.detail.filename) {
        setTarget(ce.detail);
      }
    };
    window.addEventListener(OPEN_FILE_PREVIEW_EVENT, onEvt as EventListener);
    return () => window.removeEventListener(OPEN_FILE_PREVIEW_EVENT, onEvt as EventListener);
  }, []);

  useEffect(() => {
    setPdfPageInput(String(pdfCurrentPage));
  }, [pdfCurrentPage]);

  useEffect(() => {
    let cancelled = false;
    let localObjUrl = '';

    const cleanupPdf = () => {
      if (activePdfRef.current) {
        try {
          void activePdfRef.current.destroy();
        } catch {}
        activePdfRef.current = null;
      }
    };

    cleanupPdf();
    setPdfDoc(null);
    setPdfNumPages(0);
    setPdfCurrentPage(1);
    setPdfPageInput('1');
    setImgScale(1);
    setShowRawMd(false);
    setTextContent('');
    setMarkdownContent('');
    setTruncated(false);
    setBlobUrl('');
    setBlobRefObj(null);
    setErr('');
    setLockedDesc(null);

    if (!target) return () => {};

    const load = async () => {
      setLoading(true);
      try {
        const curKind = detectPreviewKind(target.filename, target.mimeType);

        if (curKind === 'office') {
          if (target.scope && target.relPath) {
            const res = await api.previewFile({
              scope: target.scope,
              path: target.relPath,
              filename: target.filename,
            });
            if (cancelled) return;
            setMarkdownContent(res.markdown || res.content || '');
            return;
          }
          if (target.url && resolveArtifactUrl(target.url).includes('/artifacts/')) {
            const res = await api.previewFile({
              artifact_url: target.url,
              filename: target.filename,
            });
            if (cancelled) return;
            setMarkdownContent(res.markdown || res.content || '');
            return;
          }
          if (target.file) {
            const b64 = await fileToBase64(target.file);
            const res = await api.previewFile({
              file_base64: b64,
              filename: target.filename,
            });
            if (cancelled) return;
            setMarkdownContent(res.markdown || res.content || '');
            return;
          }
          if (target.url) {
            const resp = await fetch(resolveArtifactUrl(target.url), { headers: getAuthHeaders() });
            await assertPreviewResponseOk(resp, target, translateText('加载文件失败', 'Failed to load file'));
            const b = await resp.blob();
            const f = new window.File([b], target.filename, { type: b.type });
            const b64 = await fileToBase64(f);
            const res = await api.previewFile({
              file_base64: b64,
              filename: target.filename,
            });
            if (cancelled) return;
            setMarkdownContent(res.markdown || res.content || '');
            return;
          }
          throw new Error(translateText('缺少文件来源，无法预览', 'Missing file source for preview'));
        }

        let loadedBlob: Blob | null = null;
        if (target.file) {
          loadedBlob = target.file;
        } else if (target.url) {
          const fullUrl = target.url.startsWith('blob:') || target.url.startsWith('data:')
            ? target.url
            : resolveArtifactUrl(target.url);
          const resp = await fetch(fullUrl, {
            headers: fullUrl.startsWith('blob:') || fullUrl.startsWith('data:') ? undefined : getAuthHeaders(),
          });
          await assertPreviewResponseOk(resp, target, translateText('读取文件失败', 'Failed to read file'));
          loadedBlob = await resp.blob();
        } else {
          throw new Error(translateText('缺少可用文件地址', 'Missing available file URL'));
        }

        if (cancelled) return;
        setBlobRefObj(loadedBlob);

        if (curKind === 'pdf') {
          const buf = await loadedBlob.arrayBuffer();
          if (cancelled) return;
          const task = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
          const doc = await task.promise;
          if (cancelled) {
            void doc.destroy();
            return;
          }
          activePdfRef.current = doc;
          setPdfDoc(doc);
          setPdfNumPages(doc.numPages);
          setPdfCurrentPage(1);

          // Fit first page cleanly into modal width
          try {
            const firstPage = await doc.getPage(1);
            const vp = firstPage.getViewport({ scale: 1 });
            const containerW = Math.max(320, Math.min(860, (stageRef.current?.clientWidth || window.innerWidth * 0.85) - 48));
            const autoScale = Math.min(1.65, Math.max(0.65, Number((containerW / vp.width).toFixed(2))));
            if (!cancelled) setPdfScale(autoScale);
          } catch {
            if (!cancelled) setPdfScale(1.15);
          }
          return;
        }

        if (curKind === 'image' || curKind === 'audio' || curKind === 'video') {
          localObjUrl = URL.createObjectURL(loadedBlob);
          setBlobUrl(localObjUrl);
          return;
        }

        if (curKind === 'markdown' || curKind === 'text') {
          const maxBytes = 2 * 1024 * 1024;
          const slice = loadedBlob.size > maxBytes ? loadedBlob.slice(0, maxBytes) : loadedBlob;
          if (loadedBlob.size > maxBytes) setTruncated(true);
          let raw = await slice.text();
          if (cancelled) return;
          if (curKind === 'markdown') {
            setMarkdownContent(raw);
          } else {
            if (target.filename.toLowerCase().endsWith('.json')) {
              try {
                raw = JSON.stringify(JSON.parse(raw), null, 2);
              } catch {}
            }
            setTextContent(raw);
          }
          return;
        }
      } catch (e: any) {
        if (!cancelled) {
          const lock = parseLockError(e, 'cloud');
          if (lock) {
            setLockedDesc(lock);
            setPwdModalOpen(true);
            setErr(e?.message || translateText('该文件已设置密码锁定，请先输入密码解锁', 'This file is password-locked. Unlock it first.'));
          } else {
            setErr(e?.message || translateText('文件预览加载失败', 'Failed to load file preview'));
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      cleanupPdf();
      if (localObjUrl) URL.revokeObjectURL(localObjUrl);
    };
  }, [target, reloadSeq]);

  const jumpToPage = (pageNum: number) => {
    if (pdfNumPages <= 0) return;
    const clamped = Math.min(pdfNumPages, Math.max(1, pageNum));
    setPdfCurrentPage(clamped);
    const el = pageRefsMap.current.get(clamped);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFitPdfWidth = async () => {
    if (!pdfDoc || !stageRef.current) return;
    try {
      const page = await pdfDoc.getPage(pdfCurrentPage || 1);
      const vp = page.getViewport({ scale: 1 });
      const availW = Math.max(280, stageRef.current.clientWidth - 48);
      setPdfScale(Math.min(2.2, Math.max(0.5, Number((availW / vp.width).toFixed(2)))));
    } catch {}
  };

  const handleDownload = async () => {
    if (!target) return;
    try {
      if (target.exportPdfMeta) {
        const note = await handlePDFExportDelivery(target.exportPdfMeta);
        dialog.toast(note, 'success');
        return;
      }
      if (blobRefObj) {
        const saved = await saveBlobToDevice(blobRefObj, target.filename);
        dialog.toast(saved.savedPath ? tx('已保存：{{path}}', 'Saved: {{path}}', { path: saved.savedPath }) : tx('已下载：{{name}}', 'Downloaded: {{name}}', { name: saved.filename }), 'success');
        return;
      }
      if (target.file) {
        const saved = await saveBlobToDevice(target.file, target.filename);
        dialog.toast(saved.savedPath ? tx('已保存：{{path}}', 'Saved: {{path}}', { path: saved.savedPath }) : tx('已下载：{{name}}', 'Downloaded: {{name}}', { name: saved.filename }), 'success');
        return;
      }
      if (target.url) {
        const resp = await fetch(resolveArtifactUrl(target.url), { headers: getAuthHeaders() });
        await assertPreviewResponseOk(resp, target, tx('下载失败', 'Download failed'));
        const b = await resp.blob();
        const saved = await saveBlobToDevice(b, target.filename);
        dialog.toast(saved.savedPath ? tx('已保存：{{path}}', 'Saved: {{path}}', { path: saved.savedPath }) : tx('已下载：{{name}}', 'Downloaded: {{name}}', { name: saved.filename }), 'success');
      }
    } catch (e: any) {
      const lock = parseLockError(e, 'cloud');
      if (lock) {
        setLockedDesc(lock);
        setPwdModalOpen(true);
        dialog.toast(e?.message || tx('该文件已锁定，请先解锁', 'File is locked. Unlock first.'), 'info');
      } else {
        dialog.toast(e?.message || tx('保存失败', 'Save failed'), 'error');
      }
    }
  };

  const renderHeaderIcon = () => {
    switch (kind) {
      case 'image':
        return <ImageIcon size={17} color="var(--accent)" />;
      case 'audio':
        return <Music size={17} color="var(--accent)" />;
      case 'video':
        return <Video size={17} color="var(--accent)" />;
      case 'text':
        return <FileCode2 size={17} color="var(--accent)" />;
      case 'binary':
        return <File size={17} color="var(--accent)" />;
      default:
        return <FileText size={17} color="var(--accent)" />;
    }
  };

  const ctxValue = useMemo(
    () => ({ openFilePreview, closeFilePreview }),
    [openFilePreview, closeFilePreview],
  );

  return (
    <FilePreviewContext.Provider value={ctxValue}>
      {children}
      {target && (
        <div className="modal-backdrop file-preview-backdrop">
          <div className="modal-card file-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head file-preview-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 200px' }}>
                {renderHeaderIcon()}
                <span className="modal-title file-preview-title" title={target.filename}>
                  {target.filename}
                </span>
                {formatPreviewBytes(target.sizeBytes || blobRefObj?.size) && (
                  <span className="badge mono" style={{ flexShrink: 0 }}>
                    {formatPreviewBytes(target.sizeBytes || blobRefObj?.size)}
                  </span>
                )}
              </div>

              <div className="file-preview-controls">
                {kind === 'pdf' && pdfNumPages > 0 && (
                  <>
                    <div className="file-preview-ctrl-group">
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        disabled={pdfCurrentPage <= 1}
                        onClick={() => jumpToPage(pdfCurrentPage - 1)}
                        title={tx('上一页', 'Previous page')}
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const n = parseInt(pdfPageInput, 10);
                          if (!Number.isNaN(n)) jumpToPage(n);
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <input
                          className="input mono"
                          style={{ width: 42, padding: '2px 4px', fontSize: 12, textAlign: 'center' }}
                          value={pdfPageInput}
                          onChange={(e) => setPdfPageInput(e.target.value)}
                          aria-label={tx('当前页码', 'Current page')}
                        />
                        <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          / {pdfNumPages}
                        </span>
                      </form>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        disabled={pdfCurrentPage >= pdfNumPages}
                        onClick={() => jumpToPage(pdfCurrentPage + 1)}
                        title={tx('下一页', 'Next page')}
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>

                    <div className="file-preview-ctrl-group">
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        onClick={() => setPdfScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
                        title={tx('缩小', 'Zoom out')}
                      >
                        <ZoomOut size={14} />
                      </button>
                      <span className="mono" style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center' }}>
                        {Math.round(pdfScale * 100)}%
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        onClick={() => setPdfScale((s) => Math.min(2.6, Number((s + 0.15).toFixed(2))))}
                        title={tx('放大', 'Zoom in')}
                      >
                        <ZoomIn size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void handleFitPdfWidth()}
                        title={tx('适应窗口宽度', 'Fit width')}
                      >
                        <Maximize2 size={12} /> {tx('适应宽', 'Fit width')}
                      </button>
                    </div>
                  </>
                )}

                {kind === 'image' && blobUrl && (
                  <div className="file-preview-ctrl-group">
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => setImgScale((s) => Math.max(0.25, Number((s - 0.25).toFixed(2))))}
                      title={tx('缩小', 'Zoom out')}
                    >
                      <ZoomOut size={14} />
                    </button>
                    <span className="mono" style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center' }}>
                      {Math.round(imgScale * 100)}%
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => setImgScale((s) => Math.min(4, Number((s + 0.25).toFixed(2))))}
                      title={tx('放大', 'Zoom in')}
                    >
                      <ZoomIn size={14} />
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => setImgScale(1)}>
                      100%
                    </button>
                  </div>
                )}

                {(kind === 'markdown' || kind === 'office') && markdownContent && (
                  <>
                    <button
                      type="button"
                      className={`btn btn-sm ${showRawMd ? 'btn-primary' : ''}`}
                      onClick={() => setShowRawMd((v) => !v)}
                    >
                      {showRawMd ? <Eye size={13} /> : <Code2 size={13} />}
                      {showRawMd ? tx('排版视图', 'Rendered') : tx('源码', 'Source')}
                    </button>
                    {onCreateKBDoc && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          onCreateKBDoc(target.filename.replace(/\.[^.]+$/, ''), markdownContent);
                          closeFilePreview();
                        }}
                      >
                        <PlusCircle size={13} /> {tx('存为笔记', 'Save as Note')}
                      </button>
                    )}
                  </>
                )}

                {(kind === 'text' || ((kind === 'markdown' || kind === 'office') && showRawMd)) && (textContent || markdownContent) && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(textContent || markdownContent);
                      dialog.toast(tx('已复制到剪贴板', 'Copied to clipboard'), 'success');
                    }}
                  >
                    <Copy size={13} /> {tx('复制', 'Copy')}
                  </button>
                )}

                {(target.url || target.file || blobRefObj) && (
                  <button type="button" className="btn btn-sm" onClick={() => void handleDownload()} title={tx('保存到本地', 'Save locally')}>
                    <Download size={13} /> {tx('下载', 'Download')}
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={closeFilePreview}
                  title={tx('关闭', 'Close')}
                  aria-label={tx('关闭', 'Close')}
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="file-preview-body" ref={stageRef}>
              {loading ? (
                <div className="file-preview-center-state">
                  <Loader2 size={26} className="spin" color="var(--accent)" />
                  <span>{tx('正在程序内加载预览…', 'Loading in-app preview…')}</span>
                </div>
              ) : err ? (
                <div className="file-preview-center-state">
                  {lockedDesc && <Lock size={34} color="var(--accent)" />}
                  <div style={{ color: lockedDesc ? 'var(--text)' : 'var(--danger)', fontWeight: 600 }}>{err}</div>
                  {lockedDesc ? (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setPwdModalOpen(true)}>
                      <Lock size={13} /> {tx('输入密码解锁', 'Enter password to unlock')}
                    </button>
                  ) : (
                    (target.url || target.file) && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleDownload()}>
                        <Download size={13} /> {tx('下载到本地查看', 'Download to view locally')}
                      </button>
                    )
                  )}
                </div>
              ) : kind === 'pdf' && pdfDoc ? (
                <div className="file-preview-pdf-stage">
                  {Array.from({ length: pdfNumPages }, (_, idx) => idx + 1).map((pNum) => (
                    <PdfPageCanvas
                      key={`${target.filename}-${pNum}`}
                      pdfDoc={pdfDoc}
                      pageNumber={pNum}
                      scale={pdfScale}
                      onVisible={setPdfCurrentPage}
                      registerRef={registerPageRef}
                    />
                  ))}
                </div>
              ) : kind === 'image' && blobUrl ? (
                <div className="file-preview-img-stage">
                  <img
                    src={blobUrl}
                    alt={target.filename}
                    style={{
                      transform: `scale(${imgScale})`,
                      transformOrigin: 'top center',
                      maxWidth: imgScale <= 1 ? '100%' : 'none',
                      height: 'auto',
                    }}
                  />
                </div>
              ) : (kind === 'markdown' || kind === 'office') && markdownContent ? (
                <div className="file-preview-doc-stage">
                  {truncated && (
                    <div className="badge" style={{ marginBottom: 10 }}>{tx('文件较大，仅展示前 2MB 内容', 'File is large; showing first 2 MB only')}</div>
                  )}
                  {showRawMd ? (
                    <pre className="file-preview-pre mono">{markdownContent}</pre>
                  ) : (
                    <MarkdownLatexView content={markdownContent} theme={theme} />
                  )}
                </div>
              ) : kind === 'text' ? (
                <div className="file-preview-doc-stage">
                  {truncated && (
                    <div className="badge" style={{ marginBottom: 10 }}>{tx('文件较大，仅展示前 2MB 内容', 'File is large; showing first 2 MB only')}</div>
                  )}
                  <pre className="file-preview-pre mono">{textContent || tx('（空文本文件）', '(Empty text file)')}</pre>
                </div>
              ) : kind === 'audio' && blobUrl ? (
                <div className="file-preview-center-state">
                  <Music size={40} color="var(--accent)" />
                  <audio controls src={blobUrl} style={{ width: 'min(420px, 100%)' }} />
                </div>
              ) : kind === 'video' && blobUrl ? (
                <div className="file-preview-center-state">
                  <video controls src={blobUrl} style={{ maxWidth: '100%', maxHeight: '72dvh', borderRadius: 10 }} />
                </div>
              ) : (
                <div className="file-preview-center-state">
                  <File size={40} color="var(--accent)" />
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{target.filename}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {tx('暂不支持直接渲染该二进制格式，可直接保存到本地使用', 'Direct rendering for this binary format is not supported. Save it locally to open.')}
                  </div>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleDownload()}>
                    <Download size={14} /> {tx('保存到本地', 'Save locally')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <PasswordModal
        open={pwdModalOpen && !!lockedDesc}
        mode="unlock"
        targetType={lockedDesc?.target_type || 'vault'}
        targetId={lockedDesc?.target_id || ''}
        scope={lockedDesc?.scope || target?.scope || 'uploads'}
        relPath={lockedDesc?.rel_path || target?.relPath || ''}
        title={lockedDesc?.title || target?.filename || ''}
        storage={lockedDesc?.storage || 'cloud'}
        onClose={() => setPwdModalOpen(false)}
        onSuccess={() => {
          setLockedDesc(null);
          setPwdModalOpen(false);
          setReloadSeq((n) => n + 1);
        }}
      />
    </FilePreviewContext.Provider>
  );
};
