import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Cloud,
  Crown,
  FileText,
  HardDrive,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  Sparkles,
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
  planBadge: string;
  headline: string;
  capacityLabel: string;
  capacitySub: string;
  quotaLabel: string;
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
    unlock_rule: '完成账号登录后即刻启用',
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
    unlock_rule: '累计登录满 3 天或累计编辑保存满 10 万字自动晋升',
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
    unlock_rule: '累计登录满 7 天或累计编辑保存满 100 万字自动晋升',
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
    unlock_rule: '通过审核共享满 3 本书籍、10 篇文档或 10 万字自动晋升',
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
    unlock_rule: '通过审核共享满 5 本书籍、20 篇文档或 100 万字自动晋升',
    unlocked: false,
    current: false,
  },
];

const TIER_PRESENTATION: Record<string, TierPresentation> = {
  arche: {
    id: 'arche',
    zhName: '启蒙版',
    enName: 'Arche',
    planBadge: '基础版',
    headline: '轻量起步，满足日常笔记整理、公式渲染与标准工具辅助。',
    capacityLabel: '64 MB',
    capacitySub: '/ 云端空间',
    quotaLabel: '每日可用 500 次工具调用',
    track: 'growth',
    perks: [
      { icon: <HardDrive size={14} />, text: '64 MB 云端知识库与附件托管空间' },
      { icon: <Zap size={14} />, text: '每日最高 500 次 AI 与工具链调用额度' },
      { icon: <Cloud size={14} />, text: 'Holos 三端账号实时同步与历史快照' },
      { icon: <FileText size={14} />, text: 'Word 式可视化编辑与 LaTeX 公式导出' },
      { icon: <Check size={14} />, text: '支持共享区公开链接与二维码分发' },
    ],
    requirements: () => [],
    requirementNote: '完成 Holos 账号登录后自动激活本基础方案',
  },
  paideia: {
    id: 'paideia',
    zhName: '博学版',
    enName: 'Paideia',
    planBadge: '创作进阶',
    headline: '容量与每日工具调用额度双双翻倍，助力持续科研笔记积累。',
    capacityLabel: '128 MB',
    capacitySub: '/ 云端空间',
    quotaLabel: '每日可用 1,000 次工具调用',
    track: 'growth',
    perks: [
      { icon: <HardDrive size={14} />, text: '128 MB 云端存储配额，承载多部专题书稿' },
      { icon: <Zap size={14} />, text: '每日 1,000 次 AI 助手与文档工具调用' },
      { icon: <Cloud size={14} />, text: '三端全量快照留存与历史版本可回溯' },
      { icon: <Sparkles size={14} />, text: '批量智能文档转换与科学矢量图生成' },
      { icon: <Check size={14} />, text: '完整承接启蒙版所有基础与编辑权益' },
    ],
    requirements: (st) => [
      { label: '累计登录天数', current: st?.login_days || 0, target: 3, unit: '天' },
      { label: '累计编辑保存字数', current: st?.edited_chars_total || 0, target: 100_000, unit: '字' },
    ],
    requirementNote: '满足以下任意一项成长指标即自动升级',
  },
  dianoia: {
    id: 'dianoia',
    zhName: '明辨版',
    enName: 'Dianoia',
    planBadge: '推荐成长',
    headline: '面向深度创作者与大型书库维护，提供充沛空间与高频工具支撑。',
    capacityLabel: '256 MB',
    capacitySub: '/ 云端空间',
    quotaLabel: '每日可用 2,000 次工具调用',
    track: 'growth',
    featured: true,
    perks: [
      { icon: <HardDrive size={14} />, text: '256 MB 云端空间，容纳长篇课程讲义与附件' },
      { icon: <Zap size={14} />, text: '每日 2,000 次高并发 AI 与转换工具额度' },
      { icon: <Layers size={14} />, text: '多书籍并行同步与长周期对话断点续传' },
      { icon: <Sparkles size={14} />, text: '大型 PDF 分片转换与图表提取顺畅运行' },
      { icon: <Check size={14} />, text: '完整继承博学版全部功能与同步能力' },
    ],
    requirements: (st) => [
      { label: '累计登录天数', current: st?.login_days || 0, target: 7, unit: '天' },
      { label: '累计编辑保存字数', current: st?.edited_chars_total || 0, target: 1_000_000, unit: '字' },
    ],
    requirementNote: '满足以下任意一项成长指标即自动升级',
  },
  noesis: {
    id: 'noesis',
    zhName: '哲思版',
    enName: 'Noesis',
    planBadge: '共享回馈',
    headline: '致敬优质知识贡献者，以社区分享成果解锁 512 MB 大容量空间。',
    capacityLabel: '512 MB',
    capacitySub: '/ 云端空间',
    quotaLabel: '每日可用 5,000 次工具调用',
    track: 'community',
    perks: [
      { icon: <HardDrive size={14} />, text: '512 MB 超大云端容量，海量资料从容归档' },
      { icon: <Zap size={14} />, text: '每日 5,000 次高强度检索与全链路工具额度' },
      { icon: <BookOpen size={14} />, text: '共享区个人作品持续迭代与原位同步分发' },
      { icon: <Award size={14} />, text: '社区共享成果永久累计计入，下架不回退' },
      { icon: <Check size={14} />, text: '完整继承明辨版全部创作与多端协同特权' },
    ],
    requirements: (st) => [
      { label: '已审核共享书籍', current: st?.shared_books_total || 0, target: 3, unit: '本' },
      { label: '已审核共享文档', current: st?.shared_docs_total || 0, target: 10, unit: '篇' },
      { label: '已审核共享字数', current: st?.shared_chars_total || 0, target: 100_000, unit: '字' },
    ],
    requirementNote: '满足以下任意一项共享贡献条件即自动升级',
  },
  ergon: {
    id: 'ergon',
    zhName: '笃行版',
    enName: 'Ergon',
    planBadge: '旗舰权益',
    headline: '知明Logos 最高等级会员方案，1 GB 云端容量与每日无限工具调用。',
    capacityLabel: '1 GB',
    capacitySub: '/ 云端空间',
    quotaLabel: '每日工具调用不限次数',
    track: 'community',
    perks: [
      { icon: <HardDrive size={14} />, text: '1 GB 顶格云端知识库存储空间与产物托管' },
      { icon: <InfinityIcon size={14} />, text: 'AI 助手与全部工程工具每日无限制调用' },
      { icon: <Crown size={14} />, text: '全平台高并发任务与科研工作流畅行无阻' },
      { icon: <Award size={14} />, text: '高阶学者贡献认证，永久保留累计贡献积分' },
      { icon: <Check size={14} />, text: '囊括哲思版与全部前序等级的所有高级特权' },
    ],
    requirements: (st) => [
      { label: '已审核共享书籍', current: st?.shared_books_total || 0, target: 5, unit: '本' },
      { label: '已审核共享文档', current: st?.shared_docs_total || 0, target: 20, unit: '篇' },
      { label: '已审核共享字数', current: st?.shared_chars_total || 0, target: 1_000_000, unit: '字' },
    ],
    requirementNote: '满足以下任意一项共享贡献条件即自动升级',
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

  const handleCardCTA = (tier: MembershipTierInfo, meta: TierPresentation) => {
    if (!liveUser) {
      onClose();
      onRequireAuth();
      return;
    }
    if (tier.current) return;
    if (tier.unlocked) {
      dialog.toast(`您已解锁更高权益「${currentTier?.full_name || tier.full_name}」`, 'info');
      return;
    }
    if (meta.track === 'community') {
      onClose();
      if (onJumpToShare) {
        onJumpToShare();
        dialog.toast(`发布书籍或文档并审核通过后即可解锁「${meta.zhName}」`, 'info');
      }
      return;
    }
    onClose();
    if (onJumpToKB) {
      onJumpToKB();
      dialog.toast(`持续登录与保存编辑笔记即可解锁「${meta.zhName}」`, 'info');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card membership-modal" onClick={(e) => e.stopPropagation()}>
        <button className="btn btn-icon membership-close-btn" onClick={onClose} title="关闭" aria-label="关闭">
          <X size={17} />
        </button>

        <div className="membership-hero">
          <h2>会员等级与成长权益</h2>
          <p className="membership-subtitle">
            依实际使用活跃度与知识贡献自动晋升，云端存储空间与每日工具额度即时生效，无须额外付费。
          </p>

          <div className="membership-seg-switch" role="tablist" aria-label="套餐分类">
            <button
              type="button"
              className={segment === 'all' ? 'active' : ''}
              onClick={() => setSegment('all')}
            >
              全部方案
            </button>
            <button
              type="button"
              className={segment === 'growth' ? 'active' : ''}
              onClick={() => setSegment('growth')}
            >
              个人创作进阶
            </button>
            <button
              type="button"
              className={segment === 'community' ? 'active' : ''}
              onClick={() => setSegment('community')}
            >
              社区共享回馈
            </button>
          </div>

          {liveUser && membership && currentTier && stats ? (
            <div className="membership-live-bar">
              <span>
                当前方案：<strong>{currentTier.full_name}</strong>
              </span>
              <span className="membership-bar-dot" />
              <span>
                今日工具调用：<strong>{stats.today_tool_calls}</strong> /{' '}
                {currentTier.daily_tool_limit < 0 ? '不限次数' : `${currentTier.daily_tool_limit} 次`}
              </span>
              <span className="membership-bar-dot" />
              <span>累计登录 {stats.login_days} 天</span>
              <span className="membership-bar-dot" />
              <span>累计保存 {stats.edited_chars_total.toLocaleString()} 字</span>
              <span className="membership-bar-dot" />
              <span>
                已审核共享 {stats.shared_books_total} 书 · {stats.shared_docs_total} 篇 ·{' '}
                {stats.shared_chars_total.toLocaleString()} 字
              </span>
            </div>
          ) : (
            <div className="membership-live-bar">
              <span>登录后即可同步您的累计成长进度并自动激活对应会员配额</span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  onClose();
                  onRequireAuth();
                }}
              >
                登录 Holos 账号
              </button>
            </div>
          )}
        </div>

        <div className={`membership-cards-grid cols-${visibleTiers.length}`}>
          {visibleTiers.map((tier) => {
            const meta = TIER_PRESENTATION[tier.id];
            if (!meta) return null;
            const reqRows = meta.requirements(stats);
            const isHighlighted = !!liveUser ? tier.current : !!meta.featured;

            let ctaText = '查看解锁方式';
            if (!liveUser) ctaText = '登录后自动启用';
            else if (tier.current) ctaText = '你的当前套餐';
            else if (tier.unlocked) ctaText = '已解锁该权益';
            else if (meta.track === 'community') ctaText = '前往共享区贡献';
            else ctaText = '前往知识库创作';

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
                        : meta.planBadge}
                  </span>
                </div>

                <h3 className="plan-card-title">{meta.zhName}</h3>
                <p className="plan-card-desc">{meta.headline}</p>

                <div className="plan-capacity-block">
                  <div className="plan-capacity-row">
                    <span className="plan-capacity-val">{meta.capacityLabel}</span>
                    <span className="plan-capacity-unit">{meta.capacitySub}</span>
                  </div>
                  <div className="plan-quota-line">{meta.quotaLabel}</div>
                </div>

                <button
                  type="button"
                  disabled={!!liveUser && tier.current}
                  className={`plan-cta-btn ${
                    tier.current
                      ? 'is-current-btn'
                      : !tier.unlocked && meta.featured
                        ? 'is-primary-cta'
                        : 'is-outline-cta'
                  }`}
                  onClick={() => handleCardCTA(tier, meta)}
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

                <div className="plan-card-footer">
                  <div className="plan-req-head">
                    {!tier.unlocked && liveUser ? <Lock size={12} /> : <Check size={12} />}
                    <span>{meta.requirementNote}</span>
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
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
