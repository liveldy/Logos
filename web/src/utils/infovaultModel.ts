import { storagePrefix } from '../config/edition';

export interface InfoVaultField {
  id: string;
  label: string;
  value: string;
  sensitive?: boolean;
  /** Optional hint for Resume auto-fill mapping */
  resume_key?: 'name' | 'gender' | 'birthdate' | 'phone' | 'email' | 'location' | 'school' | 'degree' | 'major' | 'title' | 'summary' | 'skills' | 'website' | '';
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

export interface InfoVaultData {
  version: number;
  sections: InfoVaultSection[];
  tags_library: string[];
  updated_at: string;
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
            ? it.fields.map((f: any) => ({
                id: String(f?.id || createInfoVaultId('fld')),
                label: String(f?.label || ''),
                value: String(f?.value ?? ''),
                sensitive: Boolean(f?.sensitive),
                resume_key: typeof f?.resume_key === 'string' ? f.resume_key : '',
              }))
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
  return {
    version: 1,
    sections: sections.length > 0 ? sections : createDefaultInfoVaultData().sections,
    tags_library: Array.from(tagSet),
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

export function saveLocalInfoVault(ownerKey: string, data: InfoVaultData): void {
  try {
    localStorage.setItem(getInfoVaultLocalKey(ownerKey), JSON.stringify(data));
  } catch {
    // ignore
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
        const val = (f.value || '').trim();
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
