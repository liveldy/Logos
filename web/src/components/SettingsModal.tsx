import React, { useEffect, useState } from 'react';
import { Check, Cloud, Download, RefreshCw, Sparkles, X } from 'lucide-react';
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
  {
    id: 'tokendance',
    name: 'TokenDance',
    url: 'https://tokendance.space/gateway/v1',
    model: 'deepseek-v4.1-flash',
    models: ['deepseek-v4.1-flash', 'deepseek-v3.2', 'gpt-4o', 'claude-sonnet-4-5', 'gemini-2.5-flash'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'gpt',
    name: 'GPT (OpenAI)',
    url: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    models: ['gpt-5', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o4-mini'],
  },
  {
    id: 'qwen',
    name: 'Qwen (通义千问)',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    models: ['qwen3-max', 'qwen-plus', 'qwen-turbo', 'qwq-plus', 'qwen-vl-max', 'Qwen/Qwen2.5-72B-Instruct'],
  },
  {
    id: 'muse',
    name: 'Muse',
    url: 'https://api.muse.ai/v1',
    model: 'muse-chat',
    models: ['muse-pro', 'muse-chat', 'muse-reasoner', 'muse-vision'],
  },
  {
    id: 'claude',
    name: 'Claude (Anthropic)',
    url: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-5',
    models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  {
    id: 'glm',
    name: 'GLM (智谱清言)',
    url: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.5',
    models: ['glm-4.5', 'glm-4.5-air', 'glm-4-plus', 'glm-4v-plus', 'glm-z1-air'],
  },
  {
    id: 'grok',
    name: 'Grok (xAI)',
    url: 'https://api.x.ai/v1',
    model: 'grok-3',
    models: ['grok-4', 'grok-3', 'grok-3-mini', 'grok-2-vision-1212'],
  },
  {
    id: 'gemini',
    name: 'Gemini (Google)',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3-flash-preview'],
  },
  {
    id: 'ollama',
    name: 'Ollama (本地)',
    url: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b',
    models: ['qwen2.5:7b', 'qwen3:8b', 'deepseek-r1:7b', 'llama3.2:latest'],
  },
  {
    id: 'custom',
    name: '自定义模型',
    url: '',
    model: '',
    models: [],
  },
];

function normalizeProviderId(raw?: string): string {
  const low = (raw || '').trim().toLowerCase();
  if (!low) return 'deepseek';
  if (low === 'openai') return 'gpt';
  if (low === 'siliconflow' || low === 'dashscope') return 'qwen';
  if (LLM_PRESETS.some((p) => p.id === low)) return low;
  return 'custom';
}

const CAP_STYLE: Record<string, string> = {
  视觉: 'badge-ok',
  文字处理: 'badge-ok',
  推理: '',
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
  const [provider, setProvider] = useState(normalizeProviderId(savedUserLLM?.provider));
  const [baseUrl, setBaseUrl] = useState(savedUserLLM?.base_url || 'https://api.deepseek.com/v1');
  const [apiKey, setApiKey] = useState(savedUserLLM?.api_key || savedUserLLM?.api_key_masked || '');
  const [hadAccountKey, setHadAccountKey] = useState(!!savedUserLLM?.api_key_set);
  const [model, setModel] = useState(savedUserLLM?.model || 'deepseek-chat');
  const [defaultPolicy, setDefaultPolicy] = useState(savedUserLLM?.default_policy || 'ask_always');
  const [customModelInput, setCustomModelInput] = useState(false);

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
            setProvider(normalizeProviderId(us.llm_provider || c.llm_provider));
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
    const filename = asset?.filename || (isAndroid ? `Logos-v${updateInfo.latest_version}.apk` : `Logos-v${updateInfo.latest_version}-Setup.exe`);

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
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>设置</h3>
          <button className="btn btn-icon" onClick={onClose} title="关闭" aria-label="关闭">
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>模型平台</label>
              <select
                className="select"
                style={{ width: 'auto', minWidth: 170, padding: '5px 8px', fontSize: 12.5 }}
                value={normalizeProviderId(provider)}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setProvider(nextId);
                  const preset = LLM_PRESETS.find((x) => x.id === nextId);
                  if (preset && nextId !== 'custom') {
                    setBaseUrl(preset.url);
                    setModel(preset.model);
                    setCustomModelInput(false);
                  } else if (nextId === 'custom') {
                    setCustomModelInput(true);
                  }
                  setModelsList([]);
                  setShowModelMenu(false);
                }}
              >
                {LLM_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(() => {
            const activePreset = LLM_PRESETS.find((p) => p.id === normalizeProviderId(provider));
            const presetModels: LLMModelInfo[] = (activePreset?.models || []).map((id) => ({
              id,
              owned_by: activePreset?.name || provider,
              capabilities: [],
            }));
            const mergedMap = new Map<string, LLMModelInfo>();
            for (const m of displayModels) mergedMap.set(m.id, m);
            for (const pm of presetModels) {
              if (!mergedMap.has(pm.id)) mergedMap.set(pm.id, pm);
            }
            const combinedModels = Array.from(mergedMap.values());
            const isListedModel = combinedModels.some((m) => m.id === model);
            const showCustomBox = customModelInput || provider === 'custom' || (!!model && !isListedModel);

            return (
              <div className="form-grid-2">
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Base URL</label>
                  <input
                    className="input mono"
                    value={baseUrl}
                    placeholder="https://api.example.com/v1"
                    onChange={(e) => setBaseUrl(e.target.value)}
                  />
                </div>
                <div style={{ position: 'relative' }}>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>模型选择</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select
                      className="select mono"
                      style={{ flex: 1, minWidth: 0 }}
                      value={showCustomBox || !isListedModel ? '__custom__' : model}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__custom__') {
                          setCustomModelInput(true);
                        } else {
                          setCustomModelInput(false);
                          setModel(val);
                        }
                      }}
                    >
                      {combinedModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}{m.capabilities && m.capabilities.length > 0 ? ` (${m.capabilities.join(' · ')})` : ''}
                        </option>
                      ))}
                      <option value="__custom__">+ 自定义输入模型 ID...</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={fetchingModels}
                      onClick={fetchModelsList}
                      title="从当前 API 获取实时可用模型列表"
                    >
                      <RefreshCw size={13} className={fetchingModels ? 'spin' : ''} /> {fetchingModels ? '获取中' : '拉取'}
                    </button>
                  </div>
                  {showCustomBox && (
                    <input
                      className="input mono"
                      style={{ marginTop: 6 }}
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="输入自定义模型名称，如 gpt-5 / claude-sonnet-4-5"
                    />
                  )}
                  {showModelMenu && displayModels.length > 0 && (
                    <div className="model-dropdown">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 10px', borderBottom: '1px solid var(--border)', fontSize: 11, color: 'var(--text-faint)' }}>
                        <span>已从接口获取 {displayModels.length} 个模型</span>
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
                            setCustomModelInput(false);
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
            );
          })()}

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
