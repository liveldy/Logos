import React, { useEffect, useRef, useState } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { Camera, Check, Contrast, RotateCcw, RotateCw, SwitchCamera, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface Props {
  initialImageUrl?: string | null;
  startWithCamera?: boolean;
  onConfirm: (dataUrl: string, name: string) => void;
  onClose: () => void;
}

/**
 * Open-source powered (Cropper.js) camera capture, document scan contrast enhancer, and crop/rotate modal.
 * Works on desktop webcams/mice and mobile rear cameras/touch screens.
 */
export const ImageScanCropModal: React.FC<Props> = ({
  initialImageUrl = null,
  startWithCamera = false,
  onConfirm,
  onClose,
}) => {
  const { tx } = useI18n();
  const [stage, setStage] = useState<'camera' | 'crop'>(startWithCamera && !initialImageUrl ? 'camera' : 'crop');
  const [sourceUrl, setSourceUrl] = useState<string>(initialImageUrl || '');
  const [scanFilter, setScanFilter] = useState<'none' | 'grayscale' | 'doc_enhance'>('none');
  const [cameraErr, setCameraErr] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const cropperRef = useRef<Cropper | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (stage !== 'camera') {
      stopCamera();
      return;
    }
    let alive = true;
    setCameraErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraErr(tx('当前环境不支持相机调用，请使用「选择图片」上传。', 'Camera API unavailable in this environment.'));
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((stream) => {
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      })
      .catch((err: any) => {
        if (!alive) return;
        setCameraErr(err?.message || tx('无法打开摄像头，请检查权限设置', 'Failed to access camera'));
      });
    return () => {
      alive = false;
      stopCamera();
    };
  }, [stage, facingMode, tx]);

  useEffect(() => {
    if (stage !== 'crop' || !sourceUrl || !imgRef.current) return;
    cropperRef.current?.destroy();
    const cropper = new Cropper(imgRef.current, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.9,
      responsive: true,
      background: false,
      guides: true,
      center: true,
      highlight: false,
      rotatable: true,
      scalable: true,
      zoomable: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false,
      checkOrientation: false,
      minCropBoxWidth: 48,
      minCropBoxHeight: 48,
    });
    cropperRef.current = cropper;
    return () => {
      cropper.destroy();
      cropperRef.current = null;
    };
  }, [stage, sourceUrl]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const captured = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    setSourceUrl(captured);
    setStage('crop');
  };

  const applyFilterToCanvas = (srcCanvas: HTMLCanvasElement, filter: 'none' | 'grayscale' | 'doc_enhance'): string => {
    if (filter === 'none') {
      return srcCanvas.toDataURL('image/jpeg', 0.88);
    }
    const ctx = srcCanvas.getContext('2d');
    if (!ctx) return srcCanvas.toDataURL('image/jpeg', 0.88);
    const imgData = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (filter === 'grayscale') {
        d[i] = d[i + 1] = d[i + 2] = lum;
      } else {
        // Clean document scan enhancement: boost white background & sharpen ink contrast
        const boosted = Math.max(0, Math.min(255, (lum - 128) * 1.65 + 148));
        d[i] = d[i + 1] = d[i + 2] = boosted > 218 ? 255 : boosted;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return srcCanvas.toDataURL('image/jpeg', 0.86);
  };

  const handleConfirmCrop = () => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const canvas = cropper.getCroppedCanvas({
      maxWidth: 1600,
      maxHeight: 1600,
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
    });
    if (!canvas) return;
    const outUrl = applyFilterToCanvas(canvas, scanFilter);
    onConfirm(outUrl, `scan_${Date.now()}.jpg`);
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 2400 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 'min(94vw, 760px)', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <strong>{stage === 'camera' ? tx('拍摄扫描证件 / 图片', 'Camera Scan') : tx('裁切与扫描增强', 'Crop & Scan Enhance')}</strong>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose} aria-label={tx('关闭', 'Close')}>
            <X size={14} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1, minHeight: 280, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {stage === 'camera' ? (
            <div style={{ position: 'relative', width: '100%', height: 'min(56vh, 420px)', background: '#0f172a', borderRadius: 10, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {cameraErr ? (
                <div style={{ color: '#e2e8f0', padding: 20, textAlign: 'center', fontSize: 13 }}>{cameraErr}</div>
              ) : (
                <>
                  <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  <div className="iv-scan-frame-guide" aria-hidden="true" />
                </>
              )}
            </div>
          ) : (
            <div
              style={{
                width: '100%',
                height: 'min(56vh, 420px)',
                background: '#0f172a',
                borderRadius: 10,
                overflow: 'hidden',
                filter:
                  scanFilter === 'grayscale'
                    ? 'grayscale(1)'
                    : scanFilter === 'doc_enhance'
                      ? 'grayscale(1) contrast(1.65) brightness(1.08)'
                      : 'none',
              }}
            >
              <img ref={imgRef} src={sourceUrl} alt="crop-target" style={{ maxWidth: '100%', display: 'block' }} />
            </div>
          )}

          {stage === 'crop' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => cropperRef.current?.rotate(-90)}>
                <RotateCcw size={13} /> {tx('左旋 90°', 'Rotate Left')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => cropperRef.current?.rotate(90)}>
                <RotateCw size={13} /> {tx('右旋 90°', 'Rotate Right')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => cropperRef.current?.reset()}>
                {tx('重置选框', 'Reset')}
              </button>
              <span style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 4px' }} />
              <button type="button" className={`btn btn-sm ${scanFilter === 'none' ? 'btn-primary' : ''}`} onClick={() => setScanFilter('none')}>
                {tx('原图', 'Original')}
              </button>
              <button type="button" className={`btn btn-sm ${scanFilter === 'grayscale' ? 'btn-primary' : ''}`} onClick={() => setScanFilter('grayscale')}>
                {tx('灰度', 'Grayscale')}
              </button>
              <button type="button" className={`btn btn-sm ${scanFilter === 'doc_enhance' ? 'btn-primary' : ''}`} onClick={() => setScanFilter('doc_enhance')}>
                <Contrast size={13} /> {tx('扫描增强', 'Scan Enhance')}
              </button>
            </div>
          )}
        </div>

        <div className="modal-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          {stage === 'camera' ? (
            <>
              <button type="button" className="btn btn-sm" onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}>
                <SwitchCamera size={14} /> {tx('切换镜头', 'Flip Camera')}
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={onClose}>{tx('取消', 'Cancel')}</button>
                <button type="button" className="btn btn-sm btn-primary" disabled={Boolean(cameraErr)} onClick={handleCapture}>
                  <Camera size={14} /> {tx('拍照并裁切', 'Capture')}
                </button>
              </div>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-sm" onClick={() => setStage('camera')}>
                <Camera size={13} /> {tx('重新拍摄', 'Retake')}
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={onClose}>{tx('取消', 'Cancel')}</button>
                <button type="button" className="btn btn-sm btn-primary" onClick={handleConfirmCrop}>
                  <Check size={14} /> {tx('确认保存', 'Save Image')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
