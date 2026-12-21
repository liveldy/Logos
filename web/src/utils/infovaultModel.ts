import { storagePrefix } from '../config/edition';

export type InfoVaultFieldType =
  | 'text'
  | 'date'
  | 'number'
  | 'currency'
  | 'phone'
  | 'email'
  | 'url'
  | 'multiline'
  | 'live_api';

export interface InfoVaultLiveAPIConfig {
  preset: 'wise' | 'paypal' | 'stripe' | 'custom';
  endpoint: string;
  method?: 'GET' | 'POST';
  auth_token?: string;
  json_path?: string;
  last_result?: string;
  last_fetched_at?: string;
}

export interface InfoVaultField {
  id: string;
  label: string;
  /** Primary value (kept synchronized with first non-empty entry of `values`) */
  value: string;
  /** Optional multi-value storage allowing each field to hold multiple values */
  values?: string[];
  field_type?: InfoVaultFieldType;
  sensitive?: boolean;
  live_api?: InfoVaultLiveAPIConfig;
  /** Optional hint for Resume auto-fill mapping */
  resume_key?: 'name' | 'gender' | 'birthdate' | 'phone' | 'email' | 'location' | 'school' | 'degree' | 'major' | 'title' | 'summary' | 'skills' | 'website' | '';
}

export function getFieldValues(f: InfoVaultField): string[] {
  if (Array.isArray(f.values) && f.values.length > 0) {
    return f.values.map((v) => String(v ?? ''));
  }
  return [String(f.value ?? '')];
}

export function getFieldNonEmptyValues(f: InfoVaultField): string[] {
  if (f.field_type === 'live_api') {
    const live = (f.live_api?.last_result ?? f.value ?? '').trim();
    return live ? [live] : [];
  }
  return getFieldValues(f)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function withFieldValues(f: InfoVaultField, nextValues: string[]): InfoVaultField {
  const safe = nextValues.length > 0 ? nextValues.map((v) => String(v ?? '')) : [''];
  const primary = safe.find((v) => v.trim()) ?? safe[0] ?? '';
  return { ...f, value: primary, values: safe };
}

export const INFOVAULT_FIELD_TYPES: Array<{ value: InfoVaultFieldType; zh: string; en: string }> = [
  { value: 'text', zh: '文本型', en: 'Text' },
  { value: 'date', zh: '日期型', en: 'Date' },
  { value: 'number', zh: '数字型', en: 'Number' },
  { value: 'currency', zh: '货币型', en: 'Currency' },
  { value: 'phone', zh: '号码型', en: 'Number / Phone' },
  { value: 'email', zh: '邮箱型', en: 'Email' },
  { value: 'url', zh: '链接型', en: 'URL' },
  { value: 'multiline', zh: '多行文本', en: 'Multiline' },
  { value: 'live_api', zh: '即时接口', en: 'Live API' },
];

export const LIVE_API_PRESETS: Record<
  'wise' | 'paypal' | 'stripe' | 'custom',
  { label: string; endpoint: string; method: 'GET' | 'POST'; jsonPath: string; note: string }
> = {
  wise: {
    label: 'Wise 多币种余额',
    endpoint: 'https://api.wise.com/v4/profiles/{profileId}/balances?types=STANDARD',
    method: 'GET',
    jsonPath: '0.amount.value',
    note: '支持个人或企业 Wise API Token（Bearer），可在账户设置 → Developer tools 生成',
  },
  paypal: {
    label: 'PayPal 商户余额',
    endpoint: 'https://api-m.paypal.com/v1/reporting/balances',
    method: 'GET',
    jsonPath: 'balances.0.total_balance.value',
    note: '仅支持已验证 PayPal Business 账户 OAuth2 Access Token',
  },
  stripe: {
    label: 'Stripe 账户余额',
    endpoint: 'https://api.stripe.com/v1/balance',
    method: 'GET',
    jsonPath: 'available.0.amount',
    note: '使用 Stripe Secret Key（Bearer sk_live_... 或 sk_test_...）',
  },
  custom: {
    label: '自定义 JSON 接口',
    endpoint: '',
    method: 'GET',
    jsonPath: 'data.balance',
    note: '',
  },
};

export function extractJsonPath(obj: any, path: string): string {
  const clean = (path || '').trim();
  if (!clean) return typeof obj === 'string' ? obj : JSON.stringify(obj);
  const parts = clean.split('.').filter(Boolean);
  let cur: any = obj;
  for (const p of parts) {
    if (cur == null) return '';
    cur = cur[p];
  }
  if (cur == null) return '';
  return typeof cur === 'object' ? JSON.stringify(cur) : String(cur);
}

export function sectionToMarkdown(sec: InfoVaultSection, includeSensitive: boolean): string {
  const lines: string[] = [`# ${sec.title}`, ''];
  for (const it of sec.items) {
    lines.push(`## ${it.title}`);
    if (it.subtitle) lines.push(`> ${it.subtitle}`);
    if (it.tags.length > 0) lines.push(`**标签**：${it.tags.map((t) => `\`${t}\``).join(' ')}`);
    lines.push('');
    if (it.fields.length > 0) {
      lines.push('| 字段 | 内容 |');
      lines.push('| --- | --- |');
      for (const f of it.fields) {
        const vals = getFieldNonEmptyValues(f);
        const val = f.sensitive && !includeSensitive ? '••••••（已脱敏）' : vals.join(vals.some((x) => x.includes('\n')) ? '\n' : ' / ');
        lines.push(`| ${f.label.replace(/\|/g, '\\|')} | ${(val || '').replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|')} |`);
      }
      lines.push('');
    }
    if (it.notes) {
      lines.push(it.notes, '');
    }
  }
  return lines.join('\n');
}

export interface InfoVaultAttachment {
  id: string;
  name: string;
  url: string;
  kind: 'image' | 'file';
}

export interface InfoVaultItem {
  id: string;
  title: string;
  subtitle?: string;
  tags: string[];
  fields: InfoVaultField[];
  attachments: InfoVaultAttachment[];
  notes?: string;
  updated_at?: string;
}

export interface InfoVaultSection {
  id: string;
  title: string;
  kind: 'personal' | 'cards' | 'certs' | 'custom';
  icon?: 'user' | 'card' | 'award' | 'folder';
  items: InfoVaultItem[];
}

export interface InfoVaultPresetField {
  label: string;
  field_type?: InfoVaultFieldType;
  sensitive?: boolean;
  resume_key?: InfoVaultField['resume_key'];
}

export interface InfoVaultPreset {
  id: string;
  name: string;
  subtitle?: string;
  section_kind?: InfoVaultSection['kind'];
  tags: string[];
  fields: InfoVaultPresetField[];
}

export interface InfoVaultData {
  version: number;
  sections: InfoVaultSection[];
  tags_library: string[];
  presets?: InfoVaultPreset[];
  updated_at: string;
}

export function createDefaultInfoVaultPresets(): InfoVaultPreset[] {
  return [
    {
      id: 'preset_id_card',
      name: '居民身份证',
      subtitle: '正反面拍照归档并分项快速复制',
      section_kind: 'cards',
      tags: ['身份', '常用'],
      fields: [
        { label: '姓名', field_type: 'text', resume_key: 'name' },
        { label: '证件号码', field_type: 'phone', sensitive: true },
        { label: '签发机关', field_type: 'text' },
        { label: '有效期限', field_type: 'text' },
        { label: '户籍地址', field_type: 'multiline' },
      ],
    },
    {
      id: 'preset_bank_card',
      name: '银行卡',
      subtitle: '储蓄卡 / 信用卡信息',
      section_kind: 'cards',
      tags: ['银行', '常用'],
      fields: [
        { label: '开户行', field_type: 'text' },
        { label: '卡号', field_type: 'phone', sensitive: true },
        { label: '开户支行', field_type: 'text' },
        { label: '预留手机号', field_type: 'phone' },
        { label: '有效期', field_type: 'text' },
      ],
    },
    {
      id: 'preset_passport',
      name: '护照 / 通行证',
      subtitle: '出入境证件记录',
      section_kind: 'cards',
      tags: ['身份'],
      fields: [
        { label: '英文姓名', field_type: 'text' },
        { label: '证件号码', field_type: 'phone', sensitive: true },
        { label: '签发日期', field_type: 'date' },
        { label: '有效期至', field_type: 'date' },
        { label: '签发地', field_type: 'text' },
      ],
    },
    {
      id: 'preset_cert',
      name: '证书与奖项',
      subtitle: '竞赛、职业资格或荣誉证书',
      section_kind: 'certs',
      tags: ['竞赛', '学历'],
      fields: [
        { label: '证书名称', field_type: 'text' },
        { label: '颁发机构', field_type: 'text' },
        { label: '获奖/颁发日期', field_type: 'date' },
        { label: '证书编号', field_type: 'text' },
        { label: '级别/等次', field_type: 'text' },
      ],
    },
  ];
}

export interface InfoVaultStatusView {
  has_password: boolean;
  locked: boolean;
  unlocked_until?: number;
  updated_at?: string;
  data?: InfoVaultData;
}

export function createInfoVaultId(prefix = 'iv'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultInfoVaultData(): InfoVaultData {
  const now = new Date().toISOString();
  return {
    version: 1,
    updated_at: now,
    tags_library: ['常用', '身份', '银行', '学历', '技能', '竞赛', '求职'],
    sections: [
      {
        id: 'sec_personal',
        title: '个人信息',
        kind: 'personal',
        icon: 'user',
        items: [
          {
            id: 'item_basic_profile',
            title: '基本资料',
            subtitle: '常用联系与教育背景',
            tags: ['常用', '求职'],
            updated_at: now,
            attachments: [],
            fields: [
              { id: 'f_name', label: '姓名', value: '', resume_key: 'name' },
              { id: 'f_gender', label: '性别', value: '', resume_key: 'gender' },
              { id: 'f_birth', label: '出生日期', value: '', resume_key: 'birthdate' },
              { id: 'f_phone', label: '手机号', value: '', resume_key: 'phone' },
              { id: 'f_email', label: '电子邮箱', value: '', resume_key: 'email' },
              { id: 'f_loc', label: '所在城市 / 地址', value: '', resume_key: 'location' },
              { id: 'f_school', label: '毕业院校', value: '', resume_key: 'school' },
              { id: 'f_degree', label: '学历', value: '', resume_key: 'degree' },
              { id: 'f_major', label: '专业', value: '', resume_key: 'major' },
              { id: 'f_target', label: '求职意向 / 职称', value: '', resume_key: 'title' },
              { id: 'f_skills', label: '技能特长', value: '', resume_key: 'skills' },
              { id: 'f_summary', label: '个人简介 / 自我评价', value: '', resume_key: 'summary' },
            ],
          },
        ],
      },
      {
        id: 'sec_cards',
        title: '卡片与证件',
        kind: 'cards',
        icon: 'card',
        items: [
          {
            id: 'item_id_card_tpl',
            title: '身份证',
            subtitle: '可上传正反面图片并在下方分项快速复制',
            tags: ['身份', '常用'],
            updated_at: now,
            attachments: [],
            fields: [
              { id: 'fc_no', label: '证件号码', value: '', sensitive: true },
              { id: 'fc_org', label: '签发机关', value: '' },
              { id: 'fc_valid', label: '有效期限', value: '' },
              { id: 'fc_addr', label: '户籍地址', value: '' },
            ],
          },
        ],
      },
      {
        id: 'sec_certs',
        title: '证书与奖项',
        kind: 'certs',
        icon: 'award',
        items: [],
      },
    ],
  };
}

export function normalizeInfoVaultData(raw: any): InfoVaultData {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sections)) {
    return createDefaultInfoVaultData();
  }
  const sections: InfoVaultSection[] = raw.sections.map((s: any, sIdx: number) => ({
    id: String(s?.id || createInfoVaultId(`sec${sIdx}`)),
    title: String(s?.title || `分栏 ${sIdx + 1}`),
    kind: s?.kind === 'personal' || s?.kind === 'cards' || s?.kind === 'certs' ? s.kind : 'custom',
    icon: s?.icon === 'user' || s?.icon === 'card' || s?.icon === 'award' || s?.icon === 'folder' ? s.icon : 'folder',
    items: Array.isArray(s?.items)
      ? s.items.map((it: any, iIdx: number) => ({
          id: String(it?.id || createInfoVaultId(`it${iIdx}`)),
          title: String(it?.title || '未命名条目'),
          subtitle: typeof it?.subtitle === 'string' ? it.subtitle : '',
          tags: Array.isArray(it?.tags) ? it.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
          notes: typeof it?.notes === 'string' ? it.notes : '',
          updated_at: typeof it?.updated_at === 'string' ? it.updated_at : new Date().toISOString(),
          attachments: Array.isArray(it?.attachments)
            ? it.attachments
                .filter((a: any) => a && typeof a.url === 'string' && a.url.trim())
                .map((a: any) => ({
                  id: String(a.id || createInfoVaultId('att')),
                  name: String(a.name || '附件'),
                  url: String(a.url),
                  kind: a.kind === 'file' ? 'file' : 'image',
                }))
            : [],
          fields: Array.isArray(it?.fields)
            ? it.fields.map((f: any) => {
                const rawVals: string[] = Array.isArray(f?.values) && f.values.length > 0
                  ? f.values.map((v: any) => String(v ?? ''))
                  : [String(f?.value ?? '')];
                const primary = rawVals.find((v) => v.trim()) ?? rawVals[0] ?? '';
                return {
                  id: String(f?.id || createInfoVaultId('fld')),
                  label: String(f?.label || ''),
                  value: primary,
                  values: rawVals,
                  field_type: (['text', 'date', 'number', 'currency', 'phone', 'email', 'url', 'multiline', 'live_api'].includes(f?.field_type)
                    ? f.field_type
                    : 'text') as InfoVaultFieldType,
                  sensitive: Boolean(f?.sensitive),
                  live_api: f?.live_api && typeof f.live_api === 'object' ? f.live_api : undefined,
                  resume_key: typeof f?.resume_key === 'string' ? f.resume_key : '',
                };
              })
            : [],
        }))
      : [],
  }));
  const tagSet = new Set<string>(
    Array.isArray(raw.tags_library)
      ? raw.tags_library.map((t: any) => String(t).trim()).filter(Boolean)
      : [],
  );
  sections.forEach((s) => s.items.forEach((it) => it.tags.forEach((t) => tagSet.add(t))));
  const presets: InfoVaultPreset[] = Array.isArray(raw.presets)
    ? raw.presets
        .filter((p: any) => p && typeof p === 'object' && String(p.name || '').trim())
        .map((p: any, idx: number) => ({
          id: String(p.id || createInfoVaultId(`preset${idx}`)),
          name: String(p.name || '未命名预设').trim(),
          subtitle: typeof p.subtitle === 'string' ? p.subtitle : '',
          section_kind:
            p.section_kind === 'personal' || p.section_kind === 'cards' || p.section_kind === 'certs'
              ? p.section_kind
              : 'custom',
          tags: Array.isArray(p.tags) ? p.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
          fields: Array.isArray(p.fields)
            ? p.fields
                .filter((f: any) => f && typeof f === 'object' && String(f.label || '').trim())
                .map((f: any) => ({
                  label: String(f.label).trim(),
                  field_type: (['text', 'date', 'number', 'currency', 'phone', 'email', 'url', 'multiline', 'live_api'].includes(f.field_type)
                    ? f.field_type
                    : 'text') as InfoVaultFieldType,
                  sensitive: Boolean(f.sensitive),
                  resume_key: typeof f.resume_key === 'string' ? f.resume_key : '',
                }))
            : [],
        }))
    : createDefaultInfoVaultPresets();
  return {
    version: 1,
    sections: sections.length > 0 ? sections : createDefaultInfoVaultData().sections,
    tags_library: Array.from(tagSet),
    presets,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString(),
  };
}

export function getInfoVaultLocalKey(ownerKey: string): string {
  return storagePrefix(`logos_infovault_data_v1_${ownerKey || 'guest'}`);
}

export function getInfoVaultLocalLockKey(ownerKey: string): string {
  return storagePrefix(`logos_infovault_lock_v1_${ownerKey || 'guest'}`);
}

export function getInfoVaultCooldownKey(ownerKey: string): string {
  return storagePrefix(`logos_infovault_unlocked_until_${ownerKey || 'guest'}`);
}

export async function sha256Hex(plain: string): Promise<string> {
  const buf = new TextEncoder().encode(`logos-iv-salt:${plain}`);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function loadLocalInfoVault(ownerKey: string): InfoVaultData {
  try {
    const raw = localStorage.getItem(getInfoVaultLocalKey(ownerKey));
    if (raw) return normalizeInfoVaultData(JSON.parse(raw));
  } catch {
    // ignore
  }
  return createDefaultInfoVaultData();
}

export function saveLocalInfoVault(ownerKey: string, data: InfoVaultData): boolean {
  try {
    localStorage.setItem(getInfoVaultLocalKey(ownerKey), JSON.stringify(data));
    return true;
  } catch (err) {
    console.warn('saveLocalInfoVault quota/storage error:', err);
    return false;
  }
}

export interface ResumeFillCandidate {
  name?: string;
  gender?: string;
  birthdate?: string;
  phone?: string;
  email?: string;
  location?: string;
  school?: string;
  degree?: string;
  major?: string;
  title?: string;
  skills?: string;
  summary?: string;
  avatar?: string;
  certs?: string[];
}

export function extractResumeFillFromVault(data: InfoVaultData): ResumeFillCandidate {
  const out: ResumeFillCandidate = { certs: [] };
  const mapByLabel = (label: string, val: string) => {
    const l = label.trim().toLowerCase();
    const v = val.trim();
    if (!v) return;
    if (!out.name && (l === '姓名' || l === 'name' || l.includes('真实姓名'))) out.name = v;
    else if (!out.gender && (l === '性别' || l === 'gender')) out.gender = v;
    else if (!out.birthdate && (l.includes('出生') || l.includes('生日') || l === 'birth')) out.birthdate = v;
    else if (!out.phone && (l.includes('手机') || l.includes('电话') || l === 'phone' || l === 'tel')) out.phone = v;
    else if (!out.email && (l.includes('邮箱') || l.includes('邮件') || l.includes('email'))) out.email = v;
    else if (!out.location && (l.includes('城市') || l.includes('地址') || l.includes('地点') || l === 'location')) out.location = v;
    else if (!out.school && (l.includes('院校') || l.includes('学校') || l === 'school' || l === 'university')) out.school = v;
    else if (!out.degree && (l.includes('学历') || l.includes('学位') || l === 'degree')) out.degree = v;
    else if (!out.major && (l.includes('专业') || l === 'major')) out.major = v;
    else if (!out.title && (l.includes('意向') || l.includes('岗位') || l.includes('职称') || l.includes('头衔'))) out.title = v;
    else if (!out.skills && (l.includes('技能') || l.includes('特长') || l === 'skills')) out.skills = v;
    else if (!out.summary && (l.includes('简介') || l.includes('评价') || l.includes('总结') || l === 'summary')) out.summary = v;
  };

  for (const sec of data.sections) {
    for (const it of sec.items) {
      if (!out.avatar && sec.kind === 'personal') {
        const imgAtt = it.attachments.find((a) => a.kind === 'image' && a.url);
        if (imgAtt) out.avatar = imgAtt.url;
      }
      for (const f of it.fields) {
        const vals = getFieldNonEmptyValues(f);
        const val = vals.join(' / ');
        if (!val) continue;
        if (f.resume_key && f.resume_key !== 'website' && !(out as any)[f.resume_key]) {
          (out as any)[f.resume_key] = val;
        } else {
          mapByLabel(f.label, val);
        }
      }
      if (sec.kind === 'certs' && it.title.trim()) {
        const org = it.fields.find((f) => f.label.includes('机构') || f.label.includes('颁发'))?.value?.trim();
        const date = it.fields.find((f) => f.label.includes('日期') || f.label.includes('时间'))?.value?.trim();
        const parts = [it.title.trim(), org, date].filter(Boolean);
        out.certs?.push(parts.join(' · '));
      }
    }
  }
  return out;
}
