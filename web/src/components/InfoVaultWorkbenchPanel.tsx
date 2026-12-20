import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  IdCard,
  ImagePlus,
  KeyRound,
  Lock,
  Plus,
  ScrollText,
  Search,
  Send,
  Tag,
  Trash2,
  Unlock,
  User,
  X,
} from 'lucide-react';
import { api } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { CloudUser } from '../types';
import { copyTextReliable } from '../utils/clipboard';
import {
  createInfoVaultId,
  getInfoVaultCooldownKey,
  getInfoVaultLocalLockKey,
  InfoVaultData,
  InfoVaultField,
  InfoVaultItem,
  InfoVaultSection,
  loadLocalInfoVault,
  normalizeInfoVaultData,
  saveLocalInfoVault,
  sha256Hex,
} from '../utils/infovaultModel';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';

interface Props {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  onSendToAssistant?: (prompt: string) => void;
  onOpenResume?: () => void;
}

const SECTION_ICON = (kind: InfoVaultSection['kind']) => {
  switch (kind) {
    case 'personal':
      return <User size={15} />;
    case 'cards':
      return <CreditCard size={15} />;
    case 'certs':
      return <Award size={15} />;
    default:
      return <Folder size={15} />;
  }
};

export const InfoVaultWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  cloudUser,
  onSendToAssistant,
  onOpenResume,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const useServerVault = !IS_PORTABLE_EDITION && Boolean(cloudUser);

  const [mode, setMode] = useState<'browse' | 'edit'>('browse');
  const [data, setData] = useState<InfoVaultData>(() => loadLocalInfoVault(ownerKey));
  const [activeSecId, setActiveSecId] = useState<string>('sec_personal');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [query, setQuery] = useState<string>('');
  const [revealedFields, setRevealedFields] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [locked, setLocked] = useState<boolean>(false);
  const [unlockInput, setUnlockInput] = useState<string>('');
  const [pwBusy, setPwBusy] = useState<boolean>(false);
  const [pwModal, setPwModal] = useState<'set' | 'remove' | null>(null);
  const [oldPwInput, setOldPwInput] = useState<string>('');
  const [newPwInput, setNewPwInput] = useState<string>('');
  const [newTagInput, setNewTagInput] = useState<string>('');
  const [showSecModal, setShowSecModal] = useState<boolean>(false);
  const [secDraftTitle, setSecDraftTitle] = useState<string>('');
  const [secDraftKind, setSecDraftKind] = useState<InfoVaultSection['kind']>('custom');

  const saveTimerRef = useRef<number | null>(null);
  const imgInputTargetRef = useRef<{ secId: string; itemId: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadVault = useCallback(async () => {
    if (useServerVault) {
      try {
        const view = await api.getInfoVault();
        setHasPassword(Boolean(view.has_password));
        setLocked(Boolean(view.locked));
        if (!view.locked && view.data) {
          const norm = normalizeInfoVaultData(view.data);
          setData(norm);
          saveLocalInfoVault(ownerKey, norm);
          setActiveSecId((prev) =>
            norm.sections.some((s) => s.id === prev) ? prev : norm.sections[0]?.id || '',
          );
        }
        return;
      } catch (e: any) {
        console.warn('loadVault server fallback:', e);
      }
    }
    const localHash = localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '';
    const until = Number(localStorage.getItem(getInfoVaultCooldownKey(ownerKey)) || '0');
    const isHasPw = Boolean(localHash);
    const isLocked = isHasPw && Date.now() > until;
    setHasPassword(isHasPw);
    setLocked(isLocked);
    if (!isLocked) {
      const local = loadLocalInfoVault(ownerKey);
      setData(local);
      setActiveSecId((prev) =>
        local.sections.some((s) => s.id === prev) ? prev : local.sections[0]?.id || '',
      );
    }
  }, [ownerKey, useServerVault]);

  useEffect(() => {
    void loadVault();
    const onEvt = () => void loadVault();
    window.addEventListener('logos:infovault-updated', onEvt);
    return () => window.removeEventListener('logos:infovault-updated', onEvt);
  }, [loadVault]);

  const persistData = useCallback(
    (next: InfoVaultData) => {
      const stamped: InfoVaultData = { ...next, updated_at: new Date().toISOString() };
      setData(stamped);
      saveLocalInfoVault(ownerKey, stamped);
      if (!useServerVault) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        setSaving(true);
        try {
          await api.saveInfoVault(stamped);
        } catch (e: any) {
          dialog.toast(e?.message || tx('同步信息匣失败', 'Failed to sync InfoVault'), 'error');
        } finally {
          setSaving(false);
        }
      }, 420);
    },
    [ownerKey, useServerVault, dialog, tx],
  );

  const handleCopy = async (key: string, value: string) => {
    if (!value) {
      dialog.toast(tx('内容为空', 'Field is empty'), 'warn');
      return;
    }
    const ok = await copyTextReliable(value);
    if (ok) {
      setCopiedKey(key);
      dialog.toast(tx('已复制', 'Copied'), 'info');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1400);
    } else {
      dialog.toast(tx('复制失败，请手动选中复制', 'Copy failed'), 'error');
    }
  };

  const handleUnlock = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!unlockInput.trim()) return;
    setPwBusy(true);
    try {
      if (useServerVault) {
        const view = await api.unlockInfoVault(unlockInput);
        setLocked(Boolean(view.locked));
        setHasPassword(Boolean(view.has_password));
        if (view.data) {
          const norm = normalizeInfoVaultData(view.data);
          setData(norm);
          saveLocalInfoVault(ownerKey, norm);
        }
      } else {
        const stored = localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '';
        const hashed = await sha256Hex(unlockInput);
        if (hashed !== stored) {
          throw new Error(tx('密码不正确', 'Wrong password'));
        }
        localStorage.setItem(getInfoVaultCooldownKey(ownerKey), String(Date.now() + 3600 * 1000));
        setLocked(false);
        setData(loadLocalInfoVault(ownerKey));
      }
      setUnlockInput('');
    } catch (err: any) {
      dialog.toast(err?.message || tx('解锁失败', 'Unlock failed'), 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLockNow = async () => {
    if (useServerVault) {
      await api.lockInfoVault();
    } else {
      localStorage.removeItem(getInfoVaultCooldownKey(ownerKey));
    }
    setLocked(true);
  };

  const handleConfirmPasswordModal = async () => {
    setPwBusy(true);
    try {
      if (pwModal === 'set') {
        if (newPwInput.trim().length < 4) {
          dialog.toast(tx('密码长度至少 4 位', 'Password must be at least 4 characters'), 'warn');
          return;
        }
        if (useServerVault) {
          const view = await api.setInfoVaultPassword(oldPwInput, newPwInput);
          setHasPassword(Boolean(view.has_password));
          setLocked(Boolean(view.locked));
        } else {
          if (hasPassword && !locked) {
            // already unlocked
          } else if (hasPassword) {
            const cur = await sha256Hex(oldPwInput);
            if (cur !== (localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '')) {
              throw new Error(tx('原密码不正确', 'Current password incorrect'));
            }
          }
          const nextHash = await sha256Hex(newPwInput.trim());
          localStorage.setItem(getInfoVaultLocalLockKey(ownerKey), nextHash);
          localStorage.setItem(getInfoVaultCooldownKey(ownerKey), String(Date.now() + 3600 * 1000));
          setHasPassword(true);
          setLocked(false);
        }
        dialog.toast(tx('信息匣密码已设置（解锁后 1 小时免密）', 'InfoVault password saved'), 'info');
      } else if (pwModal === 'remove') {
        if (useServerVault) {
          const view = await api.removeInfoVaultPassword(oldPwInput);
          setHasPassword(Boolean(view.has_password));
          setLocked(false);
        } else {
          localStorage.removeItem(getInfoVaultLocalLockKey(ownerKey));
          localStorage.removeItem(getInfoVaultCooldownKey(ownerKey));
          setHasPassword(false);
          setLocked(false);
        }
        dialog.toast(tx('已移除信息匣密码', 'Password removed'), 'info');
      }
      setPwModal(null);
      setOldPwInput('');
      setNewPwInput('');
    } catch (err: any) {
      dialog.toast(err?.message || tx('操作失败', 'Operation failed'), 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const activeSection = useMemo(
    () => data.sections.find((s) => s.id === activeSecId) || data.sections[0],
    [data.sections, activeSecId],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = activeSection?.items || [];
    return list.filter((it) => {
      if (tagFilter && !it.tags.includes(tagFilter)) return false;
      if (!q) return true;
      const text = [
        it.title,
        it.subtitle || '',
        it.notes || '',
        ...it.tags,
        ...it.fields.map((f) => `${f.label} ${f.sensitive ? '' : f.value}`),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [activeSection, tagFilter, query]);

  const updateSection = (secId: string, fn: (sec: InfoVaultSection) => InfoVaultSection) => {
    persistData({
      ...data,
      sections: data.sections.map((s) => (s.id === secId ? fn(s) : s)),
    });
  };

  const handleAddSection = () => {
    const title = secDraftTitle.trim();
    if (!title) return;
    const id = createInfoVaultId('sec');
    const nextSec: InfoVaultSection = {
      id,
      title,
      kind: secDraftKind,
      icon: secDraftKind === 'personal' ? 'user' : secDraftKind === 'cards' ? 'card' : secDraftKind === 'certs' ? 'award' : 'folder',
      items: [],
    };
    persistData({ ...data, sections: [...data.sections, nextSec] });
    setActiveSecId(id);
    setSecDraftTitle('');
    setSecDraftKind('custom');
    setShowSecModal(false);
    setMode('edit');
  };

  const handleDeleteSection = async (sec: InfoVaultSection) => {
    if (data.sections.length <= 1) {
      dialog.toast(tx('至少保留一个分栏', 'Keep at least one section'), 'warn');
      return;
    }
    const ok = await dialog.confirm({
      title: tx('删除分栏', 'Delete Section'),
      message: tx(`确定删除分栏「${sec.title}」及其全部条目吗？`, `Delete section "${sec.title}" and all its items?`),
      danger: true,
    });
    if (!ok) return;
    const next = data.sections.filter((s) => s.id !== sec.id);
    persistData({ ...data, sections: next });
    setActiveSecId(next[0]?.id || '');
  };

  const handleAddItem = (sec: InfoVaultSection) => {
    const defaultFields: InfoVaultField[] =
      sec.kind === 'cards'
        ? [
            { id: createInfoVaultId('fld'), label: '证件/卡号', value: '', sensitive: true },
            { id: createInfoVaultId('fld'), label: '持卡人/姓名', value: '', resume_key: 'name' },
            { id: createInfoVaultId('fld'), label: '有效期', value: '' },
          ]
        : sec.kind === 'certs'
          ? [
              { id: createInfoVaultId('fld'), label: '证书/奖项名称', value: '' },
              { id: createInfoVaultId('fld'), label: '颁发机构', value: '' },
              { id: createInfoVaultId('fld'), label: '获得时间', value: '' },
              { id: createInfoVaultId('fld'), label: '编号/链接', value: '' },
            ]
          : [{ id: createInfoVaultId('fld'), label: '字段名称', value: '' }];
    const item: InfoVaultItem = {
      id: createInfoVaultId('item'),
      title: sec.kind === 'cards' ? tx('新卡片/证件', 'New Card / ID') : sec.kind === 'certs' ? tx('新证书/奖项', 'New Certificate') : tx('新信息条目', 'New Entry'),
      subtitle: '',
      tags: tagFilter ? [tagFilter] : [],
      fields: defaultFields,
      attachments: [],
      notes: '',
      updated_at: new Date().toISOString(),
    };
    updateSection(sec.id, (s) => ({ ...s, items: [...s.items, item] }));
    setMode('edit');
  };

  const handleUploadImage = (files: FileList | null) => {
    const target = imgInputTargetRef.current;
    if (!files || !files.length || !target) return;
    const file = files[0];
    if (file.size > 2.5 * 1024 * 1024) {
      dialog.toast(tx('图片请控制在 2.5MB 以内', 'Image must be <= 2.5MB'), 'warn');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      updateSection(target.secId, (sec) => ({
        ...sec,
        items: sec.items.map((it) =>
          it.id === target.itemId
            ? {
                ...it,
                attachments: [
                  ...it.attachments,
                  { id: createInfoVaultId('att'), name: file.name, url, kind: 'image' },
                ],
              }
            : it,
        ),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddGlobalTag = () => {
    const tg = newTagInput.trim();
    if (!tg) return;
    if (!data.tags_library.includes(tg)) {
      persistData({ ...data, tags_library: [...data.tags_library, tg] });
    }
    setNewTagInput('');
  };

  const handleRemoveGlobalTag = (tg: string) => {
    persistData({
      ...data,
      tags_library: data.tags_library.filter((x) => x !== tg),
      sections: data.sections.map((s) => ({
        ...s,
        items: s.items.map((it) => ({ ...it, tags: it.tags.filter((x) => x !== tg) })),
      })),
    });
    if (tagFilter === tg) setTagFilter('');
  };

  if (locked) {
    return (
      <div className="infovault-lock-screen">
        <div className="infovault-lock-card">
          <div className="infovault-lock-icon">
            <Lock size={28} />
          </div>
          <h3>{tx('信息匣已锁定', 'InfoVault Locked')}</h3>
          <p>{tx('输入密码以浏览或编辑您的个人信息、证件卡片与证书奖项。解锁后 1 小时内免密。', 'Enter your password to access your saved records. Unlocked for 1 hour.')}</p>
          <form onSubmit={(e) => void handleUnlock(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
            <input
              type="password"
              className="input"
              placeholder={tx('请输入信息匣密码', 'Password')}
              value={unlockInput}
              onChange={(e) => setUnlockInput(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn btn-primary" disabled={pwBusy || !unlockInput.trim()}>
              <Unlock size={14} /> {pwBusy ? tx('验证中…', 'Unlocking…') : tx('解锁信息匣', 'Unlock')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="infovault-root">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleUploadImage(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top controls bar (no redundant inner tool title) */}
      <div className="infovault-toolbar">
        <div className="infovault-mode-toggle">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'browse' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setMode('browse')}
          >
            <Eye size={13} /> {tx('浏览', 'Browse')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'edit' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setMode('edit')}
          >
            <Edit3 size={13} /> {tx('编辑', 'Edit')}
          </button>
        </div>

        <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 140 }}>
          <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <input
            className="input"
            style={{ paddingLeft: 28, height: 30, fontSize: 12.5 }}
            placeholder={tx('搜索信息、卡号或标签…', 'Search records or tags...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {saving && <span className="badge" style={{ fontSize: 11 }}>{tx('保存中…', 'Saving…')}</span>}
          {onOpenResume && (
            <button type="button" className="btn btn-sm" onClick={onOpenResume} title={tx('前往简历工具并从信息匣一键填充', 'Open Resume Studio')}>
              <ScrollText size={13} /> {tx('去简历填充', 'Fill Resume')}
            </button>
          )}
          {onSendToAssistant && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onSendToAssistant(tx('请读取我的信息匣内容，并帮我整理一份结构清晰的信息概览或补充待完善项。', 'Please inspect my InfoVault and summarize or help complete missing entries.'))
              }
            >
              <Send size={13} /> {tx('助手协作', 'Ask AI')}
            </button>
          )}
          {hasPassword ? (
            <>
              <button type="button" className="btn btn-sm" onClick={() => void handleLockNow()} title={tx('立即锁定', 'Lock now')}>
                <Lock size={13} /> {tx('锁定', 'Lock')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => { setOldPwInput(''); setNewPwInput(''); setPwModal('remove'); }}>
                <KeyRound size={13} /> {tx('移除密码', 'Remove PW')}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-sm" onClick={() => { setOldPwInput(''); setNewPwInput(''); setPwModal('set'); }}>
              <KeyRound size={13} /> {tx('设置密码', 'Set Password')}
            </button>
          )}
        </div>
      </div>

      {/* Sections tabs */}
      <div className="infovault-sections-bar">
        {data.sections.map((sec) => {
          const active = activeSection?.id === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              className={`infovault-sec-tab ${active ? 'active' : ''}`}
              onClick={() => setActiveSecId(sec.id)}
            >
              {SECTION_ICON(sec.kind)}
              <span>{sec.title}</span>
              <span className="infovault-sec-count">{sec.items.length}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="infovault-sec-tab infovault-sec-add"
          onClick={() => setShowSecModal(true)}
          title={tx('新增分栏', 'Add Section')}
        >
          <FolderPlus size={14} /> {tx('新增分栏', 'New Section')}
        </button>
      </div>

      {/* Tag filter & management bar */}
      <div className="infovault-tags-bar">
        <button
          type="button"
          className={`infovault-tag-chip ${!tagFilter ? 'active' : ''}`}
          onClick={() => setTagFilter('')}
        >
          <Tag size={11} /> {tx('全部', 'All')}
        </button>
        {data.tags_library.map((tg) => (
          <span key={tg} className={`infovault-tag-chip ${tagFilter === tg ? 'active' : ''}`}>
            <button type="button" className="infovault-tag-btn" onClick={() => setTagFilter((p) => (p === tg ? '' : tg))}>
              {tg}
            </button>
            {mode === 'edit' && (
              <button type="button" className="infovault-tag-del" onClick={() => handleRemoveGlobalTag(tg)} aria-label={tx('删除标签', 'Delete tag')}>
                <X size={10} />
              </button>
            )}
          </span>
        ))}
        {mode === 'edit' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <input
              className="input"
              style={{ width: 92, height: 24, fontSize: 11.5, padding: '0 7px' }}
              placeholder={tx('新标签…', 'New tag')}
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddGlobalTag();
                }
              }}
            />
            <button type="button" className="btn btn-sm" style={{ height: 24, padding: '0 7px' }} onClick={handleAddGlobalTag}>
              <Plus size={12} />
            </button>
          </span>
        )}
      </div>

      {/* Active section body */}
      {activeSection && (
        <div className="infovault-body">
          {mode === 'edit' && (
            <div className="infovault-sec-edit-row">
              <input
                className="input"
                style={{ maxWidth: 220, height: 30, fontSize: 13 }}
                value={activeSection.title}
                onChange={(e) => updateSection(activeSection.id, (s) => ({ ...s, title: e.target.value }))}
                aria-label={tx('分栏名称', 'Section title')}
              />
              <CustomSelect
                className="select"
                style={{ width: 'auto', minWidth: 120, height: 30, fontSize: 12.5 }}
                value={activeSection.kind}
                onChange={(e) =>
                  updateSection(activeSection.id, (s) => ({
                    ...s,
                    kind: e.target.value as InfoVaultSection['kind'],
                  }))
                }
              >
                <option value="personal">{tx('个人信息', 'Personal')}</option>
                <option value="cards">{tx('卡片与证件', 'Cards & IDs')}</option>
                <option value="certs">{tx('证书与奖项', 'Certificates')}</option>
                <option value="custom">{tx('自定义分栏', 'Custom')}</option>
              </CustomSelect>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleAddItem(activeSection)}>
                <Plus size={13} /> {tx('新增条目', 'Add Entry')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                style={{ marginLeft: 'auto' }}
                onClick={() => void handleDeleteSection(activeSection)}
              >
                <Trash2 size={13} /> {tx('删除分栏', 'Delete Section')}
              </button>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="infovault-empty">
              <IdCard size={30} color="var(--text-faint)" />
              <div>{tx('当前分栏暂无匹配条目', 'No entries in this section')}</div>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleAddItem(activeSection)}>
                <Plus size={13} /> {tx('新建条目', 'Add Entry')}
              </button>
            </div>
          ) : (
            <div className="infovault-grid">
              {filteredItems.map((it) => (
                <div key={it.id} className="infovault-card">
                  <div className="infovault-card-head">
                    {mode === 'edit' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, minWidth: 0 }}>
                        <input
                          className="input"
                          style={{ height: 28, fontWeight: 600, fontSize: 13 }}
                          value={it.title}
                          placeholder={tx('条目标题', 'Title')}
                          onChange={(e) =>
                            updateSection(activeSection.id, (s) => ({
                              ...s,
                              items: s.items.map((x) => (x.id === it.id ? { ...x, title: e.target.value } : x)),
                            }))
                          }
                        />
                        <input
                          className="input"
                          style={{ height: 26, fontSize: 12 }}
                          value={it.subtitle || ''}
                          placeholder={tx('副标题/备注说明', 'Subtitle')}
                          onChange={(e) =>
                            updateSection(activeSection.id, (s) => ({
                              ...s,
                              items: s.items.map((x) => (x.id === it.id ? { ...x, subtitle: e.target.value } : x)),
                            }))
                          }
                        />
                      </div>
                    ) : (
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="infovault-card-title">{it.title}</div>
                        {it.subtitle && <div className="infovault-card-sub">{it.subtitle}</div>}
                      </div>
                    )}
                    {mode === 'edit' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-icon btn-danger"
                        title={tx('删除条目', 'Delete entry')}
                        onClick={() =>
                          updateSection(activeSection.id, (s) => ({
                            ...s,
                            items: s.items.filter((x) => x.id !== it.id),
                          }))
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  {/* Card / Cert images */}
                  {(it.attachments.length > 0 || mode === 'edit') && (
                    <div className="infovault-att-row">
                      {it.attachments.map((att) => (
                        <div key={att.id} className="infovault-att-thumb">
                          <img src={att.url} alt={att.name} />
                          {mode === 'edit' && (
                            <button
                              type="button"
                              className="infovault-att-del"
                              onClick={() =>
                                updateSection(activeSection.id, (s) => ({
                                  ...s,
                                  items: s.items.map((x) =>
                                    x.id === it.id
                                      ? { ...x, attachments: x.attachments.filter((a) => a.id !== att.id) }
                                      : x,
                                  ),
                                }))
                              }
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      ))}
                      {mode === 'edit' && (
                        <button
                          type="button"
                          className="infovault-att-add"
                          onClick={() => {
                            imgInputTargetRef.current = { secId: activeSection.id, itemId: it.id };
                            fileInputRef.current?.click();
                          }}
                        >
                          <ImagePlus size={15} />
                          <span>{tx('上传图片', 'Add Image')}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Tags */}
                  <div className="infovault-item-tags">
                    {mode === 'edit'
                      ? data.tags_library.map((tg) => {
                          const has = it.tags.includes(tg);
                          return (
                            <button
                              key={tg}
                              type="button"
                              className={`infovault-tag-chip sm ${has ? 'active' : ''}`}
                              onClick={() =>
                                updateSection(activeSection.id, (s) => ({
                                  ...s,
                                  items: s.items.map((x) =>
                                    x.id === it.id
                                      ? { ...x, tags: has ? x.tags.filter((t) => t !== tg) : [...x.tags, tg] }
                                      : x,
                                  ),
                                }))
                              }
                            >
                              {tg}
                            </button>
                          );
                        })
                      : it.tags.map((tg) => (
                          <span key={tg} className="badge" style={{ fontSize: 10.5 }}>
                            {tg}
                          </span>
                        ))}
                  </div>

                  {/* Structured fields with step-by-step quick copy in Browse mode */}
                  <div className="infovault-fields">
                    {it.fields.map((fld) => {
                      const fKey = `${it.id}:${fld.id}`;
                      const isRevealed = !fld.sensitive || Boolean(revealedFields[fKey]);
                      return mode === 'edit' ? (
                        <div key={fld.id} className="infovault-field-edit">
                          <input
                            className="input"
                            style={{ width: 112, height: 28, fontSize: 12 }}
                            value={fld.label}
                            placeholder={tx('字段名', 'Label')}
                            onChange={(e) =>
                              updateSection(activeSection.id, (s) => ({
                                ...s,
                                items: s.items.map((x) =>
                                  x.id === it.id
                                    ? {
                                        ...x,
                                        fields: x.fields.map((f) => (f.id === fld.id ? { ...f, label: e.target.value } : f)),
                                      }
                                    : x,
                                ),
                              }))
                            }
                          />
                          <input
                            className="input"
                            style={{ flex: 1, minWidth: 100, height: 28, fontSize: 12.5 }}
                            value={fld.value}
                            placeholder={tx('内容', 'Value')}
                            onChange={(e) =>
                              updateSection(activeSection.id, (s) => ({
                                ...s,
                                items: s.items.map((x) =>
                                  x.id === it.id
                                    ? {
                                        ...x,
                                        fields: x.fields.map((f) => (f.id === fld.id ? { ...f, value: e.target.value } : f)),
                                      }
                                    : x,
                                ),
                              }))
                            }
                          />
                          <button
                            type="button"
                            className={`btn btn-sm btn-icon ${fld.sensitive ? 'btn-primary' : ''}`}
                            title={tx('切换敏感掩码显示', 'Toggle sensitive masking')}
                            onClick={() =>
                              updateSection(activeSection.id, (s) => ({
                                ...s,
                                items: s.items.map((x) =>
                                  x.id === it.id
                                    ? {
                                        ...x,
                                        fields: x.fields.map((f) => (f.id === fld.id ? { ...f, sensitive: !f.sensitive } : f)),
                                      }
                                    : x,
                                ),
                              }))
                            }
                          >
                            {fld.sensitive ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-icon"
                            title={tx('删除字段', 'Remove field')}
                            onClick={() =>
                              updateSection(activeSection.id, (s) => ({
                                ...s,
                                items: s.items.map((x) =>
                                  x.id === it.id ? { ...x, fields: x.fields.filter((f) => f.id !== fld.id) } : x,
                                ),
                              }))
                            }
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <div key={fld.id} className="infovault-field-row">
                          <span className="infovault-field-label">{fld.label}</span>
                          <span className="infovault-field-val">
                            {fld.value ? (isRevealed ? fld.value : '••••••••') : <em className="infovault-empty-val">{tx('未填写', 'Empty')}</em>}
                          </span>
                          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                            {fld.sensitive && fld.value && (
                              <button
                                type="button"
                                className="btn btn-sm btn-icon"
                                title={isRevealed ? tx('隐藏', 'Hide') : tx('显示', 'Reveal')}
                                onClick={() =>
                                  setRevealedFields((prev) => ({ ...prev, [fKey]: !prev[fKey] }))
                                }
                              >
                                {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-icon"
                              disabled={!fld.value}
                              title={tx('复制该字段', 'Copy value')}
                              onClick={() => void handleCopy(fKey, fld.value)}
                            >
                              {copiedKey === fKey ? <Check size={12} color="var(--ok)" /> : <Copy size={12} />}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {mode === 'edit' && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() =>
                          updateSection(activeSection.id, (s) => ({
                            ...s,
                            items: s.items.map((x) =>
                              x.id === it.id
                                ? {
                                    ...x,
                                    fields: [...x.fields, { id: createInfoVaultId('fld'), label: '', value: '' }],
                                  }
                                : x,
                            ),
                          }))
                        }
                      >
                        <Plus size={12} /> {tx('新增字段', 'Add Field')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add section modal */}
      {showSecModal && (
        <div className="modal-backdrop" onClick={() => setShowSecModal(false)}>
          <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{tx('新增信息匣分栏', 'New Section')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setShowSecModal(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="input"
                placeholder={tx('例如：常用地址、紧急联系人、银行账户…', 'e.g. Contacts, Bank Accounts')}
                value={secDraftTitle}
                onChange={(e) => setSecDraftTitle(e.target.value)}
                autoFocus
              />
              <CustomSelect
                className="select"
                value={secDraftKind}
                onChange={(e) => setSecDraftKind(e.target.value as InfoVaultSection['kind'])}
              >
                <option value="custom">{tx('自定义分栏', 'Custom')}</option>
                <option value="personal">{tx('个人信息', 'Personal')}</option>
                <option value="cards">{tx('卡片与证件', 'Cards & IDs')}</option>
                <option value="certs">{tx('证书与奖项', 'Certificates')}</option>
              </CustomSelect>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => setShowSecModal(false)}>{tx('取消', 'Cancel')}</button>
              <button type="button" className="btn btn-sm btn-primary" disabled={!secDraftTitle.trim()} onClick={handleAddSection}>
                {tx('创建', 'Create')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set / Remove password modal */}
      {pwModal && (
        <div className="modal-backdrop" onClick={() => setPwModal(null)}>
          <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{pwModal === 'set' ? tx('设置信息匣密码', 'Set InfoVault Password') : tx('移除信息匣密码', 'Remove Password')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setPwModal(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {hasPassword && (
                <input
                  type="password"
                  className="input"
                  placeholder={tx('请输入原密码', 'Current password')}
                  value={oldPwInput}
                  onChange={(e) => setOldPwInput(e.target.value)}
                />
              )}
              {pwModal === 'set' && (
                <input
                  type="password"
                  className="input"
                  placeholder={tx('请输入新密码（至少 4 位）', 'New password (min 4 chars)')}
                  value={newPwInput}
                  onChange={(e) => setNewPwInput(e.target.value)}
                  autoFocus
                />
              )}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => setPwModal(null)}>{tx('取消', 'Cancel')}</button>
              <button type="button" className="btn btn-sm btn-primary" disabled={pwBusy} onClick={() => void handleConfirmPasswordModal()}>
                {pwBusy ? tx('处理中…', 'Working…') : tx('确认', 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
