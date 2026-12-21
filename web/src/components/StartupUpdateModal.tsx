import React, { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, Sparkles, X } from 'lucide-react';
import { CLIENT_APP_VERSION } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { UpdateManifest } from '../types';
import { useI18n } from '../i18n';
import { taskStatus } from '../utils/taskStatus';
import { useDialog } from './DialogContext';
import { dispatchOpenWebPreview } from './WebPreviewModal';

interface Props {
  manifest: UpdateManifest;
  targetVersion: string;
  onClose: () => void;
  onSkipVersion: (ver: string) => void;
}

export const StartupUpdateModal: React.FC<Props> = ({
  manifest,
  targetVersion,
  onClose,
  onSkipVersion,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{ filename: string; received: number; total: number; percent: number } | null>(null);
  const [errMsg, setErrMsg] = useState('');
  const taskIdRef = useRef<string>('');
  const errShownRef = useRef<boolean>(false);

  useEffect(() => {
    const onProgress = (payload: any) => {
      if (!payload) return;
      const received = Number(payload.received || 0);
      const total = Number(payload.total || 0);
      const percent = Number(payload.percent || (total > 0 ? Math.round((received * 100) / total) : 0));
      const filename = String(payload.filename || '');
      if (payload.error) {
        if (!errShownRef.current) {
          errShownRef.current = true;
          const msg = String(payload.error);
          setErrMsg(msg);
          dialog.toast(msg, 'error');
        }
        if (taskIdRef.current) {
          taskStatus.fail(taskIdRef.current, String(payload.error));
          taskIdRef.current = '';
        }
        setDownloading(false);
        setProgress(null);
        return;
      }
      setProgress({ filename, received, total, percent });
      if (payload.done) {
        if (taskIdRef.current) {
          taskStatus.finish(taskIdRef.current, tx(`更新包已就绪：${filename}`, `Update ready: ${filename}`));
          taskIdRef.current = '';
        }
        setDownloading(false);
        setProgress(null);
        dialog.toast(tx('更新包已下载，正在启动安装程序…', 'Update downloaded, launching installer…'), 'success');
      }
    };
    const onDom = (ev: Event) => onProgress((ev as CustomEvent).detail);
    window.addEventListener('logos-update-download-progress', onDom);
    const rt = (window as any)?.runtime;
    const unbindWails = rt?.EventsOn ? rt.EventsOn('logos-update-download-progress', onProgress) : undefined;
    return () => {
      window.removeEventListener('logos-update-download-progress', onDom);
      if (typeof unbindWails === 'function') unbindWails();
    };
  }, [dialog, tx]);

  const handleInstall = async () => {
    setErrMsg('');
    errShownRef.current = false;
    const isAndroid = Boolean(window.LogosAndroidBridge);
    const asset = IS_PORTABLE_EDITION
      ? manifest.portable || manifest.windows
      : isAndroid
        ? manifest.android
        : manifest.windows;
    const targetUrl = asset?.url || '';
    const filename =
      asset?.filename ||
      (IS_PORTABLE_EDITION
        ? `Logos-Portable-v${targetVersion}.exe`
        : isAndroid
          ? `Logos-v${targetVersion}.apk`
          : `Logos-v${targetVersion}-Setup.exe`);

    if (!targetUrl) {
      if (manifest.github_releases_url) {
        dispatchOpenWebPreview({
          url: manifest.github_releases_url,
          title: tx(`Logos v${targetVersion} 发行说明`, `Logos v${targetVersion} Releases`),
        });
      } else {
        dialog.toast(tx('未获取到直连更新包地址，请前往设置重试', 'No update package URL found'), 'warn');
      }
      return;
    }

    if (window.go?.main?.App?.DownloadAndOpenUpdate) {
      setDownloading(true);
      setProgress({ filename, received: 0, total: asset?.size_bytes || 0, percent: 0 });
      const tid = taskStatus.start({ title: tx(`下载更新 v${targetVersion}`, `Downloading v${targetVersion}`), detail: filename });
      taskIdRef.current = tid;
      try {
        await window.go.main.App.DownloadAndOpenUpdate(targetUrl, filename);
        taskStatus.finish(tid, tx(`已启动安装：${filename}`, `Launched: ${filename}`));
        taskIdRef.current = '';
        dialog.toast(
          IS_PORTABLE_EDITION
            ? tx('便携版新包已下载完成', 'Portable update downloaded')
            : tx('安装程序已启动，请按向导完成升级', 'Installer launched'),
          'success',
        );
      } catch (e: any) {
        const msg = e?.message || tx('下载更新失败', 'Failed to download update');
        if (!errShownRef.current) {
          errShownRef.current = true;
          setErrMsg(msg);
          dialog.toast(msg, 'error');
        }
        taskStatus.fail(tid, msg);
        taskIdRef.current = '';
      } finally {
        setDownloading(false);
        setProgress(null);
      }
      return;
    }

    if (window.LogosAndroidBridge?.downloadAndInstallUpdate) {
      setDownloading(true);
      setProgress({ filename, received: 0, total: asset?.size_bytes || 0, percent: 0 });
      taskIdRef.current = taskStatus.start({ title: tx(`应用内下载更新 v${targetVersion}`, `In-app Update v${targetVersion}`), detail: filename });
      try {
        window.LogosAndroidBridge.downloadAndInstallUpdate(targetUrl, filename);
      } catch (e: any) {
        setDownloading(false);
        setProgress(null);
        setErrMsg(e?.message || tx('调起应用内更新失败', 'Android update bridge failed'));
      }
      return;
    }

    if (manifest.github_releases_url) {
      dispatchOpenWebPreview({
        url: manifest.github_releases_url,
        title: tx(`Logos v${targetVersion} 发行说明`, `Logos v${targetVersion} Releases`),
      });
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 2600 }} onClick={() => !downloading && onClose()}>
      <div className="modal-card" style={{ maxWidth: 480, width: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} color="var(--accent)" />
            <strong>
              {IS_PORTABLE_EDITION
                ? tx(`发现便携版新版本 v${targetVersion}`, `Portable v${targetVersion} Available`)
                : tx(`发现 Logos 新版本 v${targetVersion}`, `Logos v${targetVersion} Available`)}
            </strong>
          </div>
          {!downloading && (
            <button type="button" className="btn btn-sm btn-icon" onClick={onClose} aria-label={tx('关闭', 'Close')}>
              <X size={14} />
            </button>
          )}
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            {tx(
              `当前版本：v${CLIENT_APP_VERSION}　→　最新版本：v${targetVersion}`,
              `Current: v${CLIENT_APP_VERSION} → Latest: v${targetVersion}`,
            )}
          </div>
          {manifest.changelog && (
            <div
              style={{
                maxHeight: 200,
                overflowY: 'auto',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg-elevated)',
                fontSize: 12.5,
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                color: 'var(--text)',
              }}
            >
              {manifest.changelog}
            </div>
          )}
          {progress && (
            <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{progress.filename}</span>
                <span>{progress.percent}%</span>
              </div>
              <div style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                <div style={{ width: `${Math.max(2, Math.min(100, progress.percent))}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.16s ease' }} />
              </div>
            </div>
          )}
          {errMsg && <div style={{ fontSize: 12, color: 'var(--danger, #dc2626)' }}>{errMsg}</div>}
        </div>
        <div className="modal-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" disabled={downloading} onClick={() => onSkipVersion(targetVersion)}>
              {tx('忽略此版本', 'Skip Version')}
            </button>
            {manifest.github_releases_url && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  dispatchOpenWebPreview({
                    url: manifest.github_releases_url!,
                    title: tx(`Logos v${targetVersion} 发行说明`, `Logos v${targetVersion} Releases`),
                  })
                }
              >
                <ExternalLink size={12} /> {tx('说明', 'Notes')}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-sm" disabled={downloading} onClick={onClose}>
              {tx('稍后提醒', 'Later')}
            </button>
            <button type="button" className="btn btn-sm btn-primary" disabled={downloading} onClick={() => void handleInstall()}>
              <Download size={13} /> {downloading ? tx('下载中…', 'Downloading…') : tx('立即下载更新', 'Update Now')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
