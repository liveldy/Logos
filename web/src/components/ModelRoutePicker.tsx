import React, { useEffect, useState } from 'react';
import { BrainCircuit, Cpu } from 'lucide-react';
import { loadFeatureModelRoutesPrefs, loadModelLibraryPrefs } from '../api';
import { FeatureModelKey, FeatureModelRoute, ModelLibraryProfile, ThinkingLevel } from '../types';
import { getDefaultProfileFromList, getModelsForProfile, getThinkingLevelOptions } from '../utils/modelLibrary';
import { useI18n } from '../i18n';
import { CustomSelect } from './CustomSelect';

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

  const libs = libraries || localLibs;
  const defaultLib = getDefaultProfileFromList(libs);
  const featDef = featureKey ? featureDefaults[featureKey] : undefined;

  const effectiveProfileId = value.profile_id || (!allowInherit ? featDef?.profile_id || defaultLib?.id || '' : '');
  const selectedProfile =
    (effectiveProfileId ? libs.find((x) => x.id === effectiveProfileId) : undefined) || defaultLib;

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
              {inheritLabel || tx(`跟随默认模型库（${defaultLib?.name || '默认'}）`, `Follow Default Library (${defaultLib?.name || 'Default'})`)}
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
              {tx(`跟随库默认（${selectedProfile?.model || '未指定'}）`, `Library Default (${selectedProfile?.model || 'Auto'})`)}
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
    </div>
  );
};
