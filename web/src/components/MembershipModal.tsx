import React, { useEffect, useState } from 'react';
import {
  Check,
  HardDrive,
  Infinity as InfinityIcon,
  Lock,
  Sparkles,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { api, getAuthToken } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { CloudUser, MembershipStats, MembershipTierInfo } from '../types';
import { translateText, useI18n } from '../i18n';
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
  track: 'growth' | 'community';
  featured?: boolean;
  perks: { icon: React.ReactNode; text: string }[];
  requirements: (st: MembershipStats | null) => { label: string; current: number; target: number; unit: string }[];
  requirementNote: string;
}

function getDefaultTiers(): MembershipTierInfo[] {
  return [
    {
      id: 'arche',
      level: 1,
      name_zh: '启蒙',
      name_en: 'Arche',
      full_name: translateText('启蒙（Arche）', 'Arche (Level 1)'),
      storage_bytes: 64 * 1024 * 1024,
      daily_tool_limit: 500,
      unlock_rule: translateText('登录后自动解锁', 'Unlocked on sign-in'),
      unlocked: true,
      current: false,
    },
    {
      id: 'paideia',
      level: 2,
      name_zh: '博学',
      name_en: 'Paideia',
      full_name: translateText('博学（Paideia）', 'Paideia (Level 2)'),
      storage_bytes: 128 * 1024 * 1024,
      daily_tool_limit: 1000,
      unlock_rule: translateText('累计登录满 3 天解锁', '3 total login days to unlock'),
      unlocked: false,
      current: false,
    },
    {
      id: 'dianoia',
      level: 3,
      name_zh: '明辨',
      name_en: 'Dianoia',
      full_name: translateText('明辨（Dianoia）', 'Dianoia (Level 3)'),
      storage_bytes: 256 * 1024 * 1024,
      daily_tool_limit: 2000,
      unlock_rule: translateText('累计登录满 7 天解锁', '7 total login days to unlock'),
      unlocked: false,
      current: false,
    },
    {
      id: 'noesis',
      level: 4,
      name_zh: '哲思',
      name_en: 'Noesis',
      full_name: translateText('哲思（Noesis）', 'Noesis (Level 4)'),
      storage_bytes: 512 * 1024 * 1024,
      daily_tool_limit: 5000,
      unlock_rule: translateText('审核共享满 3 本书籍或 10 篇文档解锁', '3 shared books or 10 shared docs'),
      unlocked: false,
      current: false,
    },
    {
      id: 'ergon',
      level: 5,
      name_zh: '笃行',
      name_en: 'Ergon',
      full_name: translateText('笃行（Ergon）', 'Ergon (Level 5)'),
      storage_bytes: 1024 * 1024 * 1024,
      daily_tool_limit: -1,
      unlock_rule: translateText('审核共享满 5 本书籍或 20 篇文档解锁', '5 shared books or 20 shared docs'),
      unlocked: false,
      current: false,
    },
  ];
}

function getTierPresentation(baseDailyTokens = 10000): Record<string, TierPresentation> {
  const fmtTok = (mult: number) => `${(baseDailyTokens * mult).toLocaleString()} token`;
  return {
    arche: {
      id: 'arche',
      zhName: '启蒙',
      enName: 'Arche',
      track: 'growth',
      perks: [
        { icon: <HardDrive size={14} />, text: translateText('64 MB 云端空间', '64 MB Cloud Storage') },
        { icon: <Zap size={14} />, text: translateText('每日 500 次工具调用额度', '500 Daily Tool Calls') },
      ],
      requirements: () => [],
      requirementNote: translateText('登录后自动解锁', 'Unlocked on sign-in'),
    },
    paideia: {
      id: 'paideia',
      zhName: '博学',
      enName: 'Paideia',
      track: 'growth',
      perks: [
        { icon: <HardDrive size={14} />, text: translateText('128 MB 云端空间', '128 MB Cloud Storage') },
        { icon: <Zap size={14} />, text: translateText('每日 1,000 次工具调用额度', '1,000 Daily Tool Calls') },
      ],
      requirements: (st) => [
        { label: translateText('累计登录', 'Login Days'), current: st?.login_days || 0, target: 3, unit: translateText('天', 'days') },
      ],
      requirementNote: translateText('累计登录满 3 天解锁', '3 total login days to unlock'),
    },
    dianoia: {
      id: 'dianoia',
      zhName: '明辨',
      enName: 'Dianoia',
      track: 'growth',
      perks: [
        { icon: <HardDrive size={14} />, text: translateText('256 MB 云端空间', '256 MB Cloud Storage') },
        { icon: <Zap size={14} />, text: translateText('每日 2,000 次工具调用额度', '2,000 Daily Tool Calls') },
        { icon: <Sparkles size={14} />, text: translateText(`每日官方 AI 1 倍额度（${fmtTok(1)}）`, `Official AI 1× daily quota (${fmtTok(1)})`) },
      ],
      requirements: (st) => [
        { label: translateText('累计登录', 'Login Days'), current: st?.login_days || 0, target: 7, unit: translateText('天', 'days') },
      ],
      requirementNote: translateText('累计登录满 7 天解锁', '7 total login days to unlock'),
    },
    noesis: {
      id: 'noesis',
      zhName: '哲思',
      enName: 'Noesis',
      track: 'community',
      perks: [
        { icon: <HardDrive size={14} />, text: translateText('512 MB 云端空间', '512 MB Cloud Storage') },
        { icon: <Zap size={14} />, text: translateText('每日 5,000 次工具调用额度', '5,000 Daily Tool Calls') },
        { icon: <Sparkles size={14} />, text: translateText(`每日官方 AI 2 倍额度（${fmtTok(2)}）`, `Official AI 2× daily quota (${fmtTok(2)})`) },
      ],
      requirements: (st) => [
        { label: translateText('审核共享书籍', 'Approved Books'), current: st?.shared_books_total || 0, target: 3, unit: translateText('本', 'books') },
        { label: translateText('审核共享文档', 'Approved Docs'), current: st?.shared_docs_total || 0, target: 10, unit: translateText('篇', 'docs') },
      ],
      requirementNote: translateText('审核共享满 3 本书籍或 10 篇文档解锁', '3 shared books or 10 shared docs'),
    },
    ergon: {
      id: 'ergon',
      zhName: '笃行',
      enName: 'Ergon',
      track: 'community',
      perks: [
        { icon: <HardDrive size={14} />, text: translateText('1 GB 云端空间', '1 GB Cloud Storage') },
        { icon: <InfinityIcon size={14} />, text: translateText('每日无限次工具调用额度', 'Unlimited Daily Tool Calls') },
        { icon: <Sparkles size={14} />, text: translateText(`每日官方 AI 5 倍额度（${fmtTok(5)}）`, `Official AI 5× daily quota (${fmtTok(5)})`) },
      ],
      requirements: (st) => [
        { label: translateText('审核共享书籍', 'Approved Books'), current: st?.shared_books_total || 0, target: 5, unit: translateText('本', 'books') },
        { label: translateText('审核共享文档', 'Approved Docs'), current: st?.shared_docs_total || 0, target: 20, unit: translateText('篇', 'docs') },
      ],
      requirementNote: translateText('审核共享满 5 本书籍或 20 篇文档解锁', '5 shared books or 20 shared docs'),
    },
  };
}

export const MembershipModal: React.FC<MembershipModalProps> = ({
  user,
  onClose,
  onRequireAuth,
  onJumpToKB,
  onJumpToShare,
  onUserUpdated,
}) => {
  const { lang, tx } = useI18n();
  const dialog = useDialog();
  const [liveUser, setLiveUser] = useState<CloudUser | null>(user);
  const [baseDailyTokens, setBaseDailyTokens] = useState<number>(10000);

  useEffect(() => {
    setLiveUser(user);
  }, [user]);

  useEffect(() => {
    if (!IS_PORTABLE_EDITION) {
      api
        .getOfficialAIStatus()
        .then((st) => {
          if (st?.base_daily_tokens && st.base_daily_tokens > 0) {
            setBaseDailyTokens(st.base_daily_tokens);
          }
        })
        .catch(() => {});
    }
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
  const defaultTiers = getDefaultTiers();
  const tierPresentation = getTierPresentation(baseDailyTokens);
  const tiers = membership?.tiers && membership.tiers.length > 0 ? membership.tiers : defaultTiers;
  const currentTier = membership?.current_tier;

  const visibleTiers = tiers.filter((t) => !!tierPresentation[t.id]);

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
      const curDisp = currentTier ? (lang === 'en' ? currentTier.name_en : currentTier.full_name) : (lang === 'en' ? tier.name_en : tier.full_name);
      dialog.toast(tx(`当前已生效更高等级「${curDisp}」`, `Higher tier "${curDisp}" is already active`), 'info');
      return;
    }
    if (prereqName) {
      dialog.toast(tx(`需按顺序先解锁上一等级「${prereqName}」`, `Unlock prerequisite tier "${prereqName}" first`), 'info');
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
        <button className="btn btn-icon membership-close-btn" onClick={onClose} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
          <X size={17} />
        </button>

        <div className="membership-hero">
          <h2>{tx('会员权益', 'Membership Tiers')}</h2>

          {liveUser && membership && currentTier && stats ? (
            <div className="membership-live-bar">
              <span>
                {tx('当前：', 'Current: ')}<strong>{lang === 'en' ? currentTier.name_en : currentTier.full_name}</strong>
              </span>
              <span className="membership-bar-dot" />
              <span>
                {tx('今日工具：', 'Tools today: ')}<strong>{stats.today_tool_calls}</strong> /{' '}
                {currentTier.daily_tool_limit < 0 ? tx('无限次', 'Unlimited') : `${currentTier.daily_tool_limit}${tx(' 次', '')}`}
              </span>
              <span className="membership-bar-dot" />
              <span>{tx(`累计登录 ${stats.login_days} 天`, `${stats.login_days} login days`)}</span>
              <span className="membership-bar-dot" />
              <span>
                {tx(`审核共享 ${stats.shared_books_total} 书 · ${stats.shared_docs_total} 篇`, `Shared ${stats.shared_books_total} books · ${stats.shared_docs_total} docs`)}
              </span>
            </div>
          ) : (
            <div className="membership-live-bar">
              <span>{tx('登录 Holos 账号自动同步权益与解锁进度', 'Sign in with Holos to sync tier benefits & unlock progress')}</span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  onClose();
                  onRequireAuth();
                }}
              >
                {tx('Holos 登录', 'Holos Sign In')}
              </button>
            </div>
          )}
        </div>

        <div className={`membership-cards-grid cols-${visibleTiers.length}`}>
          {visibleTiers.map((tier) => {
            const meta = tierPresentation[tier.id];
            if (!meta) return null;
            const prevTier = prevTierById.get(tier.id);
            const prevMeta = prevTier ? tierPresentation[prevTier.id] : undefined;
            const prereqLocked = !!liveUser && !tier.unlocked && !!prevTier && !prevTier.unlocked;
            const reqRows = meta.requirements(stats);
            const isHighlighted = !!liveUser ? tier.current : !!meta.featured;
            const tierDisplayTitle = lang === 'en' ? meta.enName : meta.zhName;

            let ctaText = tx('未解锁', 'Locked');
            if (!liveUser) ctaText = tx('登录后启用', 'Sign in to enable');
            else if (tier.current) ctaText = tx('当前等级', 'Current Tier');
            else if (tier.unlocked) ctaText = tx('已解锁', 'Unlocked');
            else if (prereqLocked && prevMeta) ctaText = tx(`需先解锁${prevMeta.zhName}`, `Unlock ${prevMeta.enName} first`);
            else if (meta.track === 'community') ctaText = tx('前往共享区', 'Go to Shared');
            else ctaText = tx('未解锁', 'Locked');

            return (
              <article
                key={tier.id}
                className={`plan-card ${isHighlighted ? 'is-featured' : ''} ${tier.current ? 'is-current' : ''}`}
              >
                <div className="plan-card-top">
                  <span className="plan-en-tag">{meta.enName}</span>
                  {(tier.current || (tier.unlocked && liveUser)) && (
                    <span className={`plan-status-tag ${tier.current ? 'is-current' : 'is-unlocked'}`}>
                      {tier.current ? tx('当前生效', 'Active') : tx('已解锁', 'Unlocked')}
                    </span>
                  )}
                </div>

                <h3 className="plan-card-title">{tierDisplayTitle}</h3>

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
                          ? tx(`先解锁「${prevMeta.zhName}」，且${meta.requirementNote}`, `Unlock "${prevMeta.enName}" first, and ${meta.requirementNote}`)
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
