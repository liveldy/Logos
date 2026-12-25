import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { api, resolveArtifactUrl } from '../api';
import { VaultLinkInput } from './VaultLinkInput';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';
import { useI18n } from '../i18n';
import { Book, CloudStorageFile, CloudUser, DocSummary, Document } from '../types';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import {
  extractResumeFillFromVault,
  loadLocalInfoVault,
  normalizeInfoVaultData,
} from '../utils/infovaultModel';
import {
  buildPresetResumeDSL,
  extractResumeBlock,
  inlineResumeImagesForDesktopPDF,
  isResumeMarkdownDoc,
  parseResumeDSL,
  renderResumeStandaloneHTML,
  resolveResumeImageUrl,
  RESUME_PRESETS,
  RESUME_THEME_PALETTES,
  ResumeBlock,
  ResumeSpec,
  serializeResumeSpec,
  validateStrictResumeDoc,
  wrapResumeDocument,
} from '../utils/resumeModel';
import { taskStatus } from '../utils/taskStatus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { dispatchOpenFilePreview } from './FilePreviewModal';
import { ResumeRenderer } from './ResumeRenderer';

interface Props {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  docs: DocSummary[];
  books: Book[];
  allowArchivedTools?: boolean;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  onCreateDocFromTool: (title: string, markdown: string) => Promise<boolean | void> | boolean | void;
  onUpdateKBDoc?: (docId: string, title: string, markdown: string) => Promise<void>;
  onOpenKBDoc?: (docId: string) => void;
  onSendToAssistant: (prompt: string) => void;
  aiCommand?: { cmd: Record<string, any>; nonce: number } | null;
}

function getDraftStorageKey(ownerKey: string) {
  return storagePrefix(`logos_resume_draft_v2_${ownerKey || 'guest'}`);
}

const IMAGE_FILE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i;

export const ResumeWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  cloudUser,
  docs,
  books,
  allowArchivedTools = false,
  onLoadDocContent,
  onCreateDocFromTool,
  onUpdateKBDoc,
  onOpenKBDoc,
  onSendToAssistant,
  aiCommand,
}) => {
  const dialog = useDialog();
  const { tx, lang } = useI18n();
  const isEn = lang === 'en';

  const [resumeTitle, setResumeTitle] = useState('个人简历');
  const [dslCode, setDslCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(getDraftStorageKey(ownerKey));
      if (saved) {
        const p = JSON.parse(saved);
        if (typeof p?.dsl === 'string' && p.dsl.trim()) return p.dsl;
      }
    } catch {}
    return buildPresetResumeDSL('classic_grid');
  });
  const [linkedDocId, setLinkedDocId] = useState('');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [showKBPicker, setShowKBPicker] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fillingFromVault, setFillingFromVault] = useState(false);

  // Resource Vault image picker state (target: 'avatar' | 'block:<pathKey>')
  const [vaultPickerTarget, setVaultPickerTarget] = useState<string | null>(null);
  const [vaultImages, setVaultImages] = useState<CloudStorageFile[]>([]);
  const [loadingVault, setLoadingVault] = useState(false);
  const [uploadingVaultImg, setUploadingVaultImg] = useState(false);
  const vaultUploadInputRef = useRef<HTMLInputElement>(null);

  // AI customization / pasted code modal state
  const [showAIModal, setShowAIModal] = useState(false);
  const [aiInputText, setAiInputText] = useState('');

  // Sync persisted draft on owner change
  useEffect(() => {
    try {
      const raw = localStorage.getItem(getDraftStorageKey(ownerKey));
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p?.title === 'string' && p.title.trim()) setResumeTitle(p.title);
        if (typeof p?.dsl === 'string' && p.dsl.trim()) setDslCode(p.dsl);
        if (typeof p?.linkedDocId === 'string') setLinkedDocId(p.linkedDocId);
        return;
      }
    } catch {}
    setResumeTitle(tx('个人简历', 'Curriculum Vitae'));
    setDslCode(buildPresetResumeDSL('classic_grid'));
    setLinkedDocId('');
  }, [ownerKey]);

  useEffect(() => {
    try {
      localStorage.setItem(
        getDraftStorageKey(ownerKey),
        JSON.stringify({ title: resumeTitle, dsl: dslCode, linkedDocId }),
      );
    } catch {}
  }, [ownerKey, resumeTitle, dslCode, linkedDocId]);

  // Apply AI tool updates from Assistant stream
  useEffect(() => {
    if (!aiCommand?.cmd) return;
    const cmd = aiCommand.cmd;
    if (cmd.action === 'load' && typeof cmd.dsl === 'string' && cmd.dsl.trim()) {
      setDslCode(cmd.dsl);
      if (typeof cmd.title === 'string' && cmd.title.trim()) {
        setResumeTitle(cmd.title.trim());
      }
      if (typeof cmd.doc_id === 'string') {
        setLinkedDocId(cmd.doc_id);
      }
      setMobilePane('preview');
    } else if (cmd.action === 'saved' && typeof cmd.doc_id === 'string') {
      setLinkedDocId(cmd.doc_id);
      if (typeof cmd.title === 'string' && cmd.title.trim()) {
        setResumeTitle(cmd.title.trim());
      }
    }
  }, [aiCommand?.nonce]);

  const parsedForm = useMemo(() => parseResumeDSL(dslCode, false), [dslCode]);
  const parsedPreview = useMemo(() => parseResumeDSL(dslCode, true), [dslCode]);

  const applySpecUpdate = (mutator: (prev: ResumeSpec) => ResumeSpec) => {
    if (!parsedForm.spec) return;
    const clone: ResumeSpec = JSON.parse(JSON.stringify(parsedForm.spec));
    const next = mutator(clone);
    setDslCode(serializeResumeSpec(next));
  };

  const handleFillFromInfoVault = async () => {
    setFillingFromVault(true);
    try {
      let vaultData = loadLocalInfoVault(ownerKey);
      if (!IS_PORTABLE_EDITION && cloudUser) {
        const view = await api.getInfoVault();
        if (view.locked) {
          dialog.toast(tx('信息匣已设置密码锁定，请先前往「工作台 → 信息匣」输入密码解锁', 'InfoVault is locked. Please unlock it in Toolbox → InfoVault first.'), 'warn');
          return;
        }
        if (view.data) {
          vaultData = normalizeInfoVaultData(view.data);
        }
      }
      const cand = extractResumeFillFromVault(vaultData);
      const filledKeys: string[] = [];
      if (!parsedForm.spec) {
        dialog.toast(tx('当前简历结构异常，无法自动填充', 'Resume structure cannot be filled automatically'), 'warn');
        return;
      }
      applySpecUpdate((spec) => {
        if (cand.name) { spec.profile.name = cand.name; filledKeys.push(tx('姓名', 'Name')); }
        if (cand.title) { spec.profile.role = cand.title; filledKeys.push(tx('意向/职称', 'Role')); }
        if (cand.phone) { spec.profile.phone = cand.phone; filledKeys.push(tx('电话', 'Phone')); }
        if (cand.email) { spec.profile.email = cand.email; filledKeys.push(tx('邮箱', 'Email')); }
        if (cand.location) { spec.profile.location = cand.location; filledKeys.push(tx('地点', 'Location')); }
        if (cand.summary) { spec.profile.summary = cand.summary; filledKeys.push(tx('简介', 'Summary')); }
        if (cand.avatar && !spec.profile.avatar) { spec.profile.avatar = cand.avatar; filledKeys.push(tx('头像', 'Avatar')); }
        const extraMap: Record<string, string | undefined> = {
          '姓名': cand.name,
          '性别': cand.gender,
          '出生日期': cand.birthdate,
          '电话': cand.phone,
          '手机': cand.phone,
          '电子邮箱': cand.email,
          '邮箱': cand.email,
          '毕业院校': cand.school,
          '学校': cand.school,
          '学历': cand.degree,
          '专业': cand.major,
          '求职意向': cand.title,
        };
        const fillRows = (blk: ResumeBlock) => {
          if (blk.rows && Array.isArray(blk.rows)) {
            for (const row of blk.rows) {
              for (let i = 0; i + 1 < row.cells.length; i++) {
                const lbl = (row.cells[i]?.text || '').trim();
                const hit = extraMap[lbl];
                if (hit && row.cells[i + 1]) {
                  row.cells[i + 1].text = hit;
                }
              }
            }
          }
          if (blk.left_blocks) blk.left_blocks.forEach(fillRows);
          if (blk.right_blocks) blk.right_blocks.forEach(fillRows);
          if (blk.kind === 'section' && (blk.title || '').includes('技能') && cand.skills && blk.lines !== undefined && blk.lines.length === 0) {
            blk.lines.push(cand.skills);
          }
        };
        spec.blocks.forEach(fillRows);
        if (cand.skills) filledKeys.push(tx('技能特长', 'Skills'));
        return spec;
      });
      if (filledKeys.length === 0) {
        dialog.toast(tx('信息匣中暂未检测到可填充的非空资料，请先在「信息匣」填写个人信息', 'No non-empty personal fields found in InfoVault'), 'warn');
      } else {
        dialog.toast(tx(`已从信息匣填充：${Array.from(new Set(filledKeys)).join('、')}`, `Filled from InfoVault: ${Array.from(new Set(filledKeys)).join(', ')}`), 'info');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('读取信息匣失败', 'Failed to read InfoVault'), 'error');
    } finally {
      setFillingFromVault(false);
    }
  };

  const applyPreset = async (tplId: string) => {
    const presetInfo = RESUME_PRESETS.find((x) => x.id === tplId);
    const curType = parsedForm.spec?.meta.doc_type || 'resume';
    const nextType = presetInfo?.doc_type || 'resume';
    const keepProfile = curType === nextType;
    const ok = await dialog.confirm({
      title: tx('切换文档模板', 'Switch Document Template'),
      message: keepProfile
        ? tx(
            `切换为「${presetInfo?.name || tplId}」预设并保留当前基础信息？`,
            `Switch to "${presetInfo?.name_en || tplId}" while preserving profile details?`,
          )
        : tx(
            `切换为「${presetInfo?.name || tplId}」预设并使用该文档类型的示例内容？`,
            `Switch to "${presetInfo?.name_en || tplId}" with sample content for this document type?`,
          ),
    });
    if (!ok) return;
    const curProf = keepProfile ? parsedForm.spec?.profile : undefined;
    setDslCode(buildPresetResumeDSL(tplId, curProf, presetInfo?.theme));
    if (nextType === 'invoice') setResumeTitle(tx('商业结算发票', 'Commercial Invoice'));
    else if (nextType === 'certificate') setResumeTitle(tx('荣誉证书', 'Honor Certificate'));
    else if (nextType === 'id_card') setResumeTitle(tx('身份凭证卡', 'ID Credential Card'));
    else if (nextType === 'letter') setResumeTitle(tx('正式通知函', 'Formal Notice'));
  };

  const loadVaultImages = async () => {
    if (IS_PORTABLE_EDITION) return;
    setLoadingVault(true);
    try {
      const ov = await api.getCloudStorage();
      const imgs = (ov?.files || []).filter((f) => !f.is_dir && IMAGE_FILE_EXT_RE.test(f.name || f.rel_path));
      setVaultImages(imgs);
    } catch (e: any) {
      dialog.toast(e?.message || tx('读取资源仓图像失败', 'Failed to load Resource Vault images'), 'warn');
    } finally {
      setLoadingVault(false);
    }
  };

  const openOrToggleVaultPicker = (target: string) => {
    if (IS_PORTABLE_EDITION) return;
    if (vaultPickerTarget === target) {
      setVaultPickerTarget(null);
      return;
    }
    setVaultPickerTarget(target);
    void loadVaultImages();
  };

  const applySelectedVaultImage = (target: string, f: CloudStorageFile) => {
    const internalUrl = `vault://${f.scope}/${f.rel_path}`;
    if (target === 'avatar') {
      applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, avatar: internalUrl } }));
    } else if (target.startsWith('block:')) {
      const parts = target
        .slice(6)
        .split('|')
        .map((x) => x.trim());
      const pathParts = parts[0].split('-').map((n) => Number(n));
      const side = parts[1] === 'left' || parts[1] === 'right' ? parts[1] : undefined;
      applySpecUpdate((sp) => {
        if (side && pathParts.length === 2) {
          const splitBlk = sp.blocks[pathParts[0]];
          const arr = side === 'left' ? splitBlk.left_blocks || [] : splitBlk.right_blocks || [];
          if (arr[pathParts[1]]) arr[pathParts[1]] = { ...arr[pathParts[1]], src: internalUrl };
        } else if (sp.blocks[pathParts[0]]) {
          sp.blocks[pathParts[0]] = { ...sp.blocks[pathParts[0]], src: internalUrl };
        }
        return sp;
      });
    }
    setVaultPickerTarget(null);
  };

  const handleUploadVaultImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || IS_PORTABLE_EDITION) return;
    setUploadingVaultImg(true);
    try {
      const ov = await api.uploadCloudStorageFile(file, 'uploads');
      const imgs = (ov?.files || []).filter((f) => !f.is_dir && IMAGE_FILE_EXT_RE.test(f.name || f.rel_path));
      setVaultImages(imgs);
      const uploaded = imgs.find((f) => f.name === file.name || f.rel_path.endsWith(file.name));
      if (uploaded && vaultPickerTarget) {
        applySelectedVaultImage(vaultPickerTarget, uploaded);
      }
      dialog.toast(tx('图像已上传至资源仓', 'Image uploaded to Resource Vault'), 'success');
    } catch (err: any) {
      dialog.toast(err?.message || tx('上传至资源仓失败', 'Failed to upload image'), 'error');
    } finally {
      setUploadingVaultImg(false);
    }
  };

  const handleExportPDF = async () => {
    if (!parsedPreview.spec) {
      dialog.toast(parsedPreview.error || tx('当前简历内容存在解析问题，无法导出 PDF', 'Resume parsing failed before exporting PDF'), 'warn');
      return;
    }
    const check = validateStrictResumeDoc(wrapResumeDocument(dslCode));
    if (!check.valid) {
      dialog.toast(check.error || tx('简历格式检验未通过', 'Invalid resume format'), 'error');
      return;
    }
    setExporting(true);
    const titleSafe = resumeTitle.trim() || parsedPreview.spec.profile.name || tx('个人简历', 'Resume');
    const taskId = taskStatus.start({
      title: tx(`生成简历 PDF《${titleSafe}》`, `Exporting Resume PDF "${titleSafe}"`),
      detail: tx('正在排版 A4 简历…', 'Typesetting A4 Resume…'),
    });
    try {
      const htmlDoc = renderResumeStandaloneHTML(titleSafe, parsedPreview.spec);
      const canUseServer = !!cloudUser || (!window.go?.main?.App?.DesktopExportHTMLToPDF && !window.LogosAndroidBridge);
      if (cloudUser || (canUseServer && typeof window.go?.main?.App?.DesktopExportHTMLToPDF !== 'function')) {
        try {
          const res = await api.exportPDF({
            title: titleSafe,
            author: parsedPreview.spec.profile.name || 'Logos Resume',
            markdown: wrapResumeDocument(dslCode),
          });
          if (res?.pdf_url) {
            dispatchOpenFilePreview({
              filename: res.filename || `${titleSafe}.pdf`,
              url: resolveArtifactUrl(res.pdf_url),
              mimeType: 'application/pdf',
              exportPdfMeta: {
                pdf_url: res.pdf_url,
                pdf_path: res.pdf_path,
                filename: res.filename || `${titleSafe}.pdf`,
              },
            });
            taskStatus.finish(taskId, tx('简历 PDF 导出成功', 'Resume PDF exported'));
            dialog.toast(tx('A4 简历 PDF 已生成并在预览窗打开', 'A4 Resume PDF ready'), 'success');
            return;
          }
        } catch (srvErr: any) {
          if (!window.go?.main?.App?.DesktopExportHTMLToPDF) {
            throw srvErr;
          }
        }
      }

      const resolvedHtml = await inlineResumeImagesForDesktopPDF(htmlDoc);
      if (window.go?.main?.App?.DesktopExportHTMLToPDF) {
        const outPath = await window.go.main.App.DesktopExportHTMLToPDF(`${titleSafe}.pdf`, resolvedHtml);
        taskStatus.finish(taskId, tx('本地简历 PDF 导出完成', 'Local Resume PDF exported'));
        dialog.toast(tx(`已导出至本地：${outPath}`, `Saved locally: ${outPath}`), 'success');
        return;
      }

      // Offline browser print fallback
      const printIframe = document.createElement('iframe');
      const pg = parsedPreview.spec.meta.page;
      printIframe.style.position = 'fixed';
      printIframe.style.right = '-9999px';
      printIframe.style.width = pg === 'A4-landscape' ? '1123px' : pg === 'card' ? '640px' : '794px';
      printIframe.style.height = pg === 'A4-landscape' ? '794px' : pg === 'card' ? '400px' : '1123px';
      document.body.appendChild(printIframe);
      const docRef = printIframe.contentDocument;
      if (docRef) {
        docRef.open();
        docRef.write(resolvedHtml);
        docRef.close();
        setTimeout(() => {
          try {
            printIframe.contentWindow?.focus();
            printIframe.contentWindow?.print();
          } finally {
            setTimeout(() => printIframe.remove(), 1200);
          }
        }, 300);
      }
      taskStatus.finish(taskId, tx('已呼出系统打印导出', 'Opened print dialog'));
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('导出简历 PDF 失败', 'Resume PDF export failed'));
      dialog.toast(e?.message || tx('导出简历 PDF 失败', 'Resume PDF export failed'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleSaveToKB = async (asNew = false) => {
    const wrapped = wrapResumeDocument(dslCode);
    const check = validateStrictResumeDoc(wrapped);
    if (!check.valid) {
      dialog.toast(check.error || tx('简历格式不符合知识库保存规范', 'Invalid resume document format'), 'error');
      return;
    }
    const ttl = resumeTitle.trim() || parsedPreview.spec?.profile.name || tx('个人简历', 'Curriculum Vitae');
    setSaving(true);
    try {
      if (!asNew && linkedDocId && onUpdateKBDoc) {
        await onUpdateKBDoc(linkedDocId, ttl, wrapped);
        dialog.toast(tx(`已同步更新知识库简历《${ttl}》`, `Updated KB resume "${ttl}"`), 'success');
      } else {
        const docName = ttl.toLowerCase().endsWith('.fdoc.md') ? ttl : `${ttl}.fdoc.md`;
        const res = await onCreateDocFromTool(docName, wrapped);
        if (res === false) return;
        dialog.toast(tx(`已保存格式化文档《${ttl}》至知识库`, `Saved formatted doc "${ttl}" to Knowledge Base`), 'success');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('保存简历至知识库失败', 'Failed to save resume to KB'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadKBDoc = async (d: DocSummary) => {
    const loaded = await onLoadDocContent(d);
    if (!loaded) return;
    if (!isResumeMarkdownDoc(loaded.content || '', loaded.path || d.path)) {
      dialog.toast(
        tx('该文档不是专用格式化文档（.fdoc.md）', 'Selected doc is not a .fdoc.md formatted document'),
        'warn',
      );
      return;
    }
    const ex = extractResumeBlock(loaded.content || '', loaded.path || d.path);
    if (ex.error || !ex.body) {
      dialog.toast(ex.error || tx('简历内容解析失败', 'Failed to parse resume content'), 'error');
      return;
    }
    setResumeTitle(loaded.title || d.title || '个人简历');
    setDslCode(ex.body);
    setLinkedDocId(loaded.id);
    setShowKBPicker(false);
    dialog.toast(tx(`已载入简历《${loaded.title}》`, `Loaded resume "${loaded.title}"`), 'success');
  };

  const handleOpenAIModal = () => {
    setAiInputText('');
    setShowAIModal(true);
  };

  const handleSubmitToAssistant = () => {
    const raw = aiInputText.trim();
    const looksLikeResumeCode =
      raw.includes('```resume') ||
      raw.includes('```fdoc') ||
      /(?:^|\n)@(?:doc|resume|profile|table|split|section|image|stamp)\b/.test(raw);

    let promptText = '';
    if (looksLikeResumeCode) {
      const ex = extractResumeBlock(raw);
      const cleanBody = ex.isResume && !ex.error && ex.body ? ex.body : raw;
      promptText = `请直接解析我提供的格式化文档代码（@doc 协议），调用 \`resume_build_and_preview(custom_dsl=..., title="${resumeTitle}")\` 将其渲染并加载到「格式化文档」工作台；若无语法错误，请保持原有表格与版式结构不变：\n\n${cleanBody}`;
    } else {
      const req = raw || '请帮我设计/优化文档版式结构并润色内容';
      promptText = `请调用 \`resume_list_presets\` 与 \`resume_build_and_preview\` 工具，全权为我编写或定制格式化文档（支持简历、商业发票、荣誉证书、身份卡片、正式通知函等 @doc 协议）并加载到工作台。当前文档名称「${resumeTitle}」，需求：${req}。\n（如涉及人像、印章或附图，支持外链 URL 或先调用 \`workspace_list_files\` 获取 Logos 资源仓图像路径并写入 \`@profile avatar:\` / \`@image\` / \`@stamp\`）\n\n当前工作台草稿参考：\n${dslCode}`;
    }
    setShowAIModal(false);
    setAiInputText('');
    onSendToAssistant(promptText);
  };

  const eligibleKBDocs = useMemo(
    () => (allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books))),
    [docs, books, allowArchivedTools],
  );

  const renderVaultPickerBox = (targetKey: string) => {
    if (vaultPickerTarget !== targetKey || IS_PORTABLE_EDITION) return null;
    return (
      <div className="resume-vault-picker">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 12.5 }}>{tx('从 Logos 资源仓选择图像', 'Select Image from Resource Vault')}</strong>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              ref={vaultUploadInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => void handleUploadVaultImage(e)}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={uploadingVaultImg}
              onClick={() => vaultUploadInputRef.current?.click()}
            >
              {uploadingVaultImg ? <Loader2 size={12} className="spin" /> : <Upload size={12} />}
              <span>{tx('上传图像', 'Upload')}</span>
            </button>
            <button type="button" className="btn btn-sm" disabled={loadingVault} onClick={() => void loadVaultImages()}>
              <RefreshCw size={12} className={loadingVault ? 'spin' : ''} />
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setVaultPickerTarget(null)}>
              <X size={12} />
            </button>
          </div>
        </div>
        {loadingVault ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
            {tx('正在读取资源仓文件…', 'Loading Resource Vault files…')}
          </div>
        ) : vaultImages.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
            {tx('资源仓暂无图像，点击上方「上传图像」或直接填入外链即可', 'No images in Vault yet. Upload one above or enter an external URL.')}
          </div>
        ) : (
          <div className="resume-vault-grid">
            {vaultImages.map((f) => {
              const previewUrl = api.getCloudStorageDownloadUrl(f.scope, f.rel_path);
              return (
                <button
                  key={`${f.scope}:${f.rel_path}`}
                  type="button"
                  className="resume-vault-item"
                  onClick={() => applySelectedVaultImage(targetKey, f)}
                  title={`vault://${f.scope}/${f.rel_path}`}
                >
                  <img src={previewUrl} alt={f.name} />
                  <span className="resume-vault-name">{f.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderBlockEditor = (blk: ResumeBlock, path: number[], splitSide?: 'left' | 'right') => {
    const mutateTargetBlock = (fn: (b: ResumeBlock) => ResumeBlock) => {
      applySpecUpdate((sp) => {
        if (splitSide && path.length === 2) {
          const splitBlk = sp.blocks[path[0]];
          const arr = splitSide === 'left' ? splitBlk.left_blocks || [] : splitBlk.right_blocks || [];
          arr[path[1]] = fn(arr[path[1]]);
          if (splitSide === 'left') splitBlk.left_blocks = arr;
          else splitBlk.right_blocks = arr;
        } else {
          sp.blocks[path[0]] = fn(sp.blocks[path[0]]);
        }
        return sp;
      });
    };

    const removeTargetBlock = () => {
      applySpecUpdate((sp) => {
        if (splitSide && path.length === 2) {
          const splitBlk = sp.blocks[path[0]];
          if (splitSide === 'left') {
            splitBlk.left_blocks = (splitBlk.left_blocks || []).filter((_, idx) => idx !== path[1]);
          } else {
            splitBlk.right_blocks = (splitBlk.right_blocks || []).filter((_, idx) => idx !== path[1]);
          }
        } else {
          sp.blocks = sp.blocks.filter((_, idx) => idx !== path[0]);
        }
        return sp;
      });
    };

    if (blk.kind === 'split') {
      return (
        <div key={path.join('-')} className="resume-form-card">
          <div className="resume-form-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Columns size={14} color="var(--accent)" />
              <strong>{tx('双栏分栏排版', 'Two-Column Layout')}</strong>
            </div>
            <button type="button" className="icon-btn" onClick={removeTargetBlock} title={tx('移除分栏', 'Remove split')}>
              <Trash2 size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>{tx('左侧内容栏', 'Left Column')}</div>
            {(blk.left_blocks || []).map((lb, li) => renderBlockEditor(lb, [path[0], li], 'left'))}
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>{tx('右侧内容栏', 'Right Column')}</div>
            {(blk.right_blocks || []).map((rb, ri) => renderBlockEditor(rb, [path[0], ri], 'right'))}
          </div>
        </div>
      );
    }

    if (blk.kind === 'image') {
      const targetKey = `block:${path.join('-')}|${splitSide || ''}`;
      const previewSrc = resolveResumeImageUrl(blk.src);
      return (
        <div key={path.join('-')} className="resume-form-card">
          <div className="resume-form-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ImageIcon size={14} color="var(--accent)" />
              <strong>{blk.caption || blk.alt || tx('简历图像', 'Resume Image')}</strong>
            </div>
            <button type="button" className="icon-btn" onClick={removeTargetBlock} title={tx('删除图像', 'Remove image')}>
              <Trash2 size={13} />
            </button>
          </div>
          <div className="resume-avatar-row">
            {previewSrc ? (
              <img className="resume-avatar-thumb" src={previewSrc} alt={blk.alt || 'image'} />
            ) : (
              <div className="resume-avatar-thumb" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ImageIcon size={18} color="var(--text-muted)" />
              </div>
            )}
            <VaultLinkInput
              className="input"
              acceptKind="image"
              wrapperStyle={{ flex: 1, minWidth: 160 }}
              value={blk.src || ''}
              placeholder={tx('外链 https://... 或资源仓链接 vault://uploads/...', 'External URL or vault://uploads/...')}
              onValueChange={(nextVal) => mutateTargetBlock((b) => ({ ...b, src: nextVal }))}
            />
            {!IS_PORTABLE_EDITION && (
              <button type="button" className="btn btn-sm" onClick={() => openOrToggleVaultPicker(targetKey)}>
                <ImageIcon size={13} /> {tx('资源仓选图', 'Vault')}
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px', gap: 8 }}>
            <input
              className="input"
              value={blk.caption || ''}
              placeholder={tx('图片说明（可选）', 'Caption (optional)')}
              onChange={(e) => mutateTargetBlock((b) => ({ ...b, caption: e.target.value }))}
            />
            <CustomSelect
              value={blk.align || 'center'}
              onChange={(e) =>
                mutateTargetBlock((b) => ({
                  ...b,
                  align: (e.target.value as 'left' | 'center' | 'right') || 'center',
                }))
              }
              options={[
                { value: 'left', label: tx('左对齐', 'Left') },
                { value: 'center', label: tx('居中', 'Center') },
                { value: 'right', label: tx('右对齐', 'Right') },
              ]}
            />
          </div>
          {renderVaultPickerBox(targetKey)}
        </div>
      );
    }

    const isTableBlock = blk.kind === 'table' || blk.layout === 'table' || blk.layout === 'kv_table';

    return (
      <div key={path.join('-')} className="resume-form-card">
        <div className="resume-form-card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
            <Table2 size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
            <input
              className="input"
              style={{ flex: 1, minWidth: 90, padding: '4px 8px', fontSize: 12.5, fontWeight: 600 }}
              value={blk.title || ''}
              placeholder={tx('模块标题', 'Section title')}
              onChange={(e) => mutateTargetBlock((b) => ({ ...b, title: e.target.value }))}
            />
          </div>
          <button type="button" className="icon-btn" onClick={removeTargetBlock} title={tx('移除模块', 'Remove section')}>
            <Trash2 size={13} />
          </button>
        </div>

        {isTableBlock ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ overflowX: 'auto' }}>
              <table className="resume-edit-grid-table">
                <tbody>
                  {(blk.rows || []).map((row, rIdx) => (
                    <tr key={rIdx} className={row.is_header ? 'is-hdr-row' : ''}>
                      {row.cells.map((cell, cIdx) => {
                        const isRich = cell.text.includes('\n') || (cell.colspan || 1) >= 2 || cell.text.length > 36;
                        return (
                          <td
                            key={cIdx}
                            colSpan={cell.colspan && cell.colspan > 1 ? Math.min(cell.colspan, 4) : undefined}
                          >
                            {isRich ? (
                              <textarea
                                className="input"
                                rows={Math.min(7, Math.max(2, cell.text.split('\n').length))}
                                style={{
                                  width: '100%',
                                  padding: '4px 6px',
                                  fontSize: 12,
                                  lineHeight: 1.4,
                                  resize: 'vertical',
                                  fontWeight: cell.bold || row.is_header ? 700 : 400,
                                }}
                                value={cell.text}
                                placeholder={row.is_header ? tx('表头', 'Header') : tx('填写内容', 'Content')}
                                onChange={(e) =>
                                  mutateTargetBlock((b) => {
                                    const rows = [...(b.rows || [])];
                                    const cells = [...rows[rIdx].cells];
                                    cells[cIdx] = { ...cells[cIdx], text: e.target.value };
                                    rows[rIdx] = { ...rows[rIdx], cells };
                                    return { ...b, rows };
                                  })
                                }
                              />
                            ) : (
                              <input
                                className="input"
                                style={{ padding: '4px 6px', fontSize: 12, fontWeight: cell.bold || row.is_header ? 700 : 400 }}
                                value={cell.text}
                                placeholder={row.is_header ? tx('表头', 'Header') : tx('填写内容', 'Content')}
                                onChange={(e) =>
                                  mutateTargetBlock((b) => {
                                    const rows = [...(b.rows || [])];
                                    const cells = [...rows[rIdx].cells];
                                    cells[cIdx] = { ...cells[cIdx], text: e.target.value };
                                    rows[rIdx] = { ...rows[rIdx], cells };
                                    return { ...b, rows };
                                  })
                                }
                              />
                            )}
                          </td>
                        );
                      })}
                      <td style={{ width: 32, textAlign: 'center' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() =>
                            mutateTargetBlock((b) => ({
                              ...b,
                              rows: (b.rows || []).filter((_, i) => i !== rIdx),
                            }))
                          }
                          title={tx('删除该行', 'Remove row')}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                mutateTargetBlock((b) => {
                  const colCount = Math.max(2, b.rows?.[0]?.cells.length || 2);
                  const nextRows = [...(b.rows || [])];
                  nextRows.push({
                    cells: Array.from({ length: colCount }, () => ({ text: '' })),
                  });
                  return { ...b, rows: nextRows };
                })
              }
            >
              <Plus size={12} /> {tx('添加行', 'Add Row')}
            </button>
          </div>
        ) : blk.layout === 'grid' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(blk.cards || []).map((cd, cIdx) => (
              <div key={cIdx} className="resume-subentry-box">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: 2, minWidth: 120, padding: '4px 8px', fontSize: 12.5 }}
                    value={cd.title}
                    placeholder={tx('卡片标题', 'Card title')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const cards = [...(b.cards || [])];
                        cards[cIdx] = { ...cards[cIdx], title: e.target.value };
                        return { ...b, cards };
                      })
                    }
                  />
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 90, padding: '4px 8px', fontSize: 12.5 }}
                    value={cd.tag || ''}
                    placeholder={tx('指标标签', 'Metric tag')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const cards = [...(b.cards || [])];
                        cards[cIdx] = { ...cards[cIdx], tag: e.target.value };
                        return { ...b, cards };
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() =>
                      mutateTargetBlock((b) => ({
                        ...b,
                        cards: (b.cards || []).filter((_, i) => i !== cIdx),
                      }))
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <textarea
                  className="input"
                  rows={2}
                  style={{ fontSize: 12, padding: '5px 8px' }}
                  value={cd.body || ''}
                  placeholder={tx('卡片正文', 'Card description')}
                  onChange={(e) =>
                    mutateTargetBlock((b) => {
                      const cards = [...(b.cards || [])];
                      cards[cIdx] = { ...cards[cIdx], body: e.target.value };
                      return { ...b, cards };
                    })
                  }
                />
              </div>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                mutateTargetBlock((b) => ({
                  ...b,
                  cards: [...(b.cards || []), { title: tx('新增亮点', 'Highlight'), tag: '', body: '' }],
                }))
              }
            >
              <Plus size={12} /> {tx('添加卡片', 'Add Card')}
            </button>
          </div>
        ) : blk.items && (blk.items.length > 0 || blk.layout === 'cards' || blk.layout === 'timeline') ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(blk.items || []).map((it, iIdx) => (
              <div key={iIdx} className="resume-subentry-box">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 6 }}>
                  <input
                    className="input"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    value={it.title}
                    placeholder={tx('公司 / 院校 / 项目名称', 'Organization / Project')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], title: e.target.value };
                        return { ...b, items };
                      })
                    }
                  />
                  <input
                    className="input"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    value={it.subtitle || ''}
                    placeholder={tx('岗位 / 专业 / 角色', 'Role / Major')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], subtitle: e.target.value };
                        return { ...b, items };
                      })
                    }
                  />
                  <input
                    className="input"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    value={it.period || ''}
                    placeholder={tx('起止时间', 'Period')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], period: e.target.value };
                        return { ...b, items };
                      })
                    }
                  />
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                  <textarea
                    className="input"
                    rows={2}
                    style={{ flex: 1, fontSize: 12, padding: '5px 8px' }}
                    value={(it.lines || []).join('\n')}
                    placeholder={tx('- 职责与成果要点（每行一条）', '- Key responsibilities & results (one per line)')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], lines: e.target.value.split('\n') };
                        return { ...b, items };
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() =>
                      mutateTargetBlock((b) => ({
                        ...b,
                        items: (b.items || []).filter((_, i) => i !== iIdx),
                      }))
                    }
                    title={tx('删除此条目', 'Delete entry')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                mutateTargetBlock((b) => ({
                  ...b,
                  items: [
                    ...(b.items || []),
                    {
                      title: tx('新条目', 'New Entry'),
                      subtitle: '',
                      period: '2025 - 至今',
                      lines: ['- ' + tx('核心工作内容与量化成果', 'Core deliverables and impact')],
                    },
                  ],
                }))
              }
            >
              <Plus size={12} /> {tx('新增经历条目', 'Add Entry')}
            </button>
          </div>
        ) : (
          <textarea
            className="input"
            rows={3}
            style={{ fontSize: 12.5 }}
            value={(blk.lines || []).join('\n')}
            onChange={(e) => mutateTargetBlock((b) => ({ ...b, lines: e.target.value.split('\n') }))}
          />
        )}
      </div>
    );
  };

  const avatarResolvedPreview = resolveResumeImageUrl(parsedForm.spec?.profile.avatar);

  return (
    <div className="resume-workbench">
      {/* Top Action Toolbar */}
      <div className="resume-wb-toolbar">
        <div className="resume-wb-toolbar-group">
          <input
            className="input"
            style={{ width: 165, fontWeight: 600, fontSize: 13, padding: '5px 9px' }}
            value={resumeTitle}
            onChange={(e) => setResumeTitle(e.target.value)}
            placeholder={tx('文档名称', 'Document Title')}
          />
          <CustomSelect
            value={parsedForm.spec?.meta.template || 'classic_grid'}
            onChange={(e) => void applyPreset(e.target.value)}
            options={[
              ...RESUME_PRESETS.map((p) => ({
                value: p.id,
                label: isEn ? p.name_en : p.name,
              })),
              ...(parsedForm.spec?.meta.template === 'custom'
                ? [{ value: 'custom', label: tx('助手定制版式', 'AI Custom Layout') }]
                : []),
            ]}
            style={{ minWidth: 165 }}
          />
          <CustomSelect
            value={parsedForm.spec?.meta.theme || 'charcoal'}
            onChange={(e) =>
              applySpecUpdate((sp) => ({
                ...sp,
                meta: { ...sp.meta, theme: e.target.value },
              }))
            }
            options={Object.entries(RESUME_THEME_PALETTES).map(([k, v]) => ({
              value: k,
              label: isEn ? v.labelEn : v.label,
            }))}
            style={{ minWidth: 118 }}
          />
        </div>

        <div className="resume-wb-toolbar-group">
          <button
            type="button"
            className="btn btn-sm resume-mobile-toggle-btn"
            onClick={() => setMobilePane((m) => (m === 'edit' ? 'preview' : 'edit'))}
          >
            <Eye size={13} /> {mobilePane === 'edit' ? tx('预览', 'Preview') : tx('返回填写', 'Back to Fill')}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setShowKBPicker((v) => !v)}>
            <FolderOpen size={13} /> {tx('从知识库载入', 'Load KB')}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={fillingFromVault}
            onClick={() => void handleFillFromInfoVault()}
            title={tx('读取「信息匣」中已保存的个人资料与证书一键填充', 'Auto-fill fields from InfoVault')}
          >
            <User size={13} /> {fillingFromVault ? tx('填充中…', 'Filling…') : tx('从信息匣填充', 'Fill from InfoVault')}
          </button>
          <button type="button" className="btn btn-sm" onClick={handleOpenAIModal}>
            <Sparkles size={13} /> {tx('助手定制 / 发代码', 'AI Layout / Code')}
          </button>
          <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void handleSaveToKB(false)}>
            <Save size={13} /> {linkedDocId ? tx('更新知识库文档', 'Update KB Doc') : tx('存至知识库', 'Save to KB')}
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={exporting} onClick={() => void handleExportPDF()}>
            {exporting ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
            <span>{tx('导出 PDF', 'Export PDF')}</span>
          </button>
        </div>
      </div>

      {linkedDocId && (
        <div className="resume-linked-bar">
          <span>
            {tx('已关联知识库格式化文档（.fdoc.md 专用协议）', 'Linked KB Formatted Document (.fdoc.md DSL)')}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {onOpenKBDoc && (
              <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(linkedDocId)}>
                {tx('在知识库打开', 'Open in KB')}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => void handleSaveToKB(true)}>
              <FilePlus2 size={12} /> {tx('另存新文档', 'Save as New')}
            </button>
          </div>
        </div>
      )}

      {showKBPicker && (
        <div className="resume-kb-picker-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ fontSize: 13 }}>{tx('选择知识库中的简历文档', 'Select a Resume Document from Knowledge Base')}</strong>
            <button type="button" className="btn btn-sm" onClick={() => setShowKBPicker(false)}>
              {tx('关闭', 'Close')}
            </button>
          </div>
          {eligibleKBDocs.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx('知识库暂无可用文档', 'No eligible documents found')}</div>
          ) : (
            <div className="ref-picker-list">
              {eligibleKBDocs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`ref-picker-chip ${linkedDocId === d.id ? 'is-selected' : ''}`}
                  onClick={() => void handleLoadKBDoc(d)}
                >
                  {d.title || d.path}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split Area (Form Fill + Fixed A4 Preview) */}
      <div className={`resume-wb-split ${mobilePane === 'preview' ? 'is-mobile-preview' : 'is-mobile-edit'}`}>
        <div className="resume-wb-left">
          {parsedForm.spec ? (() => {
            const docType = parsedForm.spec.meta.doc_type || 'resume';
            const panelCfg =
              docType === 'invoice'
                ? {
                    heading: tx('发票基本信息', 'Invoice Details'),
                    name: tx('开票方名称', 'Seller Name'),
                    role: tx('发票号码', 'Invoice No.'),
                    phone: tx('开票日期', 'Issue Date'),
                    email: tx('开票人', 'Issuer'),
                    location: tx('购买方名称 | 税号', 'Buyer Name | Tax ID'),
                    website: tx('销售方名称 | 税号', 'Seller Name | Tax ID'),
                    summary: tx('价税合计（大写 | 小写 | 金额合计 | 税额合计）', 'Totals (Words | Numeric | Subtotal | Tax)'),
                    showAvatar: false,
                    showWebsite: true,
                    showSummary: true,
                  }
                : docType === 'certificate'
                  ? {
                      heading: tx('证书与颁发信息', 'Certificate Details'),
                      name: tx('获奖者 / 对象', 'Recipient'),
                      role: tx('活动 / 赛事名称', 'Event / Program'),
                      phone: tx('颁发机构（一）', 'Issuing Org 1'),
                      email: tx('颁发日期', 'Issue Date'),
                      location: tx('颁发机构（二）', 'Issuing Org 2'),
                      website: tx('称谓（如：同学 / 团队）', 'Salutation'),
                      summary: tx('颁奖正文', 'Citation Body'),
                      showAvatar: true,
                      avatarLabel: tx('顶部徽标 / 图标（留空使用 Logos 图标）', 'Top Emblem / Icon (blank = Logos icon)'),
                      showWebsite: true,
                      showSummary: true,
                    }
                  : docType === 'id_card'
                    ? {
                        heading: tx('凭证持有人信息', 'Credential Holder'),
                        name: tx('姓名', 'Full Name'),
                        role: tx('职务 / 身份', 'Title / Role'),
                        phone: tx('证件编号', 'Credential ID'),
                        email: tx('电子邮箱', 'Email'),
                        location: tx('所属部门 / 单位', 'Department / Org'),
                        website: tx('有效期限', 'Valid Until'),
                        summary: tx('备注', 'Notes'),
                        showAvatar: true,
                        avatarLabel: tx('证件照片（支持外链或资源仓内部链接）', 'ID Photo (External URL or Vault link)'),
                        showWebsite: true,
                        showSummary: false,
                      }
                    : docType === 'letter'
                      ? {
                          heading: tx('函件抬头与落款', 'Letter Header & Sender'),
                          name: tx('发文单位 / 部门', 'Issuing Organization'),
                          role: tx('函件编号', 'Reference No.'),
                          phone: tx('发文日期', 'Date'),
                          email: tx('联系邮箱', 'Contact Email'),
                          location: tx('发文地点', 'Location'),
                          website: '',
                          summary: '',
                          showAvatar: false,
                          showWebsite: false,
                          showSummary: false,
                        }
                      : {
                          heading: tx('基础个人档案', 'Profile Details'),
                          name: tx('姓名', 'Name'),
                          role: tx('求职意向 / 岗位', 'Target Role'),
                          phone: tx('联系电话', 'Phone'),
                          email: tx('电子邮箱', 'Email'),
                          location: tx('所在城市', 'Location'),
                          website: tx('主页 / GitHub', 'Website'),
                          summary: tx('个人简介 / 优势综述', 'Summary'),
                          showAvatar: true,
                          avatarLabel: tx('人像照片（支持外链或资源仓内部链接）', 'Portrait Photo (External URL or Vault link)'),
                          showWebsite: true,
                          showSummary: true,
                        };
            return (
            <div className="resume-form-scroll">
              {/* Dynamic Document Header Info Card */}
              <div className="resume-form-card">
                <div className="resume-form-card-head">
                  <strong>{panelCfg.heading}</strong>
                </div>
                <div className="resume-profile-grid">
                  <label className="resume-field">
                    <span>{panelCfg.name}</span>
                    <input
                      className="input"
                      value={parsedForm.spec.profile.name}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, name: e.target.value } }))
                      }
                    />
                  </label>
                  <label className="resume-field">
                    <span>{panelCfg.role}</span>
                    <input
                      className="input"
                      value={parsedForm.spec.profile.role}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, role: e.target.value } }))
                      }
                    />
                  </label>
                  <label className="resume-field">
                    <span>{panelCfg.phone}</span>
                    <input
                      className="input"
                      value={parsedForm.spec.profile.phone}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, phone: e.target.value } }))
                      }
                    />
                  </label>
                  <label className="resume-field">
                    <span>{panelCfg.email}</span>
                    <input
                      className="input"
                      value={parsedForm.spec.profile.email}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, email: e.target.value } }))
                      }
                    />
                  </label>
                  <label className="resume-field">
                    <span>{panelCfg.location}</span>
                    <input
                      className="input"
                      value={parsedForm.spec.profile.location}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, location: e.target.value } }))
                      }
                    />
                  </label>
                  {panelCfg.showWebsite && (
                    <label className="resume-field">
                      <span>{panelCfg.website}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.website}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, website: e.target.value } }))
                        }
                      />
                    </label>
                  )}
                </div>

                {/* Portrait / Emblem Image Link */}
                {panelCfg.showAvatar && (
                  <div className="resume-field" style={{ marginTop: 4 }}>
                    <span>{panelCfg.avatarLabel || tx('人像照片', 'Photo')}</span>
                    <div className="resume-avatar-row">
                      {avatarResolvedPreview ? (
                        <img className="resume-avatar-thumb" src={avatarResolvedPreview} alt="avatar" />
                      ) : (
                        <div className="resume-avatar-thumb" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <User size={18} color="var(--text-muted)" />
                        </div>
                      )}
                      <VaultLinkInput
                        className="input"
                        acceptKind="image"
                        wrapperStyle={{ flex: 1, minWidth: 140 }}
                        value={parsedForm.spec.profile.avatar || ''}
                        placeholder={docType === 'certificate' ? '/logos.png' : tx('外链 https://... 或 vault://uploads/photo.jpg', 'https://... or vault://uploads/photo.jpg')}
                        onValueChange={(nextVal) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, avatar: nextVal } }))
                        }
                      />
                      <div className="resume-avatar-actions">
                        {!IS_PORTABLE_EDITION && (
                          <button type="button" className="btn btn-sm" onClick={() => openOrToggleVaultPicker('avatar')}>
                            <ImageIcon size={13} /> {tx('从资源仓选择', 'Resource Vault')}
                          </button>
                        )}
                        {parsedForm.spec.profile.avatar && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, avatar: '' } }))
                            }
                            title={tx('移除图片', 'Clear image')}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                    {renderVaultPickerBox('avatar')}
                  </div>
                )}

                {panelCfg.showSummary && (
                  <label className="resume-field" style={{ marginTop: 4 }}>
                    <span>{panelCfg.summary}</span>
                    <textarea
                      className="input"
                      rows={docType === 'certificate' ? 3 : 2}
                      value={parsedForm.spec.profile.summary}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, summary: e.target.value } }))
                      }
                    />
                  </label>
                )}
              </div>

              {/* Preset Form Sections */}
              {parsedForm.spec.blocks.map((blk, idx) => renderBlockEditor(blk, [idx]))}
            </div>
            );
          })() : (
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="resume-error-box">
                {parsedForm.error || tx('当前简历解析异常，请重置为预设模板或交由助手修正', 'Resume parse issue; reset preset or send to AI Assistant')}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDslCode(buildPresetResumeDSL('classic_grid'))}
                >
                  {tx('重置为标准方格表', 'Reset Classic Grid')}
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={handleOpenAIModal}>
                  <Sparkles size={13} /> {tx('交由助手修复', 'Ask Assistant')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Strictly Fixed A4 Preview */}
        <div className="resume-wb-right">
          <div className="resume-preview-scroll">
            <ResumeRenderer spec={parsedPreview.spec} code={parsedPreview.error ? dslCode : undefined} />
          </div>
        </div>
      </div>

      {/* Assistant Customization / Paste Formatted Code Modal */}
      {showAIModal && (
        <div className="modal-backdrop" onClick={() => setShowAIModal(false)}>
          <div
            className="modal-card"
            style={{ width: 'min(560px, 94vw)', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={16} color="var(--accent)" />
                <strong style={{ fontSize: 15 }}>
                  {tx('发送至助手定制 / 提交格式化代码', 'Customize via Assistant / Send Resume Code')}
                </strong>
              </div>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setShowAIModal(false)}
                title={tx('关闭', 'Close')}
                aria-label={tx('关闭', 'Close')}
              >
                <X size={16} />
              </button>
            </div>
            <textarea
              className="input mono resume-ai-modal-textarea"
              value={aiInputText}
              onChange={(e) => setAiInputText(e.target.value)}
              placeholder={tx(
                '输入版式定制要求（如“改为三栏个人档案+跨行证件照单元格”），或直接粘贴已写好的格式化 ```resume 代码发送给助手应用…',
                'Describe your custom layout request, or paste pre-formatted ```resume code directly for the Assistant to apply…',
              )}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setShowAIModal(false)}>
                {tx('取消', 'Cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSubmitToAssistant}>
                <Send size={13} /> {tx('发送给助手', 'Send to Assistant')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
