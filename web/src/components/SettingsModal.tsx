import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Cloud, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  api,
  CLIENT_APP_VERSION,
  getLegacyGuestLLM,
  getSavedUserLLM,
  saveUserLLM,
} from '../api';
import { CloudUser, CloudUserSettings, LLMModelInfo, SystemStatus, UpdateManifest } from '../types';
import { useDialog } from './DialogContext';

interface Props {
  cloudUser: CloudUser | null;
  onClose: () => void;
  onReconnected: () => void;
  onSettingsSynced?: (s: CloudUserSettings) => void;
}

const LLM_PRESETS = [
  { id: 'tokendance', name: 'TokenDance', url: 'https://tokendance.space/gateway/v1', model: 'deepseek-v4.1-flash' },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'ollama', name: 'Ollama', url: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
  { id: 'openai', name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'siliconflow', name: 'SiliconFlow', url: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-72B-Instruct' },
  { id: 'gemini', name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
];

const CAP_STYLE: Record<string, string> = {
  视觉: 'badge-ok',
  文字处理: 'badge-ok',
  推理: 'badge-warn',
  理科: '',
};

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

export const SettingsModal: React.FC<Props> = ({ cloudUser, onClose, onReconnected, onSettingsSynced }) => {
  const dialog = useDialog();
  const uid = cloudUser?.id || '';
  const savedUserLLM = getSavedUserLLM(uid);
  const guestFallback = uid ? getLegacyGuestLLM() : null;
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [provider, setProvider] = useState(savedUserLLM?.provider || 'deepseek');
  const [baseUrl, setBaseUrl] = useState(savedUserLLM?.base_url || 'https://api.deepseek.com/v1');
  const [apiKey, setApiKey] = useState(savedUserLLM?.api_key || savedUserLLM?.api_key_masked || '');
  const [hadAccountKey, setHadAccountKey] = useState(!!savedUserLLM?.api_key_set);
  const [model, setModel] = useState(savedUserLLM?.model || 'deepseek-chat');
  const [defaultPolicy, setDefaultPolicy] = useState(savedUserLLM?.default_policy || 'ask_always');

  const [modelsList, setModelsList] = useState<LLMModelInfo[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateManifest | null>(null);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [c, st] = await Promise.all([api.getConfig(), api.status()]);
        setStatus(st);
        if (uid) {
          try {
            const us = await api.getUserSettings();
            setProvider(us.llm_provider || c.llm_provider || 'deepseek');
            setBaseUrl(us.llm_base_url || c.llm_base_url || 'https://api.deepseek.com/v1');
            setModel(us.llm_model || c.llm_model || 'deepseek-chat');
            setApiKey(us.llm_api_key_masked || '');
            setHadAccountKey(!!us.llm_api_key_set);
            setDefaultPolicy(us.default_policy || c.default_policy || 'ask_always');
            saveUserLLM(
              {
                provider: us.llm_provider || c.llm_provider,
                base_url: us.llm_base_url || c.llm_base_url,
                model: us.llm_model || c.llm_model,
                api_key_set: us.llm_api_key_set,
                api_key_masked: us.llm_api_key_masked,
                default_policy: us.default_policy || c.default_policy,
              },
              uid,
            );
            return;
          } catch {
            // Fall back cleanly if offline
          }
        }
        const localOverride = getSavedUserLLM(uid);
        if (!localOverride) {
          setProvider(c.llm_provider);
          setBaseUrl(c.llm_base_url);
          setModel(c.llm_model);
          setApiKey(c.llm_api_key_masked || '');
          setDefaultPolicy(c.default_policy || 'ask_always');
        }
      } catch {
        // Offline or network hiccup
      }
    })();
  }, [uid]);

  const fetchModelsList = async () => {
    setErr('');
    setMsg('');
    setFetchingModels(true);
    try {
      const effectiveKey = apiKey && !apiKey.includes('****') ? apiKey : savedUserLLM?.api_key || apiKey;
      const list = await api.fetchModels(baseUrl, effectiveKey);
      setModelsList(list);
      setShowModelMenu(true);
      if (list.length === 0) {
        dialog.toast('接口未返回可用模型', 'warn');
      } else {
        dialog.toast(`已获取 ${list.length} 个模型`, 'success');
      }
    } catch (e: any) {
      setErr(e.message || '获取模型列表失败');
    } finally {
      setFetchingModels(false);
    }
  };

  const handleCheckUpdate = async () => {
    setErr('');
    setCheckingUpdate(true);
    try {
      const manifest = await api.checkUpdate();
      setUpdateInfo(manifest);
      const cmp = compareSemver(manifest.latest_version, CLIENT_APP_VERSION);
      if (cmp > 0) {
        dialog.toast(`发现新版本 v${manifest.latest_version}`, 'info');
      } else {
        dialog.toast(`当前已是最新版本 v${CLIENT_APP_VERSION}`, 'success');
      }
    } catch (e: any) {
      dialog.toast(e.message || '检查更新失败', 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const triggerDownloadUpdate = async () => {
    if (!updateInfo) return;
    const isAndroid = /Android/i.test(navigator.userAgent) || !!window.LogosAndroidBridge;
    const asset = isAndroid ? updateInfo.android : updateInfo.windows;
    const targetUrl = asset?.url || updateInfo.github_releases_url;
    const filename = asset?.filename || (isAndroid ? `Logos-v${updateInfo.latest_version}.apk` : `Logos-Setup-${updateInfo.latest_version}.exe`);

    if (window.go?.main?.App?.DownloadAndOpenUpdate && asset?.url) {
      setDownloadingUpdate(true);
      try {
        const out = await window.go.main.App.DownloadAndOpenUpdate(asset.url, filename);
        dialog.toast(`已下载并启动安装程序：${out}`, 'success');
      } catch (e: any) {
        dialog.toast(e.message || '更新下载失败', 'error');
      } finally {
        setDownloadingUpdate(false);
      }
      return;
    }
    if (window.LogosAndroidBridge?.openExternalUrl) {
      window.LogosAndroidBridge.openExternalUrl(targetUrl);
      return;
    }
    window.open(targetUrl, '_blank', 'noopener');
  };

  const saveConfig = async () => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const trimmedKey = apiKey.trim();
      const clearKey = hadAccountKey && trimmedKey === '';
      if (uid) {
        const res = await api.updateUserSettings({
          llm_provider: provider,
          llm_base_url: baseUrl.trim(),
          llm_model: model.trim(),
          default_policy: defaultPolicy,
          clear_api_key: clearKey,
          ...(trimmedKey && !trimmedKey.includes('****') ? { llm_api_key: trimmedKey } : {}),
        });
        setHadAccountKey(!!res.settings.llm_api_key_set);
        setApiKey(res.settings.llm_api_key_masked || '');
        saveUserLLM(
          {
            provider: res.settings.llm_provider,
            base_url: res.settings.llm_base_url,
            model: res.settings.llm_model,
            api_key_set: res.settings.llm_api_key_set,
            api_key_masked: res.settings.llm_api_key_masked,
            default_policy: res.settings.default_policy,
          },
          uid,
        );
        onSettingsSynced?.(res.settings);
      } else {
        saveUserLLM(
          {
            provider,
            base_url: baseUrl.trim(),
            api_key: trimmedKey && !trimmedKey.includes('****') ? trimmedKey : savedUserLLM?.api_key,
            model: model.trim(),
            default_policy: defaultPolicy,
          },
          '',
        );
        if (status && !status.cloud_mode) {
          const payload: Record<string, any> = {
            llm_provider: provider,
            llm_base_url: baseUrl.trim(),
            llm_model: model.trim(),
            default_policy: defaultPolicy,
          };
          if (trimmedKey && !trimmedKey.includes('****')) {
            payload.llm_api_key = trimmedKey;
          }
          await api.updateConfig(payload);
        }
      }
      setMsg(uid ? '已保存并同步至云端账号' : '已保存（本地模式）');
      onReconnected();
      dialog.toast(uid ? '模型设置已保存并同步至账号' : '模型设置已保存在本地', 'success');
    } catch (e: any) {
      setErr(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const filteredModels = modelsList.filter(
    (m) => !model.trim() || m.id.toLowerCase().includes(model.trim().toLowerCase()) || modelsList.some((x) => x.id === model.trim()),
  );
  const displayModels = filteredModels.length > 0 ? filteredModels : modelsList;
  const hasNewerVersion = updateInfo && compareSemver(updateInfo.latest_version, CLIENT_APP_VERSION) > 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>设置</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* AI Model Config (#15) */}
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong>模型配置</strong>
              {cloudUser ? (
                <span className="badge badge-ok" style={{ fontSize: 11 }}>
                  <Cloud size={11} /> 随账号同步（{cloudUser.display_name || cloudUser.username || cloudUser.email}）
                </span>
              ) : (
                <span className="badge" style={{ fontSize: 11 }}>仅保存在当前设备（登录后可跨端同步）</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {LLM_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`btn btn-sm ${provider === p.id ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setProvider(p.id);
                    setBaseUrl(p.url);
                    setModel(p.model);
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid-2">
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Base URL</label>
              <input className="input mono" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </div>
            <div style={{ position: 'relative' }}>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>模型名称</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <input
                    className="input mono"
                    value={model}
                    onFocus={() => modelsList.length > 0 && setShowModelMenu(true)}
                    onChange={(e) => {
                      setModel(e.target.value);
                      if (modelsList.length > 0) setShowModelMenu(true);
                    }}
                    placeholder="选择或输入模型名称"
                  />
                  {modelsList.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-icon"
                      style={{ position: 'absolute', right: 3, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, border: 'none', background: 'transparent' }}
                      onClick={() => setShowModelMenu((s) => !s)}
                      title="展开模型列表"
                    >
                      <ChevronDown size={14} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={fetchingModels}
                  onClick={fetchModelsList}
                  title="从当前 API 获取可用模型列表"
                >
                  <RefreshCw size={13} className={fetchingModels ? 'spin' : ''} /> {fetchingModels ? '获取中' : '获取模型'}
                </button>
              </div>

              {showModelMenu && displayModels.length > 0 && (
                <div className="model-dropdown">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 10px', borderBottom: '1px solid var(--border)', fontSize: 11, color: 'var(--text-faint)' }}>
                    <span>共 {displayModels.length} 个模型</span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 11 }} onClick={() => setShowModelMenu(false)}>
                      收起
                    </button>
                  </div>
                  {displayModels.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`model-option ${model === m.id ? 'active' : ''}`}
                      onClick={() => {
                        setModel(m.id);
                        setShowModelMenu(false);
                      }}
                    >
                      <span className="mono" style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.id}
                      </span>
                      <span style={{ display: 'flex', gap: 4, flexShrink: 0, flexWrap: 'wrap' }}>
                        {(m.capabilities || []).map((cap) => (
                          <span key={cap} className={`badge ${CAP_STYLE[cap] || ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                            {cap}
                          </span>
                        ))}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="form-grid-2">
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>API Key</label>
              <input
                className="input mono"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={hadAccountKey ? '已安全加密存储（留空保存可清除）' : 'sk-...'}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>新对话默认写入策略</label>
              <select className="select" value={defaultPolicy} onChange={(e) => setDefaultPolicy(e.target.value)}>
                <option value="ask_always">每次确认</option>
                <option value="ask_modify">仅新建自动允许</option>
                <option value="session_auto">会话自动允许</option>
              </select>
            </div>
          </div>

          {cloudUser && !hadAccountKey && guestFallback?.api_key && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)', fontSize: 12 }}>
              <span style={{ color: 'var(--text-muted)' }}>检测到当前设备存在本地访客 API 配置，可直接载入并同步至账号</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (guestFallback.provider) setProvider(guestFallback.provider);
                  if (guestFallback.base_url) setBaseUrl(guestFallback.base_url);
                  if (guestFallback.model) setModel(guestFallback.model);
                  if (guestFallback.api_key) setApiKey(guestFallback.api_key);
                  dialog.toast('已载入本机配置，请点击「保存」完成云端同步', 'info');
                }}
              >
                载入本地配置
              </button>
            </div>
          )}

          {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <span style={{ fontSize: 12.5, color: 'var(--ok)' }}>{msg}</span>
            <button className="btn btn-primary" disabled={saving} onClick={saveConfig}>
              <Check size={15} /> {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>

        {/* Version & Update Check (#13) */}
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={15} color="var(--accent)" />
              <strong>软件版本</strong>
              <span className="badge mono">v{CLIENT_APP_VERSION}</span>
            </div>
            <button type="button" className="btn btn-sm" disabled={checkingUpdate} onClick={handleCheckUpdate}>
              <RefreshCw size={13} className={checkingUpdate ? 'spin' : ''} /> {checkingUpdate ? '检查中...' : '检查更新'}
            </button>
          </div>

          {updateInfo && (
            <div style={{ paddingTop: 6, borderTop: '1px solid var(--border)', fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span>
                  服务端最新版本：<strong className="mono">v{updateInfo.latest_version}</strong>
                  {hasNewerVersion ? (
                    <span className="badge badge-warn" style={{ marginLeft: 8 }}>有新版本</span>
                  ) : (
                    <span className="badge badge-ok" style={{ marginLeft: 8 }}>已是最新</span>
                  )}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {hasNewerVersion && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={downloadingUpdate}
                      onClick={triggerDownloadUpdate}
                    >
                      <Download size={13} /> {downloadingUpdate ? '下载中...' : '立即更新'}
                    </button>
                  )}
                  <a className="btn btn-sm" href={updateInfo.github_releases_url} target="_blank" rel="noreferrer">
                    历史版本
                  </a>
                </div>
              </div>
              {updateInfo.changelog && (
                <div style={{ marginTop: 6, color: 'var(--text-muted)', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                  {updateInfo.changelog}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
