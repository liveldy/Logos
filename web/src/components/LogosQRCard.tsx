import React, { useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import logosIcon from '../assets/logos.png';
import { translateText, useI18n } from '../i18n';
import { useDialog } from './DialogContext';

export interface LogosQRCardContentProps {
  subtitle: string;
  pillLabel: string;
  title: string;
  metaLine: string;
  description?: string;
  qrValue: string;
  footLeft: string;
  footRight: string;
  cardFilename: string;
  warningNote?: string;
  shareTitle: string;
  shareText: string;
  compact?: boolean;
}

export interface LogosQRCardModalProps extends LogosQRCardContentProps {
  modalTitle: string;
  onClose: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      resolve(res.includes('base64,') ? res.split('base64,')[1] : res);
    };
    reader.onerror = () => reject(new Error(translateText('读取图像数据失败', 'Failed to read image data')));
    reader.readAsDataURL(blob);
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rw: number,
  rh: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + rw - r, y);
  ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
  ctx.lineTo(x + rw, y + rh - r);
  ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
  ctx.lineTo(x + r, y + rh);
  ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = Array.from(text || '');
  const lines: string[] = [];
  let cur = '';
  for (const ch of chars) {
    const next = cur + ch;
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur);
      cur = ch;
      if (lines.length >= maxLines) break;
    } else {
      cur = next;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && chars.join('').length > lines.join('').length) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
  }
  return lines;
}

export async function renderLogosQRCardPNG(
  qrWrapEl: HTMLElement | null,
  meta: {
    subtitle: string;
    pillLabel: string;
    title: string;
    metaLine: string;
    footLeft: string;
    footRight: string;
  },
): Promise<Blob | null> {
  const svgEl = qrWrapEl?.querySelector('svg');
  if (!svgEl) return null;
  const xml = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });

  try {
    const [qrImg, logoImg] = await Promise.all([
      loadImage(url),
      loadImage(logosIcon).catch(() => null),
    ]);

    const w = 840;
    const h = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#f8fafc');
    bgGrad.addColorStop(1, '#eff6ff');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const cx = 56;
    const cy = 56;
    const cw = w - 112;
    const ch = h - 112;
    ctx.save();
    ctx.shadowColor = 'rgba(37, 99, 235, 0.12)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, cx, cy, cw, ch, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, cx, cy, cw, ch, 32);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, 16, 16);
    ctx.clip();
    const stripe = ctx.createLinearGradient(cx, cy, cx + cw, cy);
    stripe.addColorStop(0, '#2563eb');
    stripe.addColorStop(1, '#3b82f6');
    ctx.fillStyle = stripe;
    ctx.fillRect(cx, cy, cw, 18);
    ctx.restore();

    const headY = cy + 62;
    if (logoImg) {
      ctx.save();
      drawRoundedRect(ctx, cx + 48, headY, 64, 64, 16);
      ctx.clip();
      ctx.drawImage(logoImg, cx + 48, headY, 64, 64);
      ctx.restore();
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('Logos', cx + 130, headY + 30);
    ctx.fillStyle = '#64748b';
    ctx.font = '20px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(meta.subtitle, cx + 130, headY + 58);

    ctx.font = 'bold 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    const badgeTextW = ctx.measureText(meta.pillLabel).width;
    const badgeW = badgeTextW + 36;
    const badgeX = cx + cw - 48 - badgeW;
    drawRoundedRect(ctx, badgeX, headY + 12, badgeW, 42, 21);
    ctx.fillStyle = '#eff6ff';
    ctx.fill();
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#2563eb';
    ctx.fillText(meta.pillLabel, badgeX + 18, headY + 40);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    const titleLines = wrapCanvasText(ctx, meta.title || translateText('Logos 卡片', 'Logos Card'), cw - 96, 2);
    let textY = headY + 118;
    for (const line of titleLines) {
      ctx.fillText(line, cx + 48, textY);
      textY += 44;
    }
    ctx.fillStyle = '#475569';
    ctx.font = '22px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(meta.metaLine, cx + 48, textY + 8);

    const qrBoxSize = 420;
    const qrBoxX = (w - qrBoxSize) / 2;
    const qrBoxY = textY + 52;
    drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 26);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    const qrPad = 28;
    const qrDrawSize = qrBoxSize - qrPad * 2;
    ctx.drawImage(qrImg, qrBoxX + qrPad, qrBoxY + qrPad, qrDrawSize, qrDrawSize);

    if (logoImg) {
      const embSize = 78;
      const embX = qrBoxX + (qrBoxSize - embSize) / 2;
      const embY = qrBoxY + (qrBoxSize - embSize) / 2;
      drawRoundedRect(ctx, embX - 8, embY - 8, embSize + 16, embSize + 16, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#dbeafe';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.save();
      drawRoundedRect(ctx, embX, embY, embSize, embSize, 14);
      ctx.clip();
      ctx.drawImage(logoImg, embX, embY, embSize, embSize);
      ctx.restore();
    }

    const footY = cy + ch - 46;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + 48, footY - 42);
    ctx.lineTo(cx + cw - 48, footY - 42);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '21px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(meta.footLeft, cx + 48, footY);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '19px monospace';
    const idW = ctx.measureText(meta.footRight).width;
    ctx.fillText(meta.footRight, cx + cw - 48 - idW, footY);

    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const LogosQRCardContent: React.FC<LogosQRCardContentProps> = ({
  subtitle,
  pillLabel,
  title,
  metaLine,
  description,
  qrValue,
  footLeft,
  footRight,
  cardFilename,
  warningNote,
  shareTitle,
  shareText,
  compact = false,
}) => {
  const dialog = useDialog();
  const { tx } = useI18n();
  const [copied, setCopied] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  const isMobileDevice =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|HarmonyOS/i.test(navigator.userAgent || '') &&
    !window.go?.main?.App;

  const renderCardBlob = () =>
    renderLogosQRCardPNG(qrWrapRef.current, {
      subtitle,
      pillLabel,
      title,
      metaLine,
      footLeft,
      footRight,
    });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrValue);
      setCopied(true);
      dialog.toast(tx('链接已复制到剪贴板', 'Link copied to clipboard'), 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      dialog.toast(tx('复制失败，请手动选中复制链接', 'Copy failed. Please select and copy the link manually.'), 'warn');
    }
  };

  const handleNativeShare = async () => {
    if (window.LogosAndroidBridge?.shareImage) {
      try {
        await navigator.clipboard?.writeText(shareText);
      } catch {}
      try {
        const png = await renderCardBlob();
        if (png) {
          const b64 = await blobToBase64(png);
          if (window.LogosAndroidBridge.shareImage(shareTitle, shareText, cardFilename, b64)) {
            dialog.toast(tx('已生成名片卡片并调起系统分享（同时已复制链接）', 'Card image created and opened in system share (link copied)'), 'success');
            return;
          }
        }
      } catch {}
    }
    if (window.LogosAndroidBridge?.shareText) {
      window.LogosAndroidBridge.shareText(shareTitle, shareText);
      return;
    }

    if (isMobileDevice && navigator.share) {
      try {
        await navigator.clipboard?.writeText(shareText);
      } catch {}
      try {
        const png = await renderCardBlob();
        if (png) {
          const file = new File([png], cardFilename, { type: 'image/png' });
          if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: shareTitle, files: [file] });
            return;
          }
        }
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: qrValue });
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    const png = await renderCardBlob();
    if (png) {
      const nativeCopyImg = window.go?.main?.App?.LocalCopyClipboardImage;
      if (nativeCopyImg) {
        try {
          const b64 = await blobToBase64(png);
          await nativeCopyImg(b64);
          dialog.toast(tx('已复制卡片图片到剪贴板！可在对话中 Ctrl+V 发送', 'Card image copied! Paste in chat with Ctrl+V.'), 'success');
          return;
        } catch {}
      }
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard.write === 'function') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          dialog.toast(tx('已复制卡片图片到剪贴板！可在对话中 Ctrl+V 发送', 'Card image copied! Paste in chat with Ctrl+V.'), 'success');
          return;
        } catch {}
      }
    }

    try {
      await navigator.clipboard?.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
    if (png) {
      const pu = URL.createObjectURL(png);
      const a = document.createElement('a');
      a.href = pu;
      a.download = cardFilename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(pu), 1200);
      dialog.toast(tx('已保存卡片 PNG 并复制链接', 'Card PNG saved and link copied'), 'info');
      return;
    }
    dialog.toast(tx('已复制链接', 'Link copied'), 'info');
  };

  const handleDownloadQR = async () => {
    const png = await renderCardBlob();
    if (!png) return;
    if (window.LogosAndroidBridge?.downloadBase64File) {
      try {
        const b64 = await blobToBase64(png);
        const savedPath = window.LogosAndroidBridge.downloadBase64File(cardFilename, 'image/png', b64);
        dialog.toast(tx('已保存卡片到 {{path}}', 'Card saved to {{path}}', { path: savedPath }), 'success');
        return;
      } catch (e: any) {
        dialog.toast(e?.message || tx('保存图片失败', 'Failed to save image'), 'error');
        return;
      }
    }
    const pu = URL.createObjectURL(png);
    const a = document.createElement('a');
    a.href = pu;
    a.download = cardFilename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(pu), 1200);
  };

  return (
    <div className={`share-qr-inline-wrap ${compact ? 'is-compact' : ''}`}>
      <div className="share-qr-stage" ref={qrWrapRef}>
        <div className="share-qr-card">
          <div className="share-qr-card-stripe" />
          <div className="share-qr-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <img src={logosIcon} alt="Logos" className="share-qr-brand-icon" />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a', lineHeight: 1.15 }}>Logos</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{subtitle}</div>
              </div>
            </div>
            <span className="share-qr-kind-pill">{pillLabel}</span>
          </div>

          <div className="share-qr-card-info">
            <div className="share-qr-caption">{title}</div>
            <div className="share-qr-meta">{metaLine}</div>
            {description && <div className="share-qr-desc">{description}</div>}
          </div>

          <div className="share-qr-frame">
            <QRCodeSVG
              value={qrValue}
              size={compact ? 168 : 196}
              level="H"
              bgColor="#ffffff"
              fgColor="#0f172a"
              includeMargin={false}
              imageSettings={{
                src: logosIcon,
                height: compact ? 32 : 38,
                width: compact ? 32 : 38,
                excavate: true,
              }}
            />
          </div>

          <div className="share-qr-card-foot">
            <span>{footLeft}</span>
            <span className="mono">{footRight}</span>
          </div>
        </div>

        {warningNote && <div className="share-warn-note">{warningNote}</div>}
      </div>

      <div className="share-link-row">
        <input className="input mono" readOnly value={qrValue} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-primary" onClick={() => void handleCopy()}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? tx('已复制', 'Copied') : tx('复制', 'Copy')}
        </button>
      </div>

      <div className="share-qr-actions">
        <button type="button" className="btn" onClick={() => void handleDownloadQR()}>
          <Download size={14} /> {tx('保存卡片 PNG', 'Save Card PNG')}
        </button>
        <button type="button" className="btn" onClick={() => void handleNativeShare()}>
          <ExternalLink size={14} /> {isMobileDevice || window.LogosAndroidBridge ? tx('系统分享 / 转发', 'System Share / Forward') : tx('复制图片', 'Copy Image')}
        </button>
      </div>
    </div>
  );
};

export const LogosQRCardModal: React.FC<LogosQRCardModalProps> = ({
  modalTitle,
  onClose,
  ...contentProps
}) => {
  const { tx } = useI18n();
  return (
    <div className="modal-backdrop">
      <div className="modal-card share-qr-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <QrCode size={18} color="var(--accent)" />
            <span className="modal-title">{modalTitle}</span>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label={tx('关闭', 'Close')}>
            <X size={16} />
          </button>
        </div>
        <LogosQRCardContent {...contentProps} />
      </div>
    </div>
  );
};
