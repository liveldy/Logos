import React, { useEffect, useState } from 'react';
import { Check, Cloud, RefreshCw, Server, Smartphone, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  api,
  getCloudServerUrl,
  getDefaultServerUrl,
  getSavedUserLLM,
  saveUserLLM,
  setCloudServerUrl,
  setServerUrl,
} from '../api';
import { SystemConfig, SystemStatus } from '../types';

interface Props {
  onClose: () => void;
  onReconnected: () => void;
}

const LLM_PRESETS = [
  { id: 'tokendance', name: 'TokenDance', url: 'https://tokendance.space/gateway/v1', model: 'deepseek-v4.1-flash' },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'ollama', name: 'Ollama (本地)', url: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
  { id: 'openai', name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'siliconflow', name: 'SiliconFlow (硅基流动)', url: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-72B-Instruct' },
  {
    id: 'gemini',
    name: 'Gemini (OpenAI兼容)',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
  },
];

export const SettingsModal: React.FC<Props> = ({ onClose, onReconnected }) => {
  const savedUserLLM = getSavedUserLLM();
  const [endpoint, setEndpoint] = useState(getDefaultServerUrl());
  const [cloudUrl, setCloudUrlInput] = useState(getCloudServerUrl());
  const [cfg, setCfg] = useState<SystemConfig | null>(null);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [provider, setProvider] = useState(savedUserLLM?.provider || 'deepseek');
  const [baseUrl, setBaseUrl] = useState(savedUserLLM?.base_url || 'https://api.deepseek.com/v1');
  const [apiKey, setApiKey] = useState(savedUserLLM?.api_key || '');
  const [model, setModel] = useState(savedUserLLM?.model || 'deepseek-chat');
  const [searxngUrl, setSearxngUrl] = useState('http://127.0.0.1:8888');
  const [defaultPolicy, setDefaultPolicy] = useState('ask_always');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setErr('');
    try {
      const [c, st] = await Promise.all([api.getConfig(), api.status()]);
      setCfg(c);
      setStatus(st);
      const localOverride = getSavedUserLLM();
      setProvider(localOverride?.provider || c.llm_provider);
      setBaseUrl(localOverride?.base_url || c.llm_base_url);
      setModel(localOverride?.model || c.llm_model);
      setApiKey(localOverride?.api_key || c.llm_api_key_masked || '');
      setSearxngUrl(c.searxng_url || '');
      setDefaultPolicy(c.default_policy || 'ask_always');
    } catch (e: any) {
      setErr(`无法连接服务端 (${getDefaultServerUrl()}): ${e.message}`);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const applyEndpoint = async () => {
    setServerUrl(endpoint);
    setCloudServerUrl(cloudUrl);
    await load();
    onReconnected();
  };

  const saveConfig = async () => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      setCloudServerUrl(cloudUrl);
      // Save user's LLM config locally on client so cloud multi-user chats work per-user too
      saveUserLLM({
        provider,
        base_url: baseUrl,
        api_key: apiKey && !apiKey.includes('****') ? apiKey : savedUserLLM?.api_key,
        model,
      });

      if (!status?.cloud_mode) {
        const payload: Record<string, any> = {
          llm_provider: provider,
          llm_base_url: baseUrl,
          llm_model: model,
          searxng_url: searxngUrl,
          default_policy: defaultPolicy,
        };
        if (apiKey && !apiKey.includes('****')) {
          payload.llm_api_key = apiKey;
        }
        const updated = await api.updateConfig(payload);
        setCfg(updated);
      }
      setMsg('配置已保存并生效');
    } catch (e: any) {
      setErr(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const lanURL = cfg?.lan_urls?.[0] || status?.lan_urls?.[0] || '';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>系统设置与多端连接</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Client -> Go Server Endpoint */}
        <div className="msg-bubble" style={{ alignSelf: 'stretch', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 8 }}>
            <Server size={15} color="var(--accent)" /> Go 服务端地址（本地调试 / 局域网 Android 连接）
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <input
              className="input mono"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="http://127.0.0.1:8780"
            />
            <button className="btn btn-primary" onClick={applyEndpoint}>
              <RefreshCw size={14} /> 连接
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
            <Cloud size={13} color="var(--accent)" /> 云端空间服务器地址（64MB 云端书库 & 账密/邮密登录）
          </div>
          <input
            className="input mono"
            value={cloudUrl}
            onChange={(e) => setCloudUrlInput(e.target.value)}
            placeholder="http://110.42.63.153:7788"
          />
          {status && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <span className="badge badge-ok">Go 并发协程: {status.goroutines}</span>
              <span className="badge badge-ok">控制/力学/电路/几何/3D 即时矢量</span>
              <span className="badge badge-ok">Markdown 测验工具</span>
              <span className={`badge ${status.capabilities.d2 ? 'badge-ok' : 'badge-warn'}`}>D2 即时渲染</span>
              <span className={`badge ${status.capabilities.ocr ? 'badge-ok' : 'badge-warn'}`}>
                Pix2Text/OCR {status.python_worker_up ? '(热驻留)' : '(按需拉起)'}
              </span>
            </div>
          )}
          {err && <div style={{ color: 'var(--danger)', marginTop: 8, fontSize: 12.5 }}>{err}</div>}
        </div>

        {/* Android QR Pairing */}
        {lanURL && (
          <div
            className="msg-bubble"
            style={{
              alignSelf: 'stretch',
              marginBottom: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ background: '#fff', padding: 8, borderRadius: 10 }}>
              <QRCodeSVG value={lanURL} size={92} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <Smartphone size={15} color="var(--accent)" /> Android 移动端局域网配对
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                确保手机与本机在同一 Wi-Fi 下，在 Android 端「Logos」设置中输入以下任意局域网地址即可实时同步知识库与全部工具：
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {(cfg?.lan_urls || []).map((u) => (
                  <code key={u} className="badge">
                    {u}
                  </code>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* LLM Configuration */}
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 600 }}>AI 助手模型配置（OpenAI 兼容接口）</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {LLM_PRESETS.map((p) => (
              <button
                key={p.id}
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

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>Base URL</label>
              <input className="input mono" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>模型名称 (Model)</label>
              <input className="input mono" value={model} onChange={(e) => setModel(e.target.value)} />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>API Key（本地 Ollama 可留空）</label>
            <input
              className="input mono"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>SearXNG 实例地址（可选，若本地启动）</label>
              <input className="input mono" value={searxngUrl} onChange={(e) => setSearxngUrl(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>默认知识库写入策略</label>
              <select className="select" value={defaultPolicy} onChange={(e) => setDefaultPolicy(e.target.value)}>
                <option value="ask_always">每次均需用户允许</option>
                <option value="ask_modify">修改/删除需允许，新建自动</option>
                <option value="session_auto">自动允许（不推荐）</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <span style={{ fontSize: 12.5, color: 'var(--ok)' }}>{msg}</span>
            <button className="btn btn-primary" disabled={saving || !cfg} onClick={saveConfig}>
              <Check size={15} /> {saving ? '保存中...' : '保存服务端配置'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
