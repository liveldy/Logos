import React, { useRef, useState } from 'react';
import { Check, ClipboardPaste, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import {
  COVER_PRESETS,
  blobToBookCoverDataUrl,
  formatDataUrlSize,
  isCustomImageCover,
  sanitizeCoverValue,
} from '../utils/bookUtils';
import { useDialog } from './DialogContext';

interface BookCoverThumbProps {
  cover?: string;
  title: string;
  className?: string;
}

export const BookCoverThumb: React.FC<BookCoverThumbProps> = ({ cover, title, className = '' }) => {
  const safeCover = sanitizeCoverValue(cover, 'slate-cobalt');
  const firstChar = (title || '书').trim().slice(0, 1).toUpperCase() || '书';

  if (isCustomImageCover(safeCover)) {
    return (
      <div className={`book-cover has-image ${className}`.trim()}>
        <img src={safeCover} alt={title || '书籍封面'} loading="lazy" />
      </div>
    );
  }
  return (
    <div className={`book-cover cover-${safeCover} ${className}`.trim()}>
      <span>{firstChar}</span>
    </div>
  );
};

interface BookCoverPickerProps {
  cover: string;
  title: string;
  onChange: (nextCover: string) => void;
}

export const BookCoverPicker: React.FC<BookCoverPickerProps> = ({ cover, title, onChange }) => {
  const dialog = useDialog();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const isImg = isCustomImageCover(cover);
  const isDataUrl = cover.trim().startsWith('data:image/');

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const encoded = await blobToBookCoverDataUrl(file);
      onChange(encoded);
      dialog.toast('已设置自定义封面图片', 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '处理封面图片失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) {
          e.preventDefault();
          await handleFile(f);
          return;
        }
      }
    }
  };

  const handleClipboardBtn = async () => {
    setBusy(true);
    try {
      const nativeClip = window.go?.main?.App?.LocalReadClipboardImage;
      if (nativeClip) {
        const res = await nativeClip();
        if (res && res.startsWith('data:image/')) {
          const resp = await fetch(res);
          const blob = await resp.blob();
          const encoded = await blobToBookCoverDataUrl(blob);
          onChange(encoded);
          dialog.toast('已从剪贴板导入封面图片', 'success');
          return;
        }
      }
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const clipItems = await navigator.clipboard.read();
        for (const item of clipItems) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const encoded = await blobToBookCoverDataUrl(blob);
            onChange(encoded);
            dialog.toast('已从剪贴板导入封面图片', 'success');
            return;
          }
        }
      }
      dialog.toast('剪贴板中未检测到图片', 'info');
    } catch {
      dialog.toast('请点击上方区域按 Ctrl+V 粘贴图片，或直接选择图片文件', 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="book-cover-editor" onPaste={handlePaste}>
      <BookCoverThumb cover={cover} title={title} className="book-cover-preview" />
      <div className="book-cover-controls">
        <div className="cover-preset-row">
          {COVER_PRESETS.map((p) => {
            const active = cover === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`cover-swatch-btn ${active ? 'active' : ''}`}
                onClick={() => onChange(p.id)}
              >
                <span className={`cover-swatch-dot book-cover cover-${p.id}`} style={{ width: 11, height: 11, border: 'none' }} />
                <span>{p.label}</span>
                {active && <Check size={11} />}
              </button>
            );
          })}
        </div>

        <div className="cover-upload-row">
          <input
            ref={fileRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? <Loader2 size={13} className="spin" /> : <ImagePlus size={13} />}
            <span>{isImg ? '更换图片封面' : '上传图片封面'}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => void handleClipboardBtn()}
            title="从剪贴板读取截图/图片作为封面"
          >
            <ClipboardPaste size={13} />
            <span>粘贴图片</span>
          </button>
          {isImg && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => onChange('slate-cobalt')}
              title="清除自定义图片并恢复默认主题封面"
            >
              <Trash2 size={13} />
              <span>清除图片</span>
            </button>
          )}
        </div>

        {isDataUrl ? (
          <div style={{ fontSize: 11.5, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>已设置本地压缩图像封面 ({formatDataUrlSize(cover)})</span>
          </div>
        ) : (
          <input
            className="input mono"
            style={{ fontSize: 12 }}
            value={cover}
            onChange={(e) => onChange(e.target.value)}
            placeholder="主题标识或图片链接 (https://...)"
          />
        )}
      </div>
    </div>
  );
};
