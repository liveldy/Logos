import React, { useEffect, useState } from 'react';
import {
  Check,
  HardDrive,
  Infinity as InfinityIcon,
  Lock,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { api, getAuthToken } from '../api';
import { CloudUser, MembershipStats, MembershipTierInfo } from '../types';
import { useDialog } from './DialogContext';

interface MembershipModalProps {
  user: CloudUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onJumpToKB?: () => void;
  onJumpToShare?: () => void;
  onUserUpdated?: (u: CloudUser) => void;
}

interface TierPresentation {
  id: string;
  zhName: string;
  enName: string;
  tagLabel: string;
  track: 'growth' | 'community';
  featured?: boolean;
  perks: { icon: React.ReactNode; text: string }[];
  requirements: (st: MembershipStats | null) => { label: string; current: number; target: number; unit: string }[];
  requirementNote: string;
}

const DEFAULT_TIERS: MembershipTierInfo[] = [
  {
    id: 'arche',
    level: 1,
    name_zh: '启蒙',
    name_en: 'Arche',
    full_name: '启蒙（Arche）',
    storage_bytes: 64 * 1024 * 1024,
    daily_tool_limit: 500,
    unlock_rule: '登录后自动解锁',
    unlocked: true,
    current: false,
  },
  {
    id: 'paideia',
    level: 2,
    name_zh: '博学',
    name_en: 'Paideia',
    full_name: '博学（Paideia）',
    storage_bytes: 128 * 1024 * 1024,
    daily_tool_limit: 1000,
    unlock_rule: '累计登录满 3 天解锁',
    unlocked: false,
    current: false,
  },
  {
    id: 'dianoia',
    level: 3,
    name_zh: '明辨',
    name_en: 'Dianoia',
    full_name: '明辨（Dianoia）',
    storage_bytes: 256 * 1024 * 1024,
    daily_tool_limit: 2000,
    unlock_rule: '累计登录满 7 天解锁',
    unlocked: false,
    current: false,
  },
  {
    id: 'noesis',
    level: 4,
    name_zh: '哲思',
    name_en: 'Noesis',
    full_name: '哲思（Noesis）',
    storage_bytes: 512 * 1024 * 1024,
    daily_tool_limit: 5000,
    unlock_rule: '审核共享满 3 本书籍或 10 篇文档解锁',
    unlocked: false,
    current: false,
  },
  {
    id: 'ergon',
    level: 5,
    name_zh: '笃行',
    name_en: 'Ergon',
    full_name: '笃行（Ergon）',
    storage_bytes: 1024 * 1024 * 1024,
    daily_tool_limit: -1,
    unlock_rule: '审核共享满 5 本书籍或 20 篇文档解锁',
    unlocked: false,
    current: false,
  },
];

const TIER_PRESENTATION: Record<string, TierPresentation> = {
  arche: {
    id: 'arche',
    zhName: '启蒙',
    enName: 'Arche',
    tagLabel: '默认',
    track: 'growth',
    perks: [
      { icon: <HardDrive size={14} />, text: '64 MB 云端空间' },
      { icon: <Zap size={14} />, text: '每日 500 次工具调用额度' },
    ],
    requirements: () => [],
    requirementNote: '登录后自动解锁',
  },
  paideia: {
    id: 'paideia',
    zhName: '博学',
    enName: 'Paideia',
    tagLabel: '成长',
    track: 'growth',
    perks: [
      { icon: <HardDrive size={14} />, text: '128 MB 云端空间' },
      { icon: <Zap size={14} />, text: '每日 1,000 次工具调用额度' },
    ],
    requirements: (st) => [
      { label: '累计登录', current: st?.login_days || 0, target: 3, unit: '天' },
    ],
    requirementNote: '累计登录满 3 天解锁',
  },
  dianoia: {
    id: 'dianoia',
    zhName: '明辨',
    enName: 'Dianoia',
    tagLabel: '推荐',
    track: 'growth',
    featured: true,
    perks: [
      { icon: <HardDrive size={14} />, text: '256 MB 云端空间' },
      { icon: <Zap size={14} />, text: '每日 2,000 次工具调用额度' },
    ],
    requirements: (st) => [
      { label: '累计登录', current: st?.login_days || 0, target: 7, unit: '天' },
    ],
    requirementNote: '累计登录满 7 天解锁',
  },
  noesis: {
    id: 'noesis',
    zhName: '哲思',
    enName: 'Noesis',
    tagLabel: '共享',
    track: 'community',
    perks: [
      { icon: <HardDrive size={14} />, text: '512 MB 云端空间' },
      { icon: <Zap size={14} />, text: '每日 5,000 次工具调用额度' },
    ],
    requirements: (st) => [
      { label: '审核共享书籍', current: st?.shared_books_total || 0, target: 3, unit: '本' },
      { label: '审核共享文档', current: st?.shared_docs_total || 0, target: 10, unit: '篇' },
    ],
    requirementNote: '审核共享满 3 本书籍或 10 篇文档解锁',
  },
  ergon: {
    id: 'ergon',
    zhName: '笃行',
    enName: 'Ergon',
    tagLabel: '旗舰',
    track: 'community',
    perks: [
      { icon: <HardDrive size={14} />, text: '1 GB 云端空间' },
      { icon: <InfinityIcon size={14} />, text: '每日无限次工具调用额度' },
    ],
    requirements: (st) => [
      { label: '审核共享书籍', current: st?.shared_books_total || 0, target: 5, unit: '本' },
      { label: '审核共享文档', current: st?.shared_docs_total || 0, target: 20, unit: '篇' },
    ],
    requirementNote: '审核共享满 5 本书籍或 20 篇文档解锁',
  },
};

export const MembershipModal: React.FC<MembershipModalProps> = ({
  user,
  onClose,
  onRequireAuth,
  onJumpToKB,
  onJumpToShare,
  onUserUpdated,
}) => {
  const dialog = useDialog();
  const [liveUser, setLiveUser] = useState<CloudUser | null>(user);
  const [segment, setSegment] = useState<'all' | 'growth' | 'community'>('all');

  useEffect(() => {
    setLiveUser(user);
  }, [user]);

  useEffect(() => {
    if (!getAuthToken()) return;
    api
      .cloudMe()
      .then((u: CloudUser) => {
        setLiveUser(u);
        onUserUpdated?.(u);
      })
      .catch(() => {});
  }, []);

  const membership = liveUser?.membership;
  const stats = membership?.stats || null;
  const tiers = membership?.tiers && membership.tiers.length > 0 ? membership.tiers : DEFAULT_TIERS;
  const currentTier = membership?.current_tier;

  const visibleTiers = tiers.filter((t) => {
    const meta = TIER_PRESENTATION[t.id];
    if (!meta || segment === 'all') return true;
    return meta.track === segment;
  });

  const prevTierById = new Map<string, MembershipTierInfo>();
  tiers.forEach((t, idx) => {
    if (idx > 0) prevTierById.set(t.id, tiers[idx - 1]);
  });

  const handleCardCTA = (tier: MembershipTierInfo, meta: TierPresentation, prereqName?: string) => {
    if (!liveUser) {
      onClose();
      onRequireAuth();
      return;
    }
    if (tier.current) return;
    if (tier.unlocked) {
      dialog.toast(`当前已生效更高等级「${currentTier?.full_name || tier.full_name}」`, 'info');
      return;
    }
    if (prereqName) {
      dialog.toast(`需按顺序先解锁上一等级「${prereqName}」`, 'info');
      return;
    }
    if (meta.track === 'community') {
      onClose();
      if (onJumpToShare) {
        onJumpToShare();
      }
      return;
    }
    onClose();
    if (onJumpToKB) {
      onJumpToKB();
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card membership-modal" onClick={(e) => e.stopPropagation()}>
        <button className="btn btn-icon membership-close-btn" onClick={onClose} title="关闭" aria-label="关闭">
          <X size={17} />
        </button>

        <div className="membership-hero">
          <h2>会员权益</h2>

          <div className="membership-seg-switch" role="tablist" aria-label="等级分类">
            <button
              type="button"
              className={segment === 'all' ? 'active' : ''}
              onClick={() => setSegment('all')}
            >
              全部
            </button>
            <button
              type="button"
              className={segment === 'growth' ? 'active' : ''}
              onClick={() => setSegment('growth')}
            >
              个人成长
            </button>
            <button
              type="button"
              className={segment === 'community' ? 'active' : ''}
              onClick={() => setSegment('community')}
            >
              社区共享
            </button>
          </div>

          {liveUser && membership && currentTier && stats ? (
            <div className="membership-live-bar">
              <span>
                当前：<strong>{currentTier.full_name}</strong>
              </span>
              <span className="membership-bar-dot" />
              <span>
                今日工具：<strong>{stats.today_tool_calls}</strong> /{' '}
                {currentTier.daily_tool_limit < 0 ? '无限次' : `${currentTier.daily_tool_limit} 次`}
              </span>
              <span className="membership-bar-dot" />
              <span>累计登录 {stats.login_days} 天</span>
              <span className="membership-bar-dot" />
              <span>
                审核共享 {stats.shared_books_total} 书 · {stats.shared_docs_total} 篇
              </span>
            </div>
          ) : (
            <div className="membership-live-bar">
              <span>登录 Holos 账号自动同步权益与解锁进度</span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  onClose();
                  onRequireAuth();
                }}
              >
                Holos 登录
              </button>
            </div>
          )}
        </div>

        <div className={`membership-cards-grid cols-${visibleTiers.length}`}>
          {visibleTiers.map((tier) => {
            const meta = TIER_PRESENTATION[tier.id];
            if (!meta) return null;
            const prevTier = prevTierById.get(tier.id);
            const prevMeta = prevTier ? TIER_PRESENTATION[prevTier.id] : undefined;
            const prereqLocked = !!liveUser && !tier.unlocked && !!prevTier && !prevTier.unlocked;
            const reqRows = meta.requirements(stats);
            const isHighlighted = !!liveUser ? tier.current : !!meta.featured;

            let ctaText = '未解锁';
            if (!liveUser) ctaText = '登录后启用';
            else if (tier.current) ctaText = '当前等级';
            else if (tier.unlocked) ctaText = '已解锁';
            else if (prereqLocked && prevMeta) ctaText = `需先解锁${prevMeta.zhName}`;
            else if (meta.track === 'community') ctaText = '前往共享区';
            else ctaText = '未解锁';

            return (
              <article
                key={tier.id}
                className={`plan-card ${isHighlighted ? 'is-featured' : ''} ${tier.current ? 'is-current' : ''}`}
              >
                <div className="plan-card-top">
                  <span className="plan-en-tag">{meta.enName}</span>
                  <span
                    className={`plan-status-tag ${
                      tier.current ? 'is-current' : tier.unlocked && liveUser ? 'is-unlocked' : meta.featured ? 'is-rec' : ''
                    }`}
                  >
                    {tier.current
                      ? '当前生效'
                      : tier.unlocked && liveUser
                        ? '已解锁'
                        : meta.tagLabel}
                  </span>
                </div>

                <h3 className="plan-card-title">{meta.zhName}</h3>

                <button
                  type="button"
                  disabled={!!liveUser && (tier.current || prereqLocked || (meta.track === 'growth' && !tier.unlocked))}
                  className={`plan-cta-btn ${
                    tier.current
                      ? 'is-current-btn'
                      : !tier.unlocked && !prereqLocked && meta.featured
                        ? 'is-primary-cta'
                        : 'is-outline-cta'
                  }`}
                  onClick={() => handleCardCTA(tier, meta, prereqLocked ? prevMeta?.zhName : undefined)}
                >
                  {tier.current ? (
                    <>
                      <Check size={14} /> {ctaText}
                    </>
                  ) : tier.unlocked && liveUser ? (
                    <>
                      <Unlock size={14} /> {ctaText}
                    </>
                  ) : (
                    ctaText
                  )}
                </button>

                <ul className="plan-perks-list">
                  {meta.perks.map((p, idx) => (
                    <li key={idx}>
                      <span className="plan-perk-ic">{p.icon}</span>
                      <span>{p.text}</span>
                    </li>
                  ))}
                </ul>

                {!tier.unlocked && (
                  <div className="plan-card-footer">
                    <div className="plan-req-head">
                      {liveUser ? <Lock size={12} /> : <Check size={12} />}
                      <span>
                        {prereqLocked && prevMeta
                          ? `先解锁「${prevMeta.zhName}」，且${meta.requirementNote}`
                          : meta.requirementNote}
                      </span>
                    </div>
                    {reqRows.length > 0 && (
                      <div className="plan-req-bars">
                        {reqRows.map((row) => {
                          const pct = Math.min(100, Math.round((row.current / Math.max(1, row.target)) * 100));
                          const reached = row.current >= row.target;
                          return (
                            <div key={row.label} className="plan-req-item">
                              <div className="plan-req-meta">
                                <span>{row.label}</span>
                                <span className={`mono ${reached ? 'is-met' : ''}`}>
                                  {row.current.toLocaleString()} / {row.target.toLocaleString()} {row.unit}
                                </span>
                              </div>
                              <div className="plan-req-track">
                                <div className={`plan-req-fill ${reached ? 'is-met' : ''}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
