import React, { useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  DEFAULT_METASEARCH_ENGINE_SPECS,
  DEFAULT_METASEARCH_PRESETS,
  getEffectiveMetaSearchEngines,
  getEffectiveMetaSearchPresets,
  localizeMetaSearchLabel,
} from '../api';
import { useI18n } from '../i18n';
import { MetaSearchEngineKind, MetaSearchEngineSpec, MetaSearchPrefs, MetaSearchPresetSpec } from '../types';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';

interface Props {
  msPrefs: MetaSearchPrefs;
  setMsPrefs: React.Dispatch<React.SetStateAction<MetaSearchPrefs>>;
}

function slugifyMetaId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (cleaned) return cleaned;
  return `${fallbackPrefix}_${Date.now().toString(36).slice(-5)}`;
}

export const MetaSearchSettingsSection: React.FC<Props> = ({ msPrefs, setMsPrefs }) => {
  const dialog = useDialog();
  const { t, tx } = useI18n();

  const engines = getEffectiveMetaSearchEngines(msPrefs);
  const presets = getEffectiveMetaSearchPresets(msPrefs);

  const [editingEngine, setEditingEngine] = useState<(MetaSearchEngineSpec & { isNew?: boolean }) | null>(null);
  const [editingPreset, setEditingPreset] = useState<(MetaSearchPresetSpec & { isNew?: boolean }) | null>(null);

  const applyEngines = (nextEngines: MetaSearchEngineSpec[]) => {
    const enabledIds = nextEngines.filter((e) => e.enabled).map((e) => e.id);
    if (enabledIds.length === 0) {
      dialog.toast(t('metasearch.need_one_engine'), 'warn');
      return false;
    }
    const validIds = new Set(nextEngines.map((e) => e.id));
    setMsPrefs((prev) => {
      const curPresets = getEffectiveMetaSearchPresets(prev).map((pr) => ({
        ...pr,
        engines: pr.engines.filter((id) => validIds.has(id)),
      }));
      return {
        ...prev,
        custom_engines: nextEngines,
        enabled_engines: enabledIds,
        presets: prev.presets ? curPresets : undefined,
      };
    });
    return true;
  };

  const toggleEngineEnabled = (id: string) => {
    const next = engines.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e));
    applyEngines(next);
  };

  const deleteEngine = (id: string) => {
    if (engines.length <= 1) {
      dialog.toast(t('metasearch.need_one_engine'), 'warn');
      return;
    }
    const next = engines.filter((e) => e.id !== id);
    if (!next.some((e) => e.enabled)) {
      next[0] = { ...next[0], enabled: true };
    }
    applyEngines(next);
  };

  const saveEngineForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEngine) return;
    const name = editingEngine.name.trim();
    if (!name) {
      dialog.toast(t('metasearch.engine_name_required'), 'warn');
      return;
    }
    if (editingEngine.kind !== 'builtin' && !String(editingEngine.url_template || '').trim()) {
      dialog.toast(t('metasearch.url_template_required'), 'warn');
      return;
    }
    const id = editingEngine.isNew
      ? slugifyMetaId(editingEngine.id || name, 'engine')
      : editingEngine.id;
    const spec: MetaSearchEngineSpec = {
      id,
      name,
      group: editingEngine.group?.trim() || (editingEngine.kind === 'builtin' ? '' : t('metasearch.custom_group')),
      kind: editingEngine.kind,
      url_template: editingEngine.url_template?.trim() || undefined,
      enabled: editingEngine.enabled,
      builtin: editingEngine.builtin,
      json_results_path: editingEngine.kind === 'json_api' ? editingEngine.json_results_path?.trim() || undefined : undefined,
      json_title_field: editingEngine.kind === 'json_api' ? editingEngine.json_title_field?.trim() || undefined : undefined,
      json_url_field: editingEngine.kind === 'json_api' ? editingEngine.json_url_field?.trim() || undefined : undefined,
      json_snippet_field: editingEngine.kind === 'json_api' ? editingEngine.json_snippet_field?.trim() || undefined : undefined,
    };
    if (editingEngine.isNew && engines.some((x) => x.id === spec.id)) {
      spec.id = `${spec.id}_${Date.now().toString(36).slice(-3)}`;
    }
    const next = editingEngine.isNew
      ? [...engines, spec]
      : engines.map((x) => (x.id === spec.id ? spec : x));
    if (applyEngines(next)) {
      setEditingEngine(null);
    }
  };

  const savePresetForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPreset) return;
    const name = editingPreset.name.trim();
    if (!name) {
      dialog.toast(t('metasearch.preset_name_required'), 'warn');
      return;
    }
    if (editingPreset.engines.length === 0) {
      dialog.toast(t('metasearch.preset_need_engine'), 'warn');
      return;
    }
    const id = editingPreset.isNew
      ? slugifyMetaId(editingPreset.id || name, 'combo')
      : editingPreset.id;
    const nextSpec: MetaSearchPresetSpec = {
      id,
      name,
      engines: [...editingPreset.engines],
      limit: editingPreset.limit && editingPreset.limit >= 1 && editingPreset.limit <= 50 ? editingPreset.limit : undefined,
    };
    if (editingPreset.isNew && presets.some((p) => p.id === nextSpec.id)) {
      nextSpec.id = `${nextSpec.id}_${Date.now().toString(36).slice(-3)}`;
    }
    const nextPresets = editingPreset.isNew
      ? [...presets, nextSpec]
      : presets.map((p) => (p.id === nextSpec.id ? nextSpec : p));
    setMsPrefs((prev) => ({
      ...prev,
      presets: nextPresets,
    }));
    setEditingPreset(null);
  };

  const deletePreset = (id: string) => {
    if (presets.length <= 1) {
      dialog.toast(t('metasearch.need_one_preset'), 'warn');
      return;
    }
    const nextPresets = presets.filter((p) => p.id !== id);
    setMsPrefs((prev) => ({
      ...prev,
      presets: nextPresets,
      default_preset: prev.default_preset === id ? nextPresets[0].id : prev.default_preset,
    }));
  };

  const resetDefaults = () => {
    setMsPrefs((prev) => ({
      ...prev,
      custom_engines: DEFAULT_METASEARCH_ENGINE_SPECS.map((e) => ({ ...e })),
      enabled_engines: DEFAULT_METASEARCH_ENGINE_SPECS.map((e) => e.id),
      presets: DEFAULT_METASEARCH_PRESETS.map((p) => ({ ...p, engines: [...p.engines] })),
      default_preset: 'all',
    }));
    setEditingEngine(null);
    setEditingPreset(null);
    dialog.toast(t('metasearch.reset_done'), 'success');
  };

  return (
    <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Section A: Supported Engines (Add / Edit / Enable / Delete) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{t('metasearch.engines_title')}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={resetDefaults}
            >
              <RotateCcw size={12} /> {t('metasearch.reset_default')}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                setEditingEngine({
                  id: '',
                  name: '',
                  group: '',
                  kind: 'html_generic',
                  url_template: '',
                  enabled: true,
                  isNew: true,
                })
              }
            >
              <Plus size={12} /> {t('metasearch.add_engine')}
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
          {t('metasearch.engines_desc')}
        </div>

        {editingEngine && (
          <form onSubmit={saveEngineForm} className="metasearch-manage-box" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 12.5 }}>
                {editingEngine.isNew ? t('metasearch.add_engine') : `${t('metasearch.edit_engine')}: ${localizeMetaSearchLabel(editingEngine.name)}`}
              </strong>
              <button type="button" className="btn btn-icon" onClick={() => setEditingEngine(null)} aria-label={t('common.close')}>
                <X size={14} />
              </button>
            </div>
            <div className="form-grid-2">
              <div>
                <label className="field-label">{t('metasearch.engine_name')} *</label>
                <input
                  className="input"
                  value={editingEngine.name}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, name: e.target.value } : p))}
                  placeholder={tx('例如：DuckDuckGo / IEEE', 'e.g., DuckDuckGo / IEEE')}
                />
              </div>
              <div>
                <label className="field-label">{t('metasearch.engine_id')}</label>
                <input
                  className="input mono"
                  disabled={!editingEngine.isNew}
                  value={editingEngine.id}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, id: e.target.value } : p))}
                  placeholder={tx('英文字母数字（留空自动生成）', 'Alphanumeric ID (auto if blank)')}
                />
              </div>
            </div>
            <div className="form-grid-2">
              <div>
                <label className="field-label">{t('metasearch.engine_kind')}</label>
                <CustomSelect
                  className="select"
                  sheetTitle={t('metasearch.engine_kind')}
                  value={editingEngine.kind}
                  disabled={Boolean(editingEngine.builtin && !editingEngine.isNew)}
                  onChange={(e) =>
                    setEditingEngine((p) => (p ? { ...p, kind: e.target.value as MetaSearchEngineKind } : p))
                  }
                >
                  {editingEngine.builtin && <option value="builtin">{tx('内置专用解析 (builtin)', 'Built-in Parser (builtin)')}</option>}
                  <option value="html_generic">{tx('网页 HTML 检索模板', 'HTML Search Template')}</option>
                  <option value="json_api">{tx('JSON API 接口', 'JSON API Endpoint')}</option>
                  <option value="rss">{tx('RSS / Atom 订阅', 'RSS / Atom Feed')}</option>
                  <option value="searxng">{tx('SearXNG 节点', 'SearXNG Instance')}</option>
                </CustomSelect>
              </div>
              <div>
                <label className="field-label">{t('metasearch.engine_url')}</label>
                <input
                  className="input mono"
                  value={editingEngine.url_template || ''}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, url_template: e.target.value } : p))}
                  placeholder="https://example.com/search?q={query}"
                />
              </div>
            </div>
            {editingEngine.kind === 'json_api' && (
              <div className="form-grid-2">
                <input
                  className="input mono"
                  value={editingEngine.json_results_path || ''}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, json_results_path: e.target.value } : p))}
                  placeholder={tx('数组路径，如 data.items', 'Results array path, e.g. data.items')}
                />
                <input
                  className="input mono"
                  value={editingEngine.json_title_field || ''}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, json_title_field: e.target.value } : p))}
                  placeholder={tx('标题字段，如 title', 'Title field, e.g. title')}
                />
                <input
                  className="input mono"
                  value={editingEngine.json_url_field || ''}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, json_url_field: e.target.value } : p))}
                  placeholder={tx('链接字段，如 url', 'URL field, e.g. url')}
                />
                <input
                  className="input mono"
                  value={editingEngine.json_snippet_field || ''}
                  onChange={(e) => setEditingEngine((p) => (p ? { ...p, json_snippet_field: e.target.value } : p))}
                  placeholder={tx('摘要字段，如 snippet', 'Snippet field, e.g. snippet')}
                />
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={() => setEditingEngine(null)}>{t('common.cancel')}</button>
              <button type="submit" className="btn btn-sm btn-primary">
                <Check size={12} /> {t('common.save')}
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {engines.map((eng) => (
            <div key={eng.id} className="metasearch-item-row">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1, minWidth: 160 }}>
                <input
                  type="checkbox"
                  checked={eng.enabled}
                  onChange={() => toggleEngineEnabled(eng.id)}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{localizeMetaSearchLabel(eng.name)}</span>
                    <span className="badge mono" style={{ fontSize: 10 }}>{eng.id}</span>
                    <span className="badge" style={{ fontSize: 10 }}>{eng.kind}</span>
                  </div>
                  {eng.url_template && (
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                      {eng.url_template}
                    </div>
                  )}
                </div>
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setEditingEngine({ ...eng, isNew: false })}
                >
                  <Edit3 size={12} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => deleteEngine(eng.id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section B: Engine Combinations (Presets) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{t('metasearch.presets_title')}</div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() =>
              setEditingPreset({
                id: '',
                name: '',
                engines: engines.filter((e) => e.enabled).slice(0, 3).map((e) => e.id),
                limit: 12,
                isNew: true,
              })
            }
          >
            <Plus size={12} /> {t('metasearch.add_preset')}
          </button>
        </div>

        {editingPreset && (
          <form onSubmit={savePresetForm} className="metasearch-manage-box" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 12.5 }}>
                {editingPreset.isNew ? t('metasearch.add_preset') : `${t('metasearch.edit_preset')}: ${localizeMetaSearchLabel(editingPreset.name)}`}
              </strong>
              <button type="button" className="btn btn-icon" onClick={() => setEditingPreset(null)} aria-label={t('common.close')}>
                <X size={14} />
              </button>
            </div>
            <div className="form-grid-2">
              <div>
                <label className="field-label">{t('metasearch.preset_name')} *</label>
                <input
                  className="input"
                  value={editingPreset.name}
                  onChange={(e) => setEditingPreset((p) => (p ? { ...p, name: e.target.value } : p))}
                  placeholder={tx('例如：深度论文组合', 'e.g., Deep Research Combo')}
                />
              </div>
              <div>
                <label className="field-label">{t('metasearch.preset_limit')}</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={50}
                  value={editingPreset.limit || ''}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setEditingPreset((p) =>
                      p ? { ...p, limit: Number.isFinite(v) && v >= 1 && v <= 50 ? Math.round(v) : undefined } : p,
                    );
                  }}
                  placeholder={tx('默认继承全局', 'Inherit global default')}
                />
              </div>
            </div>
            <div>
              <label className="field-label">{t('metasearch.preset_pick_engines')}</label>
              <div className="search-engines-grid">
                {engines.map((eng) => {
                  const picked = editingPreset.engines.includes(eng.id);
                  return (
                    <label key={eng.id} className={`search-engine-check ${picked ? 'is-active' : ''}`}>
                      <input
                        type="checkbox"
                        checked={picked}
                        onChange={() =>
                          setEditingPreset((p) => {
                            if (!p) return p;
                            const next = p.engines.includes(eng.id)
                              ? p.engines.filter((x) => x !== eng.id)
                              : [...p.engines, eng.id];
                            return { ...p, engines: next };
                          })
                        }
                      />
                      <span style={{ fontWeight: 500 }}>{localizeMetaSearchLabel(eng.name)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={() => setEditingPreset(null)}>{t('common.cancel')}</button>
              <button type="submit" className="btn btn-sm btn-primary">
                <Check size={12} /> {t('common.save')}
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {presets.map((pr) => (
            <div key={pr.id} className="metasearch-item-row">
              <div style={{ flex: 1, minWidth: 160 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13 }}>{localizeMetaSearchLabel(pr.name)}</strong>
                  <span className="badge mono" style={{ fontSize: 10 }}>{pr.id}</span>
                  {msPrefs.default_preset === pr.id && <span className="badge badge-ok" style={{ fontSize: 10 }}>{t('common.default')}</span>}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {pr.engines.join(' · ') || '—'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setEditingPreset({ ...pr, isNew: false })}
                >
                  <Edit3 size={12} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => deletePreset(pr.id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section C: Default Combination, Global Limit & SearXNG URL */}
      <div className="form-grid-2">
        <div>
          <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
            {t('metasearch.default_preset_label')}
          </label>
          <CustomSelect
            className="select"
            sheetTitle={t('metasearch.default_preset_label')}
            value={presets.some((p) => p.id === msPrefs.default_preset) ? msPrefs.default_preset : presets[0]?.id || 'all'}
            onChange={(e) => setMsPrefs((p) => ({ ...p, default_preset: e.target.value }))}
          >
            {presets.map((pr) => (
              <option key={pr.id} value={pr.id}>{localizeMetaSearchLabel(pr.name)} ({pr.id})</option>
            ))}
          </CustomSelect>
        </div>
        <div>
          <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
            {t('metasearch.limit_label')}
          </label>
          <input
            className="input"
            type="number"
            min={1}
            max={50}
            value={msPrefs.default_limit}
            onChange={(e) => {
              const n = Math.max(1, Math.min(50, Number(e.target.value) || 12));
              setMsPrefs((p) => ({ ...p, default_limit: n }));
            }}
          />
        </div>
      </div>

      <div>
        <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
          {t('metasearch.searxng_label')}
        </label>
        <input
          className="input mono"
          value={msPrefs.searxng_url}
          onChange={(e) => setMsPrefs((p) => ({ ...p, searxng_url: e.target.value }))}
          placeholder={tx('留空则使用服务端默认公共/私有 SearXNG 节点，例如 http://127.0.0.1:8080', 'Leave blank to use default server SearXNG node, e.g. http://127.0.0.1:8080')}
        />
      </div>
    </div>
  );
};
