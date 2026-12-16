import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImagePlus, Link2, QrCode, RefreshCw, X } from 'lucide-react';
import { parseQrActionValue } from '../api';
import { useI18n } from '../i18n';

export type QrScanAction =
  | { kind: 'friend'; userId: string }
  | { kind: 'share'; shareId: string };

interface Props {
  onClose: () => void;
  onDetected: (action: QrScanAction) => void;
}

declare global {
  interface Window {
    __LOGOS_QR_CAPTURING__?: boolean;
  }
}

export const QRScannerModal: React.FC<Props> = ({ onClose, onDetected }) => {
  const { tx } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastScanRef = useRef<number>(0);
  const handledRef = useRef<boolean>(false);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'fallback'>('starting');
  const [statusMsg, setStatusMsg] = useState(() => tx('正在启动摄像头扫描 Logos 二维码...', 'Starting camera to scan QR code...'));
  const [manualText, setManualText] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  }, []);

  const handleDecodedRaw = useCallback(
    (raw: string): boolean => {
      if (handledRef.current) return true;
      const clean = (raw || '').trim();
      if (!clean) return false;
      const parsed = parseQrActionValue(clean);
      if (parsed) {
        handledRef.current = true;
        stopCamera();
        onDetected(parsed);
        return true;
      }
      // Accept explicit user ID if manually typed without URL prefix
      if (/^[a-zA-Z0-9_-]{8,64}$/.test(clean) && !clean.includes('://')) {
        setErrMsg(tx('未识别为标准 Logos 二维码链接，若要通过用户 ID 添加好友，请在“好友”窗口搜索输入。', 'Not a standard Logos QR link. Use the Friends modal to search by User ID.'));
        return false;
      }
      setErrMsg(tx('已识别二维码内容，但非 Logos 好友或共享卡片链接：{{preview}}', 'Unrecognized QR link: {{preview}}', { preview: clean.slice(0, 60) }));
      return false;
    },
    [onDetected, stopCamera],
  );

  const decodeImageDataUrl = useCallback(
    (src: string) => {
      setErrMsg('');
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        const maxDim = 1400;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w <= 0 || h <= 0) {
          setErrMsg(tx('无法读取图像尺寸', 'Failed to read image dimensions'));
          return;
        }
        if (Math.max(w, h) > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const code = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (code?.data) {
          handleDecodedRaw(code.data);
        } else {
          setErrMsg(tx('图片中未检测到有效二维码，请尽量对准清晰二维码卡片或裁剪后重试', 'No valid QR code found in image'));
        }
      };
      img.onerror = () => setErrMsg(tx('无法加载所选图片进行解码', 'Failed to load image'));
      img.src = src;
    },
    [handleDecodedRaw],
  );

  const startLiveCamera = useCallback(async () => {
    stopCamera();
    setErrMsg('');
    setCameraState('starting');
    setStatusMsg(tx('正在请求摄像头权限...', 'Requesting camera permission...'));

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('fallback');
      setStatusMsg(tx('当前环境不支持实时取景，可使用拍照、从相册选图或粘贴链接识别', 'Live camera unavailable. Take a photo, pick from album, or paste link.'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const vid = videoRef.current;
      if (!vid) return;
      vid.srcObject = stream;
      await vid.play();
      setCameraState('active');
      setStatusMsg(tx('请将好友名片或共享空间二维码置于取景框内', 'Place friend card or Shared Zone QR code inside the frame'));

      const scanFrame = (ts: number) => {
        if (handledRef.current) return;
        if (ts - lastScanRef.current >= 180) {
          lastScanRef.current = ts;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            const targetW = Math.min(720, v.videoWidth);
            const targetH = Math.round((v.videoHeight * targetW) / v.videoWidth);
            if (c.width !== targetW || c.height !== targetH) {
              c.width = targetW;
              c.height = targetH;
            }
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, targetW, targetH);
              const imgData = ctx.getImageData(0, 0, targetW, targetH);
              const hit = jsQR(imgData.data, targetW, targetH, { inversionAttempts: 'dontInvert' });
              if (hit?.data && handleDecodedRaw(hit.data)) {
                return;
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraState('fallback');
      setStatusMsg(tx('未获取实时摄像头画面，可通过相机拍照、相册选图或粘贴链接识别', 'Camera access unavailable. Take photo, pick image, or paste link.'));
    }
  }, [handleDecodedRaw, stopCamera]);

  useEffect(() => {
    void startLiveCamera();
    return () => {
      stopCamera();
      window.__LOGOS_QR_CAPTURING__ = false;
    };
  }, [startLiveCamera, stopCamera]);

  useEffect(() => {
    const onAndroidFile = (ev: Event) => {
      if (!window.__LOGOS_QR_CAPTURING__) return;
      window.__LOGOS_QR_CAPTURING__ = false;
      const detail = (ev as CustomEvent<{ base64?: string }>).detail;
      if (detail?.base64) {
        decodeImageDataUrl(detail.base64);
      }
    };
    window.addEventListener('logos-android-file', onAndroidFile);
    return () => {
      window.removeEventListener('logos-android-file', onAndroidFile);
    };
  }, [decodeImageDataUrl]);

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        decodeImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(f);
  };

  const triggerNativeCamera = () => {
    if (window.LogosAndroidBridge?.takePhoto) {
      window.__LOGOS_QR_CAPTURING__ = true;
      window.LogosAndroidBridge.takePhoto();
      return;
    }
    captureInputRef.current?.click();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (!manualText.trim()) return;
    handleDecodedRaw(manualText.trim());
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card qr-scanner-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <QrCode size={18} color="var(--accent)" />
            <span className="modal-title">{tx('扫一扫 · 添加好友 / 查看共享', 'Scan QR · Add Friend / Open Share')}</span>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label={tx('关闭', 'Close')}>
            <X size={16} />
          </button>
        </div>

        <div className="qr-scanner-viewport">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="qr-scanner-video"
            style={{ opacity: cameraState === 'active' ? 1 : 0 }}
          />
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {cameraState === 'active' ? (
            <div className="qr-scanner-reticle" aria-hidden="true">
              <span className="qr-corner tl" />
              <span className="qr-corner tr" />
              <span className="qr-corner bl" />
              <span className="qr-corner br" />
              <div className="qr-scan-beam" />
            </div>
          ) : (
            <div className="qr-scanner-placeholder">
              <Camera size={32} color="var(--text-muted)" />
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center', maxWidth: 260 }}>
                {statusMsg}
              </div>
              <button type="button" className="btn btn-sm" onClick={() => void startLiveCamera()}>
                <RefreshCw size={13} /> {tx('重试实时扫码', 'Retry Camera')}
              </button>
            </div>
          )}
        </div>

        <div style={{ fontSize: 12, color: errMsg ? 'var(--danger)' : 'var(--text-muted)', textAlign: 'center' }}>
          {errMsg || statusMsg}
        </div>

        <div className="qr-scanner-actions">
          <button type="button" className="btn" onClick={triggerNativeCamera}>
            <Camera size={14} /> {tx('拍照识别', 'Take Photo')}
          </button>
          <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
            <ImagePlus size={14} /> {tx('从相册选图', 'Pick Image')}
          </button>
        </div>

        <input
          ref={captureInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={handleFilePicked}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleFilePicked}
        />

        <form onSubmit={handleManualSubmit} className="share-link-row" style={{ marginTop: 4 }}>
          <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
            <Link2 size={14} style={{ position: 'absolute', left: 10, color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 30, width: '100%' }}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder={tx('也可粘贴好友名片链接或共享链接...', 'Or paste friend/share link...')}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={!manualText.trim()}>
            {tx('打开', 'Open')}
          </button>
        </form>
      </div>
    </div>
  );
};
