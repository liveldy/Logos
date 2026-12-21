import React, { useCallback, useEffect, useRef, useState } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { computeHomography } from '../utils/perspectiveWarp';
import {
  Camera,
  Check,
  Contrast,
  Crop,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface Point {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

type Quad = [Point, Point, Point, Point]; // TL, TR, BR, BL
type ScanFilter = 'none' | 'color_enhance' | 'grayscale_shadow' | 'doc_bw';

interface Props {
  initialImageUrl?: string | null;
  startWithCamera?: boolean;
  onConfirm: (dataUrl: string, name: string, autoFillAI?: boolean) => void;
  onClose: () => void;
  showAutoFillButton?: boolean;
}

const DEFAULT_QUAD: Quad = [
  { x: 0.06, y: 0.06 },
  { x: 0.94, y: 0.06 },
  { x: 0.94, y: 0.94 },
  { x: 0.06, y: 0.94 },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function rotateDataUrl90(dataUrl: string, dir: -1 | 1): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.height;
      c.height = img.width;
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((dir * Math.PI) / 2);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      resolve(c.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Lightweight pure-JS document edge auto-detection using luminance gradient + quadrant extrema.
 * Works offline on desktop & mobile without OpenCV WASM bloat.
 */
function detectDocumentQuad(img: HTMLImageElement): Quad {
  try {
    const maxDim = 220;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(40, Math.round((img.naturalWidth || 300) * scale));
    const h = Math.max(40, Math.round((img.naturalHeight || 200) * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return DEFAULT_QUAD;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i += 1) {
      gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    }

    // Sobel magnitude threshold to pick strong edge pixels of the card/document
    const mags = new Float32Array(w * h);
    let sum = 0;
    let cnt = 0;
    for (let y = 2; y < h - 2; y += 1) {
      for (let x = 2; x < w - 2; x += 1) {
        const idx = y * w + x;
        const gx =
          -gray[idx - w - 1] + gray[idx - w + 1] -
          2 * gray[idx - 1] + 2 * gray[idx + 1] -
          gray[idx + w - 1] + gray[idx + w + 1];
        const gy =
          -gray[idx - w - 1] - 2 * gray[idx - w] - gray[idx - w + 1] +
          gray[idx + w - 1] + 2 * gray[idx + w] + gray[idx + w + 1];
        const m = Math.hypot(gx, gy);
        mags[idx] = m;
        sum += m;
        cnt += 1;
      }
    }
    const avg = sum / Math.max(1, cnt);
    const thresh = Math.max(38, avg * 2.1);

    // Pick extremal edge points for TL (min x+y), TR (max x-y), BR (max x+y), BL (min x-y)
    let bestTL = { x: w * 0.08, y: h * 0.08, score: Infinity };
    let bestTR = { x: w * 0.92, y: h * 0.08, score: -Infinity };
    let bestBR = { x: w * 0.92, y: h * 0.92, score: -Infinity };
    let bestBL = { x: w * 0.08, y: h * 0.92, score: Infinity };
    let hits = 0;

    for (let y = 3; y < h - 3; y += 1) {
      for (let x = 3; x < w - 3; x += 1) {
        if (mags[y * w + x] < thresh) continue;
        hits += 1;
        const sSum = x + y;
        const sDiff = x - y;
        if (x < w * 0.48 && y < h * 0.48 && sSum < bestTL.score) bestTL = { x, y, score: sSum };
        if (x > w * 0.52 && y < h * 0.48 && sDiff > bestTR.score) bestTR = { x, y, score: sDiff };
        if (x > w * 0.52 && y > h * 0.52 && sSum > bestBR.score) bestBR = { x, y, score: sSum };
        if (x < w * 0.48 && y > h * 0.52 && sDiff < bestBL.score) bestBL = { x, y, score: sDiff };
      }
    }
    if (hits < 40) return DEFAULT_QUAD;

    // Validate quad covers a reasonable area (>18%)
    const quadW = Math.min(bestTR.x, bestBR.x) - Math.max(bestTL.x, bestBL.x);
    const quadH = Math.min(bestBL.y, bestBR.y) - Math.max(bestTL.y, bestTR.y);
    if (quadW < w * 0.25 || quadH < h * 0.25) return DEFAULT_QUAD;

    return [
      { x: clamp01(bestTL.x / w), y: clamp01(bestTL.y / h) },
      { x: clamp01(bestTR.x / w), y: clamp01(bestTR.y / h) },
      { x: clamp01(bestBR.x / w), y: clamp01(bestBR.y / h) },
      { x: clamp01(bestBL.x / w), y: clamp01(bestBL.y / h) },
    ];
  } catch {
    return DEFAULT_QUAD;
  }
}

/**
 * Integral-image Bradley adaptive thresholding & uneven illumination removal for crisp CamScanner-grade output.
 */
function applyScanFilters(
  canvas: HTMLCanvasElement,
  filter: ScanFilter,
  brightness: number, // -50..50
  contrast: number,   // -50..50
) {
  if (filter === 'none' && brightness === 0 && contrast === 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const brightShift = brightness * 1.9;
  const cFactor = (259 * (contrast * 2.2 + 255)) / (255 * (259 - contrast * 2.2));

  const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

  if (filter === 'none') {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp255(cFactor * (d[i] + brightShift - 128) + 128);
      d[i + 1] = clamp255(cFactor * (d[i + 1] + brightShift - 128) + 128);
      d[i + 2] = clamp255(cFactor * (d[i + 2] + brightShift - 128) + 128);
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  // Compute luminance + integral image for fast local background estimation (shadow removal)
  const gray = new Float32Array(w * h);
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      gray[y * w + x] = lum;
      rowSum += lum;
      integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum;
    }
  }

  const winR = Math.max(12, Math.round(Math.min(w, h) * 0.045));
  const localMean = (x: number, y: number): number => {
    const x1 = Math.max(0, x - winR);
    const y1 = Math.max(0, y - winR);
    const x2 = Math.min(w - 1, x + winR);
    const y2 = Math.min(h - 1, y + winR);
    const area = (x2 - x1 + 1) * (y2 - y1 + 1);
    const s =
      integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
      integral[y1 * (w + 1) + (x2 + 1)] -
      integral[(y2 + 1) * (w + 1) + x1] +
      integral[y1 * (w + 1) + x1];
    return s / Math.max(1, area);
  };

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const pIdx = y * w + x;
      const i = pIdx * 4;
      const lum = gray[pIdx];
      const bg = Math.max(36, localMean(x, y));

      if (filter === 'doc_bw') {
        // Bradley adaptive local thresholding + soft antialias edge
        const ratio = lum / bg;
        let out = ratio < 0.87 ? Math.max(0, (ratio - 0.55) * 260) : 255;
        out = clamp255(cFactor * (out + brightShift - 128) + 128);
        d[i] = d[i + 1] = d[i + 2] = out;
      } else if (filter === 'grayscale_shadow') {
        // Divide out uneven illumination shadow cleanly
        const norm = (lum / bg) * 238;
        const val = clamp255(cFactor * ((norm > 224 ? 255 : norm) + brightShift - 128) + 128);
        d[i] = d[i + 1] = d[i + 2] = val;
      } else {
        // Color Enhance (CamScanner Magic Color): preserve ink/stamp hues while flattening paper shadows to crisp white
        const gain = Math.min(2.6, 240 / bg);
        let r = d[i] * gain;
        let g = d[i + 1] * gain;
        let b = d[i + 2] * gain;
        // Slight saturation lift so colored seals/text stay vivid
        const m = (r + g + b) / 3;
        r = m + (r - m) * 1.18;
        g = m + (g - m) * 1.18;
        b = m + (b - m) * 1.18;
        if (m > 226) {
          const lift = Math.min(1, (m - 226) / 28);
          r = r + (255 - r) * lift;
          g = g + (255 - g) * lift;
          b = b + (255 - b) * lift;
        }
        d[i] = clamp255(cFactor * (r + brightShift - 128) + 128);
        d[i + 1] = clamp255(cFactor * (g + brightShift - 128) + 128);
        d[i + 2] = clamp255(cFactor * (b + brightShift - 128) + 128);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Warp quad region of source image into a flat rectangular canvas using `perspective-transform`.
 */
function warpQuadToCanvas(img: HTMLImageElement, quad: Quad, maxDim = 1440): HTMLCanvasElement {
  const sw = img.naturalWidth || 800;
  const sh = img.naturalHeight || 600;
  const src = quad.map((p) => ({ x: p.x * sw, y: p.y * sh }));

  const topW = Math.hypot(src[1].x - src[0].x, src[1].y - src[0].y);
  const botW = Math.hypot(src[2].x - src[3].x, src[2].y - src[3].y);
  const leftH = Math.hypot(src[3].x - src[0].x, src[3].y - src[0].y);
  const rightH = Math.hypot(src[2].x - src[1].x, src[2].y - src[1].y);

  let outW = Math.max(80, Math.round(Math.max(topW, botW)));
  let outH = Math.max(80, Math.round(Math.max(leftH, rightH)));
  const scale = Math.min(1, maxDim / Math.max(outW, outH));
  outW = Math.max(80, Math.round(outW * scale));
  outH = Math.max(80, Math.round(outH * scale));

  // Read source pixels
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sCtx = srcCanvas.getContext('2d')!;
  sCtx.drawImage(img, 0, 0, sw, sh);
  const srcData = sCtx.getImageData(0, 0, sw, sh).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const oCtx = outCanvas.getContext('2d')!;
  const outImg = oCtx.createImageData(outW, outH);
  const dstData = outImg.data;

  // Map destination rectangle -> source quad using strict-mode-safe 4-point homography
  const c = computeHomography(
    [0, 0, outW, 0, outW, outH, 0, outH],
    [src[0].x, src[0].y, src[1].x, src[1].y, src[2].x, src[2].y, src[3].x, src[3].y],
  );

  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const denom = c[6] * x + c[7] * y + 1;
      const sx = (c[0] * x + c[1] * y + c[2]) / denom;
      const sy = (c[3] * x + c[4] * y + c[5]) / denom;
      const dIdx = (y * outW + x) * 4;
      if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) {
        dstData[dIdx] = dstData[dIdx + 1] = dstData[dIdx + 2] = 255;
        dstData[dIdx + 3] = 255;
        continue;
      }
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const dx = sx - x0;
      const dy = sy - y0;
      const idx00 = (y0 * sw + x0) * 4;
      const idx10 = idx00 + 4;
      const idx01 = idx00 + sw * 4;
      const idx11 = idx01 + 4;
      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;
      dstData[dIdx] = srcData[idx00] * w00 + srcData[idx10] * w10 + srcData[idx01] * w01 + srcData[idx11] * w11;
      dstData[dIdx + 1] = srcData[idx00 + 1] * w00 + srcData[idx10 + 1] * w10 + srcData[idx01 + 1] * w01 + srcData[idx11 + 1] * w11;
      dstData[dIdx + 2] = srcData[idx00 + 2] * w00 + srcData[idx10 + 2] * w10 + srcData[idx01 + 2] * w01 + srcData[idx11 + 2] * w11;
      dstData[dIdx + 3] = 255;
    }
  }
  oCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Open-source powered (`perspective-transform` + `cropperjs`) camera capture, 4-corner perspective warp,
 * edge auto-detection, shadow removal, and adaptive B&W / color document scan enhancement modal.
 */
export const ImageScanCropModal: React.FC<Props> = ({
  initialImageUrl = null,
  startWithCamera = false,
  onConfirm,
  onClose,
  showAutoFillButton = false,
}) => {
  const { tx } = useI18n();
  const [stage, setStage] = useState<'camera' | 'perspective' | 'crop' | 'enhance'>(
    startWithCamera && !initialImageUrl ? 'camera' : 'perspective',
  );
  const [sourceUrl, setSourceUrl] = useState<string>(initialImageUrl || '');
  const [quad, setQuad] = useState<Quad>(DEFAULT_QUAD);
  const [warpedUrl, setWarpedUrl] = useState<string>('');
  const [scanFilter, setScanFilter] = useState<ScanFilter>('color_enhance');
  const [brightness, setBrightness] = useState<number>(0);
  const [contrast, setContrast] = useState<number>(8);
  const [cameraErr, setCameraErr] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [processing, setProcessing] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileFallbackRef = useRef<HTMLInputElement>(null);
  const imgCropRef = useRef<HTMLImageElement>(null);
  const cropperRef = useRef<Cropper | null>(null);
  const perspImgRef = useRef<HTMLImageElement>(null);
  const enhanceCanvasRef = useRef<HTMLCanvasElement>(null);
  const enhanceBaseImgRef = useRef<HTMLImageElement | null>(null);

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
      setCameraErr(tx('当前环境不支持直接调用摄像头，可点击下方「从本地选择图片」上传。', 'Camera API unavailable. Pick a local image below.'));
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
        setCameraErr(
          tx(
            `无法打开摄像头（${err?.message || '权限被拒绝或未检测到设备'}），请检查权限或从本地选择图片。`,
            `Camera unavailable (${err?.message || 'permission denied'}). Check permissions or pick a local image.`,
          ),
        );
      });
    return () => {
      alive = false;
      stopCamera();
    };
  }, [stage, facingMode, tx]);

  useEffect(() => {
    if (stage !== 'crop' || !sourceUrl || !imgCropRef.current) return;
    cropperRef.current?.destroy();
    const cropper = new Cropper(imgCropRef.current, {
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

  const handleLoadSourceIntoPersp = useCallback((url: string) => {
    const img = new Image();
    img.onload = () => setQuad(detectDocumentQuad(img));
    img.src = url;
  }, []);

  useEffect(() => {
    if (initialImageUrl) {
      setSourceUrl(initialImageUrl);
      handleLoadSourceIntoPersp(initialImageUrl);
    }
  }, [initialImageUrl, handleLoadSourceIntoPersp]);

  // Live preview render for Enhance stage
  useEffect(() => {
    if (stage !== 'enhance' || !warpedUrl) return;
    const render = (img: HTMLImageElement) => {
      const c = enhanceCanvasRef.current;
      if (!c) return;
      const maxPrev = 1080;
      const sc = Math.min(1, maxPrev / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      c.width = Math.max(80, Math.round((img.naturalWidth || 800) * sc));
      c.height = Math.max(80, Math.round((img.naturalHeight || 600) * sc));
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      applyScanFilters(c, scanFilter, brightness, contrast);
    };
    if (enhanceBaseImgRef.current && enhanceBaseImgRef.current.src === warpedUrl) {
      render(enhanceBaseImgRef.current);
      return;
    }
    const img = new Image();
    img.onload = () => {
      enhanceBaseImgRef.current = img;
      render(img);
    };
    img.src = warpedUrl;
  }, [stage, warpedUrl, scanFilter, brightness, contrast]);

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
    handleLoadSourceIntoPersp(captured);
    setStage('perspective');
  };

  const handleRotateSource = async (dir: -1 | 1) => {
    if (!sourceUrl) return;
    if (stage === 'crop' && cropperRef.current) {
      cropperRef.current.rotate(dir * 90);
      return;
    }
    const rotated = await rotateDataUrl90(sourceUrl, dir);
    setSourceUrl(rotated);
    handleLoadSourceIntoPersp(rotated);
    if (stage === 'enhance' && warpedUrl) {
      const rw = await rotateDataUrl90(warpedUrl, dir);
      enhanceBaseImgRef.current = null;
      setWarpedUrl(rw);
    }
  };

  const handleCornerPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx === null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
    const ny = clamp01((e.clientY - rect.top) / Math.max(1, rect.height));
    setQuad((prev) => {
      const next = [...prev] as Quad;
      next[dragIdx] = { x: nx, y: ny };
      return next;
    });
  };

  const handleAutoDetect = () => {
    if (!perspImgRef.current) return;
    setQuad(detectDocumentQuad(perspImgRef.current));
  };

  const handleGoEnhance = async () => {
    setProcessing(true);
    try {
      await new Promise((r) => setTimeout(r, 16));
      if (stage === 'crop' && cropperRef.current) {
        const c = cropperRef.current.getCroppedCanvas({
          maxWidth: 1440,
          maxHeight: 1440,
          imageSmoothingEnabled: true,
          imageSmoothingQuality: 'high',
        });
        if (!c) return;
        const url = c.toDataURL('image/jpeg', 0.9);
        enhanceBaseImgRef.current = null;
        setWarpedUrl(url);
        setStage('enhance');
        return;
      }
      if (perspImgRef.current) {
        const warped = warpQuadToCanvas(perspImgRef.current, quad, 1440);
        const url = warped.toDataURL('image/jpeg', 0.92);
        enhanceBaseImgRef.current = null;
        setWarpedUrl(url);
        setStage('enhance');
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveFinal = async (autoFillAI = false) => {
    setProcessing(true);
    try {
      let baseUrl = warpedUrl;
      if (stage === 'crop' && cropperRef.current) {
        const c = cropperRef.current.getCroppedCanvas({ maxWidth: 1440, maxHeight: 1440, imageSmoothingQuality: 'high' });
        if (!c) return;
        applyScanFilters(c, scanFilter, brightness, contrast);
        onConfirm(c.toDataURL('image/jpeg', 0.82), `scan_${Date.now()}.jpg`, autoFillAI);
        return;
      }
      if (stage === 'perspective' && perspImgRef.current) {
        const warped = warpQuadToCanvas(perspImgRef.current, quad, 1440);
        applyScanFilters(warped, scanFilter, brightness, contrast);
        onConfirm(warped.toDataURL('image/jpeg', 0.82), `scan_${Date.now()}.jpg`, autoFillAI);
        return;
      }
      if (!baseUrl) return;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const sc = Math.min(1, 1440 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        c.width = Math.max(80, Math.round((img.naturalWidth || 800) * sc));
        c.height = Math.max(80, Math.round((img.naturalHeight || 600) * sc));
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        applyScanFilters(c, scanFilter, brightness, contrast);
        onConfirm(c.toDataURL('image/jpeg', 0.82), `scan_${Date.now()}.jpg`, autoFillAI);
      };
      img.src = baseUrl;
    } finally {
      setProcessing(false);
    }
  };

  const quadPtsStr = quad.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');

  return (
    <div className="modal-backdrop" style={{ zIndex: 2400 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 'min(96vw, 820px)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong>
              {stage === 'camera'
                ? tx('拍摄扫描证件 / 图片', 'Camera Scan')
                : stage === 'perspective'
                  ? tx('四角透视拉伸矫正', '4-Corner Perspective Warp')
                  : stage === 'crop'
                    ? tx('矩形裁切', 'Rectangle Crop')
                    : tx('扫描后处理与增强', 'Scan Enhance')}
            </strong>
            {stage !== 'camera' && (
              <div style={{ display: 'inline-flex', gap: 4 }}>
                <button type="button" className={`btn btn-sm ${stage === 'perspective' ? 'btn-primary' : ''}`} onClick={() => setStage('perspective')}>
                  <Scan size={12} /> {tx('拉伸矫正', 'Warp')}
                </button>
                <button type="button" className={`btn btn-sm ${stage === 'crop' ? 'btn-primary' : ''}`} onClick={() => setStage('crop')}>
                  <Crop size={12} /> {tx('矩形裁切', 'Crop')}
                </button>
                <button type="button" className={`btn btn-sm ${stage === 'enhance' ? 'btn-primary' : ''}`} onClick={() => void handleGoEnhance()}>
                  <Contrast size={12} /> {tx('扫描增强', 'Enhance')}
                </button>
              </div>
            )}
          </div>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose} aria-label={tx('关闭', 'Close')}>
            <X size={14} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1, minHeight: 280, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {stage === 'camera' && (
            <div style={{ position: 'relative', width: '100%', height: 'min(56vh, 440px)', background: '#0f172a', borderRadius: 10, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {cameraErr ? (
                <div style={{ color: '#e2e8f0', padding: 20, textAlign: 'center', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
                  <div>{cameraErr}</div>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => fileFallbackRef.current?.click()}>
                    <ImagePlus size={14} /> {tx('从本地选择图片', 'Pick Local Image')}
                  </button>
                </div>
              ) : (
                <>
                  <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  <div className="iv-scan-frame-guide" aria-hidden="true" />
                </>
              )}
              <input
                ref={fileFallbackRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const url = typeof reader.result === 'string' ? reader.result : '';
                    if (!url) return;
                    stopCamera();
                    setSourceUrl(url);
                    handleLoadSourceIntoPersp(url);
                    setStage('perspective');
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>
          )}

          {stage === 'perspective' && (
            <div style={{ position: 'relative', width: '100%', height: 'min(54vh, 420px)', background: '#0f172a', borderRadius: 10, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', touchAction: 'none', userSelect: 'none' }}>
              <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', maxHeight: '100%' }}>
                <img
                  ref={perspImgRef}
                  src={sourceUrl}
                  alt="warp-target"
                  draggable={false}
                  style={{ display: 'block', maxWidth: '100%', maxHeight: 'min(54vh, 420px)', objectFit: 'contain', userSelect: 'none' }}
                />
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', cursor: dragIdx !== null ? 'grabbing' : 'default', touchAction: 'none' }}
                  onPointerMove={handleCornerPointerMove}
                  onPointerUp={() => setDragIdx(null)}
                  onPointerCancel={() => setDragIdx(null)}
                  onPointerLeave={() => setDragIdx(null)}
                >
                  <polygon
                    points={quadPtsStr}
                    fill="rgba(37, 99, 235, 0.14)"
                    stroke="#3b82f6"
                    strokeWidth="0.6"
                  />
                  {quad.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x * 100}
                      cy={pt.y * 100}
                      r="3.2"
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth="0.9"
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                        setDragIdx(idx);
                      }}
                    />
                  ))}
                </svg>
              </div>
            </div>
          )}

          {stage === 'crop' && (
            <div style={{ width: '100%', height: 'min(54vh, 420px)', background: '#0f172a', borderRadius: 10, overflow: 'hidden' }}>
              <img ref={imgCropRef} src={sourceUrl} alt="crop-target" style={{ maxWidth: '100%', display: 'block' }} />
            </div>
          )}

          {stage === 'enhance' && (
            <div style={{ width: '100%', height: 'min(52vh, 400px)', background: '#0f172a', borderRadius: 10, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 }}>
              <canvas ref={enhanceCanvasRef} style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 6, background: '#fff' }} />
            </div>
          )}

          {/* Controls row */}
          {stage === 'perspective' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={handleAutoDetect}>
                <Scan size={13} /> {tx('自动边缘', 'Auto Detect')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setQuad(DEFAULT_QUAD)}>
                {tx('重置四角', 'Reset Corners')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void handleRotateSource(-1)}>
                <RotateCcw size={13} /> {tx('左旋 90°', 'Left 90°')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void handleRotateSource(1)}>
                <RotateCw size={13} /> {tx('右旋 90°', 'Right 90°')}
              </button>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                {tx('拖动四个圆点对齐文档边缘', 'Drag the 4 handles to align document edges')}
              </span>
            </div>
          )}

          {stage === 'crop' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => void handleRotateSource(-1)}>
                <RotateCcw size={13} /> {tx('左旋 90°', 'Left 90°')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void handleRotateSource(1)}>
                <RotateCw size={13} /> {tx('右旋 90°', 'Right 90°')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => cropperRef.current?.reset()}>
                {tx('重置选框', 'Reset')}
              </button>
            </div>
          )}

          {stage === 'enhance' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {([
                  ['none', tx('原图', 'Original')],
                  ['color_enhance', tx('高清彩扫', 'Magic Color')],
                  ['grayscale_shadow', tx('灰度去阴影', 'Gray De-shadow')],
                  ['doc_bw', tx('增强黑白', 'Sharp B&W')],
                ] as Array<[ScanFilter, string]>).map(([k, lbl]) => (
                  <button key={k} type="button" className={`btn btn-sm ${scanFilter === k ? 'btn-primary' : ''}`} onClick={() => setScanFilter(k)}>
                    {lbl}
                  </button>
                ))}
                <button type="button" className="btn btn-sm" onClick={() => void handleRotateSource(-1)}>
                  <RotateCcw size={13} />
                </button>
                <button type="button" className="btn btn-sm" onClick={() => void handleRotateSource(1)}>
                  <RotateCw size={13} />
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 160 }}>
                  <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx('亮度', 'Brightness')}</span>
                  <input type="range" min={-50} max={50} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} style={{ flex: 1 }} />
                  <span className="mono" style={{ width: 28, textAlign: 'right' }}>{brightness}</span>
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 160 }}>
                  <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx('对比度', 'Contrast')}</span>
                  <input type="range" min={-50} max={50} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} style={{ flex: 1 }} />
                  <span className="mono" style={{ width: 28, textAlign: 'right' }}>{contrast}</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          {stage === 'camera' ? (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}>
                  <SwitchCamera size={14} /> {tx('切换镜头', 'Flip Camera')}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => fileFallbackRef.current?.click()}>
                  <ImagePlus size={14} /> {tx('本地图片', 'Local File')}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={onClose}>{tx('取消', 'Cancel')}</button>
                <button type="button" className="btn btn-sm btn-primary" disabled={Boolean(cameraErr)} onClick={handleCapture}>
                  <Camera size={14} /> {tx('拍照并矫正', 'Capture')}
                </button>
              </div>
            </>
          ) : stage === 'enhance' ? (
            <>
              <button type="button" className="btn btn-sm" onClick={() => setStage('perspective')}>
                <Scan size={13} /> {tx('重新拉角', 'Adjust Corners')}
              </button>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={onClose}>{tx('取消', 'Cancel')}</button>
                {showAutoFillButton && (
                  <button type="button" className="btn btn-sm" disabled={processing} onClick={() => void handleSaveFinal(true)}>
                    <Sparkles size={13} /> {tx('保存并 AI 填表', 'Save & AI Fill')}
                  </button>
                )}
                <button type="button" className="btn btn-sm btn-primary" disabled={processing} onClick={() => void handleSaveFinal(false)}>
                  <Check size={14} /> {tx('保存扫描件', 'Save Scan')}
                </button>
              </div>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-sm" onClick={() => setStage('camera')}>
                <Camera size={13} /> {tx('重新拍摄', 'Retake')}
              </button>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={onClose}>{tx('取消', 'Cancel')}</button>
                <button type="button" className="btn btn-sm" disabled={processing} onClick={() => void handleSaveFinal(false)}>
                  {tx('直接保存', 'Save Direct')}
                </button>
                <button type="button" className="btn btn-sm btn-primary" disabled={processing} onClick={() => void handleGoEnhance()}>
                  <Contrast size={13} /> {tx('下一步：增强扫描', 'Next: Enhance')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
