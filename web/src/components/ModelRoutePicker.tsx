import React, { useEffect, useState } from 'react';
import { BrainCircuit, Cpu } from 'lucide-react';
import {
  api,
  loadFeatureModelRoutesPrefs,
  loadModelLibraryPrefs,
} from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { FeatureModelKey, FeatureModelRoute, ModelLibraryProfile, ThinkingLevel } from '../types';
import { getDefaultProfileFromList, getModelsForProfile, getThinkingLevelOptions } from '../utils/modelLibrary';
import { useI18n } from '../i18n';
import { CustomSelect } from './CustomSelect';

const OFFICIAL_PROFILE_ID = 'official';

interface OfficialAIState {
  enabled: boolean;
  configured: boolean;
  provider: string;
  models: string[];
  default_model: string;
  thinking_level: string;
  tier_id: string;
  tier_name: string;
  multiplier: number;
  base_daily_tokens: number;
  daily_limit_tokens: number;
  used_tokens: number;
  remaining_tokens: number;
  requests_today: number;
  day_date: string;
  message?: string;
}

let cachedOfficialAI: { data: OfficialAIState | null; ts: number } = { data: null, ts: 0 };
let inflightOfficialAI: Promise<OfficialAIState | null> | null = null;

async function fetchOfficialAICached(force = false): Promise<OfficialAIState | null> {
  if (IS_PORTABLE_EDITION) return null;
  const now = Date.now();
  if (!force && now - cachedOfficialAI.ts < 30_000) return cachedOfficialAI.data;
  if (inflightOfficialAI) return inflightOfficialAI;
  inflightOfficialAI = api
    .getOfficialAIStatus()
    .then((res) => {
      cachedOfficialAI = { data: res, ts: Date.now() };
      return res;
    })
    .catch(() => {
      cachedOfficialAI = { data: null, ts: Date.now() };
      return null;
    })
    .finally(() => {
      inflightOfficialAI = null;
    });
  return inflightOfficialAI;
}

interface Props {
  ownerKey?: string;
  featureKey?: FeatureModelKey;
  libraries?: ModelLibraryProfile[];
  value: FeatureModelRoute;
  onChange: (next: FeatureModelRoute) => void;
  allowInherit?: boolean;
  inheritLabel?: string;
  compact?: boolean;
}

export const ModelRoutePicker: React.FC<Props> = ({
  ownerKey = 'guest',
  featureKey,
  libraries,
  value,
  onChange,
  allowInherit = false,
  inheritLabel,
  compact = false,
}) => {
  const { tx } = useI18n();
  const uid = ownerKey === 'guest' ? '' : ownerKey;
  const [localLibs, setLocalLibs] = useState<ModelLibraryProfile[]>(() => libraries || loadModelLibraryPrefs(null, uid));
  const [featureDefaults, setFeatureDefaults] = useState(() => loadFeatureModelRoutesPrefs(null, uid));
  const [officialAI, setOfficialAI] = useState<OfficialAIState | null>(cachedOfficialAI.data);

  useEffect(() => {
    let alive = true;
    const refreshOfficial = (force = false) => {
      void fetchOfficialAICached(force).then((st) => {
        if (alive) setOfficialAI(st);
      });
    };
    refreshOfficial(false);
    const onRefresh = () => refreshOfficial(true);
    window.addEventListener('logos-settings-synced', onRefresh);
    window.addEventListener('logos-official-ai-refresh', onRefresh);
    return () => {
      alive = false;
      window.removeEventListener('logos-settings-synced', onRefresh);
      window.removeEventListener('logos-official-ai-refresh', onRefresh);
    };
  }, [uid]);

  useEffect(() => {
    if (libraries) {
      setLocalLibs(libraries);
      return;
    }
    const refresh = () => {
      setLocalLibs(loadModelLibraryPrefs(null, uid));
      setFeatureDefaults(loadFeatureModelRoutesPrefs(null, uid));
    };
    refresh();
    window.addEventListener('logos-settings-synced', refresh);
    return () => window.removeEventListener('logos-settings-synced', refresh);
  }, [libraries, uid]);

  const baseLibs = libraries || localLibs;
  const officialProfile: ModelLibraryProfile | null =
    !IS_PORTABLE_EDITION && officialAI && officialAI.enabled && officialAI.configured
      ? {
          id: OFFICIAL_PROFILE_ID,
          name: tx('官方 AI 接口', 'Official AI API'),
          provider: officialAI.provider || 'openai_compatible',
          base_url: '',
          model: officialAI.default_model || officialAI.models?.[0] || '',
          models: (officialAI.models || []).map((id) => ({ id, capabilities: [] })),
          thinking_level: (officialAI.thinking_level as ThinkingLevel) || 'auto',
          api_key_set: true,
        }
      : null;
  const libs = officialProfile ? [officialProfile, ...baseLibs] : baseLibs;
  const defaultLib = getDefaultProfileFromList(baseLibs) || officialProfile;
  const featDef = featureKey ? featureDefaults[featureKey] : undefined;

  const effectiveProfileId = value.profile_id || (!allowInherit ? featDef?.profile_id || defaultLib?.id || '' : '');
  const selectedProfile =
    (effectiveProfileId === OFFICIAL_PROFILE_ID ? officialProfile : effectiveProfileId ? libs.find((x) => x.id === effectiveProfileId) : undefined) ||
    defaultLib;
  const isOfficialSelected = selectedProfile?.id === OFFICIAL_PROFILE_ID && (allowInherit ? value.profile_id === OFFICIAL_PROFILE_ID : true);

  const modelsList = getModelsForProfile(selectedProfile);
  const effectiveModel = value.model || (!allowInherit ? (value.profile_id ? selectedProfile?.model : featDef?.model || selectedProfile?.model) || '' : '');
  const effectiveThinking: ThinkingLevel =
    value.thinking_level ||
    (!allowInherit
      ? (value.profile_id ? selectedProfile?.thinking_level : featDef?.thinking_level || selectedProfile?.thinking_level) || 'auto'
      : 'auto');

  const clsSelect = `select mono model-picker-select${compact ? ' is-compact' : ''}`;

  return (
    <div className={`model-route-picker${compact ? ' is-compact' : ''}`}>
      <div className="model-route-field" title={tx('选择模型库', 'Model Library')}>
        {!compact && <Cpu size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
        <CustomSelect
          className={clsSelect}
          aria-label={tx('选择模型库', 'Model Library')}
          sheetTitle={tx('选择模型库', 'Select Model Library')}
          value={allowInherit ? value.profile_id || '' : selectedProfile?.id || ''}
          onChange={(e) => {
            const pid = e.target.value;
            if (!pid) {
              onChange({
                profile_id: undefined,
                model: undefined,
                thinking_level: value.thinking_level,
              });
              return;
            }
            const nextProf = libs.find((x) => x.id === pid);
            onChange({
              profile_id: pid,
              model: allowInherit ? undefined : nextProf?.model || '',
              thinking_level: allowInherit ? value.thinking_level : nextProf?.thinking_level || 'auto',
            });
          }}
        >
          {allowInherit && (
            <option value="">
              {inheritLabel || tx('跟随默认模型库（{{name}}）', 'Follow Default Library ({{name}})', { name: defaultLib?.name || tx('默认', 'Default') })}
            </option>
          )}
          {libs.map((lib) => (
            <option key={lib.id} value={lib.id}>
              {lib.name}{!allowInherit && lib.is_default ? ` · ${tx('默认', 'Default')}` : ''}
            </option>
          ))}
        </CustomSelect>
      </div>

      <div className="model-route-field" title={tx('选择模型', 'Select Model')}>
        <CustomSelect
          className={clsSelect}
          aria-label={tx('选择模型', 'Select Model')}
          sheetTitle={tx('选择模型', 'Select Model')}
          value={allowInherit ? value.model || '' : effectiveModel}
          onChange={(e) => {
            const m = e.target.value;
            onChange({
              profile_id: allowInherit ? value.profile_id : selectedProfile?.id,
              model: m || undefined,
              thinking_level: allowInherit ? value.thinking_level : effectiveThinking,
            });
          }}
        >
          {allowInherit && (
            <option value="">
              {tx('跟随库默认（{{name}}）', 'Library Default ({{name}})', { name: selectedProfile?.model || tx('未指定', 'Auto') })}
            </option>
          )}
          {effectiveModel && !modelsList.some((x) => x.id === effectiveModel) && (
            <option value={effectiveModel}>{effectiveModel}</option>
          )}
          {modelsList.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id}
            </option>
          ))}
        </CustomSelect>
      </div>

      <div className="model-route-field is-thinking" title={tx('思考等级', 'Thinking Level')}>
        {!compact && <BrainCircuit size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
        <CustomSelect
          className={clsSelect}
          aria-label={tx('思考等级', 'Thinking Level')}
          sheetTitle={tx('选择思考等级', 'Thinking Level')}
          value={effectiveThinking}
          onChange={(e) => {
            const tl = e.target.value as ThinkingLevel;
            onChange({
              profile_id: allowInherit ? value.profile_id : selectedProfile?.id,
              model: allowInherit ? value.model : effectiveModel,
              thinking_level: tl,
            });
          }}
        >
          {getThinkingLevelOptions().map((opt) => (
            <option key={opt.value} value={opt.value}>
              {compact ? opt.shortLabel : opt.label}
            </option>
          ))}
        </CustomSelect>
      </div>
      {isOfficialSelected && officialAI && !compact && (() => {
        const pct = officialAI.daily_limit_tokens > 0
          ? Math.max(0, Math.min(100, Math.round((officialAI.remaining_tokens * 100) / officialAI.daily_limit_tokens)))
          : 0;
        return (
          <span
            className={`badge ${officialAI.multiplier > 0 && pct > 0 ? 'badge-ok' : ''}`}
            style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}
            title={officialAI.message || tx('官方 AI 今日剩余额度百分比', 'Official AI remaining daily quota %')}
          >
            {officialAI.multiplier > 0
              ? tx(`余 ${pct}%`, `${pct}% left`)
              : tx('需明辨+', 'Dianoia+')}
          </span>
        );
      })()}
    </div>
  );
};
