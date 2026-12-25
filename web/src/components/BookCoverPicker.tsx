import React, { useRef, useState } from 'react';
import { ClipboardPaste, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { resolveArtifactUrl } from '../api';
import {
  blobToBookCoverDataUrl,
  formatDataUrlSize,
  isCustomImageCover,
} from '../utils/bookUtils';
import { useDialog } from './DialogContext';
import { VaultLinkInput } from './VaultLinkInput';
import { translateText, useI18n } from '../i18n';

interface BookCoverThumbProps {
  cover?: string;
  title: string;
  className?: string;
}

export const BookCoverThumb: React.FC<BookCoverThumbProps> = ({ cover, title, className = '' }) => {
  if (!isCustomImageCover(cover)) {
    return null;
  }
  return (
    <div className={`book-cover has-image ${className}`.trim()}>
      <img src={resolveArtifactUrl(cover!.trim())} alt={title || translateText('书籍封面', 'Book Cover')} loading="lazy" />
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
  const { tx } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const isImg = isCustomImageCover(cover);
  const isDataUrl = (cover || '').trim().startsWith('data:image/');

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const encoded = await blobToBookCoverDataUrl(file);
      onChange(encoded);
      dialog.toast(tx('已设置自定义图片封面', 'Custom cover image set'), 'success');
    } catch (e: any) {
      dialog.toast(e?.message || tx('处理封面图片失败', 'Failed to process cover image'), 'error');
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
          dialog.toast(tx('已从剪贴板导入封面图片', 'Imported cover from clipboard'), 'success');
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
            dialog.toast(tx('已从剪贴板导入封面图片', 'Imported cover from clipboard'), 'success');
            return;
          }
        }
      }
      dialog.toast(tx('剪贴板中未检测到图片', 'No image found in clipboard'), 'info');
    } catch {
      dialog.toast(tx('请点击上方区域按 Ctrl+V 粘贴图片，或直接选择图片文件', 'Press Ctrl+V above to paste an image, or upload a file'), 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="book-cover-editor" onPaste={handlePaste}>
      {isImg && <BookCoverThumb cover={cover} title={title} className="book-cover-preview" />}
      <div className="book-cover-controls">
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
            <span>{isImg ? tx('更换图片封面', 'Change Cover') : tx('上传图片封面', 'Upload Cover')}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => void handleClipboardBtn()}
            title={tx('从剪贴板读取截图/图片作为封面', 'Paste image from clipboard')}
          >
            <ClipboardPaste size={13} />
            <span>{tx('粘贴图片', 'Paste Image')}</span>
          </button>
          {isImg && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => onChange('')}
              title={tx('移除封面图片', 'Remove cover')}
            >
              <Trash2 size={13} />
              <span>{tx('移除封面', 'Remove Cover')}</span>
            </button>
          )}
        </div>

        {isDataUrl ? (
          <div style={{ fontSize: 11.5, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>{tx('已设置图像封面', 'Cover set')} ({formatDataUrlSize(cover)})</span>
          </div>
        ) : (
          <VaultLinkInput
            className="input mono"
            acceptKind="image"
            style={{ fontSize: 12 }}
            value={isImg ? cover : ''}
            onValueChange={(nextVal) => onChange(nextVal)}
            placeholder={tx('可选：图片链接 https://... 或资源仓 vault://...', 'Optional: https://... or vault://...')}
          />
        )}
      </div>
    </div>
  );
};
