import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatChinaDateTime } from '../utils/chinaTime';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOutput,
  HelpCircle,
  Link2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { storagePrefix } from '../config/edition';
import { Book, DocSummary, Document, FeatureModelRoute, QuizGradeItem, QuizMatchItem, QuizQuestion, TeachingQuizCallbackPayload } from '../types';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { taskStatus } from '../utils/taskStatus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';
import { ModelRoutePicker } from './ModelRoutePicker';
import { MathFormulaKeyboard } from './MathFormulaKeyboard';
import { translateText, useI18n } from '../i18n';

function parseSequenceKeysClient(raw: string): string[] {
  const trimmed = (raw || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) {
        return arr.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean);
      }
    } catch {
      // ignore json error
    }
  }
  return trimmed
    .toUpperCase()
    .replace(/->|=>|→|，|;|；|\|/g, ',')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const QUIZ_EXPLICIT_HEADER_RE = /^>\s*(?:总分|判断标志)\s*[:：]/m;
const QUIZ_ANSWER_OR_EXPLAIN_RE = /^>\s*(?:答案|标准答案|参考答案|解析)\s*[:：]/m;
const QUIZ_QUESTION_TAG_RE = /\[(?:单选|单选题|多选|多选题|判断|判断题|填空|填空题|连线|连线题|匹配|排序|排序题|M\s*选\s*N|选词填空|论述|简答|计算|解答)[^\]]*\]/i;
const QUIZ_BLANK_RE = /_{3,}|（\s*）|\(\s*\)/;

export function isConformantQuizDocument(md: string, title = ''): boolean {
  const raw = (md || '').trim();
  if (!raw) return false;
  if (
    (title && title.includes('· 测试结果')) ||
    (raw.includes('- **原测验文档**：') && raw.includes('- **测验模式**：') && raw.includes('- **最终得分**：'))
  ) {
    return false;
  }
  const parsed = parseQuizMarkdownClient(raw);
  if (!parsed.questions || parsed.questions.length === 0) return false;

  const hasHeaderMeta = QUIZ_EXPLICIT_HEADER_RE.test(raw);
  const hasAnswerBlock = QUIZ_ANSWER_OR_EXPLAIN_RE.test(raw);
  const hasExplicitTag = QUIZ_QUESTION_TAG_RE.test(raw);
  const hasStructuredQ = parsed.questions.some(
    (q) =>
      q.type !== 'essay' ||
      (q.options?.length || 0) >= 2 ||
      (q.left_items?.length || 0) > 0 ||
      (q.right_items?.length || 0) > 0 ||
      QUIZ_BLANK_RE.test(q.prompt || ''),
  );
  return hasHeaderMeta || hasExplicitTag || hasAnswerBlock || hasStructuredQ;
}

function normalizeMatchKeyClient(raw: string, isLeft: boolean): string {
  const s = (raw || '').trim().toUpperCase().replace(/左/g, 'L').replace(/右/g, 'R');
  if (isLeft && !s.startsWith('L') && /^\d+$/.test(s)) return `L${s}`;
  if (!isLeft && !s.startsWith('R') && /^\d+$/.test(s)) return `R${s}`;
  return s;
}

function parseMatchingAnswerMapClient(raw: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const trimmed = (raw || '').trim();
  if (!trimmed) return out;

  const addEdge = (lKey: string, rKey: string) => {
    const lk = normalizeMatchKeyClient(lKey, true);
    const rk = (rKey || '').trim().toUpperCase().replace(/右/g, 'R');
    if (!lk || !rk) return;
    if (!out[lk]) out[lk] = [];
    if (!out[lk].includes(rk)) out[lk].push(rk);
  };

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, string | string[]>;
      Object.entries(parsed).forEach(([k, v]) => {
        if (Array.isArray(v)) v.forEach((rv) => addEdge(k, String(rv)));
        else String(v || '').split(',').forEach((rv) => addEdge(k, rv));
      });
      return out;
    } catch {
      // fall through
    }
  }

  trimmed.split(/[;\n；]+/).forEach((clause) => {
    const cl = clause.trim();
    if (!cl) return;
    const match = cl.match(/^(.+?)\s*(?:->|=>|→|:|：)\s*(.+)$/);
    if (!match) return;
    const lhs = match[1].trim();
    const rhs = match[2].trim();
    rhs.split(/[\s,，/]+/).forEach((rp) => addEdge(lhs, rp));
  });
  return out;
}

function serializeMatchingAnswerMap(mp: Record<string, string[]>): string {
  return Object.keys(mp)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .filter((k) => mp[k] && mp[k].length > 0)
    .map((k) => `${k}->${[...mp[k]].sort().join(',')}`)
    .join('; ');
}

function normalizeJudgePolarityClient(
  raw: string,
  trueLabel = '√',
  falseLabel = '×',
  opts?: { key: string; text: string }[],
): 'true' | 'false' | '' {
  const s = (raw || '').trim();
  if (!s) return '';
  if (trueLabel && s.toLowerCase() === trueLabel.trim().toLowerCase()) return 'true';
  if (falseLabel && s.toLowerCase() === falseLabel.trim().toLowerCase()) return 'false';
  const up = s.toUpperCase();
  if (['√', '✓', '✔', '☑', '✅', '对', '正确', '是', '真', 'T', 'TRUE', 'Y', 'YES', '1'].includes(up)) return 'true';
  if (['×', '✗', '✘', '❌', '错', '错误', '否', '假', 'F', 'FALSE', 'N', 'NO', '0'].includes(up)) return 'false';
  if (opts && opts.length > 0) {
    const idx = opts.findIndex((o) => o.key.trim().toUpperCase() === up);
    if (idx >= 0) {
      const p = normalizeJudgePolarityClient(opts[idx].text, trueLabel, falseLabel);
      if (p) return p;
      if (opts.length === 2) return idx === 0 ? 'true' : 'false';
    }
  }
  return '';
}

function parseJudgeMarkerPairClient(raw: string): [string, string] | null {
  const s = (raw || '').trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (['√/×', '√ / ×', 'check', '对勾叉'].includes(low)) return ['√', '×'];
  if (['t/f', 't / f', 'tf'].includes(low)) return ['T', 'F'];
  if (['y/n', 'y / n', 'yn'].includes(low)) return ['Y', 'N'];
  if (['true/false', 'true / false'].includes(low)) return ['True', 'False'];
  if (['yes/no', 'yes / no'].includes(low)) return ['Yes', 'No'];
  if (['对/错', '对 / 错', '对错'].includes(low)) return ['对', '错'];
  if (['正确/错误', '正确 / 错误'].includes(low)) return ['正确', '错误'];
  if (['是/否', '是 / 否'].includes(low)) return ['是', '否'];
  const parts = s.split(/[\/|｜,，;；\s]+/).map((x) => x.trim()).filter(Boolean);
  if (parts.length >= 2) return [parts[0], parts[1]];
  return null;
}

function inferJudgePairFromAnswerClient(ans: string, opts?: { key: string; text: string }[]): [string, string] {
  if (opts && opts.length >= 2) {
    if (
      normalizeJudgePolarityClient(opts[0].key) === 'true' &&
      normalizeJudgePolarityClient(opts[1].key) === 'false'
    ) {
      return [opts[0].key.trim(), opts[1].key.trim()];
    }
    if (
      normalizeJudgePolarityClient(opts[0].text) === 'true' &&
      normalizeJudgePolarityClient(opts[1].text) === 'false'
    ) {
      return [opts[0].text.trim(), opts[1].text.trim()];
    }
  }
  const a = (ans || '').trim();
  const up = a.toUpperCase();
  if (up === 'T' || up === 'F') return ['T', 'F'];
  if (up === 'Y' || up === 'N') return ['Y', 'N'];
  if (a === '对' || a === '错') return ['对', '错'];
  if (a === '正确' || a === '错误') return ['正确', '错误'];
  if (a === '是' || a === '否') return ['是', '否'];
  if (up === 'TRUE' || up === 'FALSE') return ['True', 'False'];
  if (up === 'YES' || up === 'NO') return ['Yes', 'No'];
  if (a === '✓' || a === '✗') return ['✓', '✗'];
  if (a === '✔' || a === '✘') return ['✔', '✘'];
  return ['√', '×'];
}

const JUDGE_MARKER_PRESETS: { id: string; label: string; trueMark: string; falseMark: string }[] = [
  { id: 'check', label: '√ / ×', trueMark: '√', falseMark: '×' },
  { id: 'tf', label: 'T / F', trueMark: 'T', falseMark: 'F' },
  { id: 'yn', label: 'Y / N', trueMark: 'Y', falseMark: 'N' },
  { id: 'cn', label: '对 / 错', trueMark: '对', falseMark: '错' },
  { id: 'valid', label: '正确 / 错误', trueMark: '正确', falseMark: '错误' },
  { id: 'truefalse', label: 'True / False', trueMark: 'True', falseMark: 'False' },
];

function matchJudgePresetId(t: string, f: string): string {
  const found = JUDGE_MARKER_PRESETS.find((p) => p.trueMark === t && p.falseMark === f);
  return found ? found.id : 'custom';
}

function parseQuizMarkdownClient(md: string): {
  title: string;
  total_points: number;
  judge_true_label: string;
  judge_false_label: string;
  questions: QuizQuestion[];
} {
  let title = 'Markdown 测验';
  let declaredTotal = 0;
  let docTrueMark = '√';
  let docFalseMark = '×';
  let hasDocJudgeMeta = false;
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const questions: QuizQuestion[] = [];
  let cur: QuizQuestion | null = null;
  let section: 'prompt' | 'left' | 'right' | 'ans' | 'exp' = 'prompt';
  let inCode = false;

  const reHead = /^(?:#{1,4}\s*)?(?:第?\s*(\d+)\s*[题.、)]|(\d+)\s*[.、)])\s*(?:\[([^\]]+)\]|【([^】]+)】)?\s*(.*)$/;
  const reTag = /^(?:\[([^\]]+)\]|【([^】]+)】)\s*(.*)$/;
  const reTagPts = /(\d+(?:\.\d+)?)\s*分/;
  const reSuffixPts = /[（(]\s*(\d+(?:\.\d+)?)\s*分\s*[)）]\s*$/;
  const reOpt = /^(?:[-*+]\s*)?([A-Z])[.、):：]\s*(.+)$/;
  const reJudgeOpt = /^(?:[-*+]\s*)?(√|×|✓|✗|✔|✘|对|错|是|否|正确|错误|True|False|TRUE|FALSE|Yes|No|YES|NO|T|F|Y|N)(?:[.、):：]\s*(.*))?$/;
  const reLeftOpt = /^(?:[-*+]\s*)?(L\d+|左\d+)[.、):：]\s*(.+)$/i;
  const reRightOpt = /^(?:[-*+]\s*)?(R\d+|右\d+)[.、):：]\s*(.+)$/i;
  const reSlotMeta = /^(?:>\s*)?(?:\*\*)?(?:空位(?:数)?|slots?)(?:\*\*)?\s*[:：]\s*(.+)$/i;
  const rePtsMeta = /^(?:>\s*)?(?:\*\*)?(?:分值|本题分值|points?)(?:\*\*)?\s*[:：]\s*(\d+(?:\.\d+)?)\s*分?\s*$/i;
  const reTotalMeta = /^(?:>\s*)?(?:\*\*)?(?:总分|满分|total(?:\s*points?)?)(?:\*\*)?\s*[:：]\s*(\d+(?:\.\d+)?)\s*分?\s*$/i;
  const reJudgeMeta = /^(?:>\s*)?(?:\*\*)?(?:判断标志|判断符号|判断题标志|judge[_\s]*(?:marks?|labels?|style))(?:\*\*)?\s*[:：]\s*(.+)$/i;
  const reLeftSec = /^(?:>\s*)?(?:\*\*)?(?:左侧|左栏|Left)(?:\*\*)?\s*[:：]?\s*$/i;
  const reRightSec = /^(?:>\s*)?(?:\*\*)?(?:右侧|右栏|Right)(?:\*\*)?\s*[:：]?\s*$/i;
  const reAns = /^(?:>\s*)?(?:\*\*)?(?:参考)?答案(?:\*\*)?\s*[:：]\s*(.+)$/;
  const reExp = /^(?:>\s*)?(?:\*\*)?(?:详细)?解析(?:\*\*)?\s*[:：]\s*(.+)$/;
  const reSlotRef = /\[(\d+)\]|___+/g;

  const normType = (tag: string): QuizQuestion['type'] | '' => {
    const t = tag.toLowerCase();
    if (t.includes('连线') || t.includes('配对') || t.includes('matching')) return 'matching';
    if (t.includes('m选n') || t.includes('选词') || t.includes('m_choose_n') || t.includes('选择填空')) return 'm_choose_n';
    if (t.includes('排序') || t.includes('order')) return 'ordering';
    if (t.includes('单选') || t.includes('single')) return 'single';
    if (t.includes('多选') || t.includes('multiple')) return 'multiple';
    if (t.includes('判断') || t.includes('judge')) return 'judge';
    if (t.includes('填空') || t.includes('blank')) return 'blank';
    if (t.includes('论述') || t.includes('简答') || t.includes('计算') || t.includes('essay')) return 'essay';
    return '';
  };

  const labelOf = (t: QuizQuestion['type']) => {
    switch (t) {
      case 'single': return translateText('单选题', 'Single Choice');
      case 'multiple': return translateText('多选题', 'Multiple Choice');
      case 'judge': return translateText('判断题', 'True / False');
      case 'blank': return translateText('填空题', 'Fill Blank');
      case 'matching': return translateText('连线题', 'Matching');
      case 'm_choose_n': return translateText('M选N题', 'M Choose N');
      case 'ordering': return translateText('排序题', 'Ordering');
      default: return translateText('论述题', 'Essay');
    }
  };

  const appendSec = (line: string) => {
    if (!cur) return;
    const clean = line.replace(/^>\s?/, '');
    if (section === 'prompt') cur.prompt = cur.prompt ? `${cur.prompt}\n${line}` : line;
    else if (section === 'ans') cur.answer = cur.answer ? `${cur.answer}\n${clean.trim()}` : clean.trim();
    else if (section === 'exp') cur.explanation = cur.explanation ? `${cur.explanation}\n${clean}` : clean;
  };

  const flush = () => {
    if (!cur) return;
    cur.prompt = cur.prompt.trim();
    cur.answer = cur.answer.trim();
    cur.explanation = cur.explanation.trim();
    if (!cur.type) {
      if ((cur.left_items?.length || 0) > 0 && (cur.right_items?.length || 0) > 0) {
        cur.type = 'matching';
      } else if (cur.answer.includes('->') && /[;；]/.test(cur.answer)) {
        cur.type = 'matching';
      } else if (
        (cur.options?.length || 0) === 2 &&
        normalizeJudgePolarityClient(cur.options![0].key, '', '', cur.options) === 'true' &&
        normalizeJudgePolarityClient(cur.options![1].key, '', '', cur.options) === 'false'
      ) {
        cur.type = 'judge';
      } else if ((cur.options?.length || 0) > 0) {
        const slotMatches = cur.prompt.match(reSlotRef) || [];
        if ((cur.slot_count || 0) > 0 || slotMatches.length >= 2) {
          cur.type = 'm_choose_n';
        } else {
          const letters = cur.answer.toUpperCase().match(/[A-Z]/g) || [];
          cur.type = letters.length > 1 ? 'multiple' : 'single';
        }
      } else if (!cur.prompt.includes('___') && normalizeJudgePolarityClient(cur.answer, cur.judge_true_label, cur.judge_false_label) !== '') {
        cur.type = 'judge';
      } else if (cur.prompt.includes('___') || (cur.answer && cur.answer.length < 60 && !cur.answer.includes('\n'))) {
        cur.type = 'blank';
      } else {
        cur.type = 'essay';
      }
    }
    if (cur.type === 'judge') {
      if (!cur.judge_true_label || !cur.judge_false_label) {
        const [tLbl, fLbl] = hasDocJudgeMeta
          ? [docTrueMark, docFalseMark]
          : inferJudgePairFromAnswerClient(cur.answer, cur.options);
        cur.judge_true_label = tLbl;
        cur.judge_false_label = fLbl;
      }
      if (!cur.options || cur.options.length === 0) {
        cur.options = [
          { key: cur.judge_true_label, text: ['正确', '对', '是', 'true'].includes(cur.judge_true_label.toLowerCase()) ? cur.judge_true_label : '正确' },
          { key: cur.judge_false_label, text: ['错误', '错', '否', 'false'].includes(cur.judge_false_label.toLowerCase()) ? cur.judge_false_label : '错误' },
        ];
      }
    }
    if (cur.type === 'm_choose_n') {
      const slotMatches = cur.prompt.match(reSlotRef) || [];
      const refSeq = parseSequenceKeysClient(cur.answer);
      if (!cur.slot_count || cur.slot_count <= 0) {
        cur.slot_count = slotMatches.length || cur.slots?.length || refSeq.length || 2;
      }
      if (!cur.slots) cur.slots = [];
      while (cur.slots.length < cur.slot_count) {
        cur.slots.push(`空位 ${cur.slots.length + 1}`);
      }
    }
    cur.type_label = labelOf(cur.type);
    if (!cur.points || cur.points <= 0) {
      cur.points = cur.type === 'essay' ? 20 : 10;
    }
    questions.push(cur);
    cur = null;
  };

  for (const rawLine of lines) {
    const trim = rawLine.trim();
    if (trim.startsWith('```')) {
      inCode = !inCode;
      if (cur) appendSec(rawLine);
      continue;
    }
    if (inCode) {
      if (cur) appendSec(rawLine);
      continue;
    }
    if (!cur) {
      if (trim.startsWith('# ')) {
        title = trim.slice(2).trim();
        continue;
      }
      const tmTotal = reTotalMeta.exec(trim);
      if (tmTotal) {
        const val = Number(tmTotal[1]);
        if (val > 0) declaredTotal = val;
        continue;
      }
      const jmDoc = reJudgeMeta.exec(trim);
      if (jmDoc) {
        const pair = parseJudgeMarkerPairClient(jmDoc[1]);
        if (pair) {
          docTrueMark = pair[0];
          docFalseMark = pair[1];
          hasDocJudgeMeta = true;
        }
        continue;
      }
    }
    const hm = reHead.exec(trim);
    if (hm) {
      let tag = hm[3] || hm[4] || '';
      let body = hm[5] || '';
      if (!tag) {
        const tm = reTag.exec(body);
        if (tm) {
          tag = tm[1] || tm[2] || '';
          body = tm[3] || '';
        }
      }
      if (trim.startsWith('#') || tag || trim.startsWith('第')) {
        flush();
        const idx = Number(hm[1] || hm[2]) || questions.length + 1;
        let pts = 0;
        let qTrueMark = '';
        let qFalseMark = '';
        if (tag) {
          const pm = reTagPts.exec(tag);
          if (pm) pts = Number(pm[1]) || 0;
          for (const seg of tag.split(/[·|｜;；]+/)) {
            const pair = parseJudgeMarkerPairClient(seg);
            if (pair) {
              qTrueMark = pair[0];
              qFalseMark = pair[1];
              break;
            }
          }
        }
        const sfx = reSuffixPts.exec(body);
        if (sfx) {
          if (pts <= 0) pts = Number(sfx[1]) || 0;
          body = body.replace(reSuffixPts, '').trim();
        }
        cur = {
          id: `q${questions.length + 1}`,
          index: idx,
          type: (normType(tag) || '') as QuizQuestion['type'],
          type_label: '',
          prompt: body,
          options: [],
          left_items: [],
          right_items: [],
          slots: [],
          judge_true_label: qTrueMark || undefined,
          judge_false_label: qFalseMark || undefined,
          answer: '',
          explanation: '',
          points: pts,
        };
        section = 'prompt';
        continue;
      }
    }
    if (!cur) continue;

    const pmMeta = rePtsMeta.exec(trim);
    if (pmMeta) {
      const v = Number(pmMeta[1]);
      if (v > 0) cur.points = v;
      continue;
    }
    const jmQ = reJudgeMeta.exec(trim);
    if (jmQ) {
      const pair = parseJudgeMarkerPairClient(jmQ[1]);
      if (pair) {
        cur.judge_true_label = pair[0];
        cur.judge_false_label = pair[1];
      }
      continue;
    }
    const smMeta = reSlotMeta.exec(trim);
    if (smMeta) {
      const val = smMeta[1].trim();
      if (/^\d+$/.test(val)) {
        cur.slot_count = Number(val);
      } else {
        const labels = val.split(/[|｜;；]+/).map((x) => x.trim()).filter(Boolean);
        if (labels.length > 0) {
          cur.slots = labels;
          cur.slot_count = labels.length;
        }
      }
      continue;
    }
    const am = reAns.exec(trim);
    if (am) {
      cur.answer = am[1];
      section = 'ans';
      continue;
    }
    const em = reExp.exec(trim);
    if (em) {
      cur.explanation = em[1];
      section = 'exp';
      continue;
    }
    if (section === 'prompt' || section === 'left' || section === 'right') {
      if (reLeftSec.test(trim)) {
        section = 'left';
        continue;
      }
      if (reRightSec.test(trim)) {
        section = 'right';
        continue;
      }
      const lm = reLeftOpt.exec(trim);
      if (lm) {
        cur.left_items?.push({ key: normalizeMatchKeyClient(lm[1], true), text: lm[2].trim() });
        continue;
      }
      const rm = reRightOpt.exec(trim);
      if (rm) {
        cur.right_items?.push({ key: normalizeMatchKeyClient(rm[1], false), text: rm[2].trim() });
        continue;
      }
      if (section === 'left' && trim) {
        const om = reOpt.exec(trim);
        if (om) {
          cur.left_items?.push({ key: om[1].toUpperCase(), text: om[2].trim() });
          continue;
        }
        const nm = /^(?:[-*+]\s*)?(\d+)[.、):：]\s*(.+)$/.exec(trim);
        if (nm) {
          cur.left_items?.push({ key: `L${nm[1]}`, text: nm[2].trim() });
          continue;
        }
      }
      if (section === 'right' && trim) {
        const om = reOpt.exec(trim);
        if (om) {
          cur.right_items?.push({ key: om[1].toUpperCase(), text: om[2].trim() });
          continue;
        }
        const nm = /^(?:[-*+]\s*)?(\d+)[.、):：]\s*(.+)$/.exec(trim);
        if (nm) {
          cur.right_items?.push({ key: `R${nm[1]}`, text: nm[2].trim() });
          continue;
        }
      }
      const om = reOpt.exec(trim);
      if (om) {
        if (cur.type === 'matching' && (cur.left_items?.length || 0) > 0) {
          cur.right_items?.push({ key: om[1].toUpperCase(), text: om[2].trim() });
        } else {
          cur.options?.push({ key: om[1].toUpperCase(), text: om[2].trim() });
        }
        continue;
      }
      if (cur.type === 'judge' || !cur.type) {
        const jom = reJudgeOpt.exec(trim);
        if (jom) {
          const k = jom[1].trim();
          const txt = (jom[2] || '').trim() || k;
          cur.options?.push({ key: k, text: txt });
          continue;
        }
      }
    }
    if (!trim) {
      if (section === 'prompt' && cur.prompt) cur.prompt += '\n';
      continue;
    }
    appendSec(rawLine);
  }
  flush();

  if (declaredTotal > 0 && questions.length > 0) {
    const rawSum = questions.reduce((acc, q) => acc + q.points, 0);
    if (rawSum > 0 && Math.abs(rawSum - declaredTotal) > 0.05) {
      const ratio = declaredTotal / rawSum;
      let run = 0;
      questions.forEach((q, idx) => {
        if (idx === questions.length - 1) {
          q.points = Math.max(0.5, Math.round((declaredTotal - run) * 10) / 10);
        } else {
          q.points = Math.max(0.5, Math.round(q.points * ratio * 10) / 10);
          run += q.points;
        }
      });
    }
  }
  const actualTotal = Math.round(questions.reduce((acc, q) => acc + q.points, 0) * 10) / 10;
  let resTrue = docTrueMark;
  let resFalse = docFalseMark;
  if (!hasDocJudgeMeta) {
    const firstJudge = questions.find((q) => q.type === 'judge' && q.judge_true_label && q.judge_false_label);
    if (firstJudge) {
      resTrue = firstJudge.judge_true_label!;
      resFalse = firstJudge.judge_false_label!;
    }
  }
  return {
    title,
    total_points: declaredTotal || actualTotal,
    judge_true_label: resTrue,
    judge_false_label: resFalse,
    questions,
  };
}

function localDateStamp(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface MatchingBoardProps {
  questionId: string;
  leftItems: QuizMatchItem[];
  rightItems: QuizMatchItem[];
  value: string;
  theme: 'dark' | 'light';
  onChange: (nextValue: string) => void;
}

const MatchingQuestionBoard: React.FC<MatchingBoardProps> = ({
  leftItems,
  rightItems,
  value,
  theme,
  onChange,
}) => {
  const { tx } = useI18n();
  const [activeLeft, setActiveLeft] = useState<string>('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const leftRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rightRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [wires, setWires] = useState<Array<{ key: string; x1: number; y1: number; x2: number; y2: number; lKey: string; rKey: string }>>([]);
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const linkMap = useMemo(() => parseMatchingAnswerMapClient(value), [value]);

  const recomputeWires = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const nextWires: typeof wires = [];
    Object.entries(linkMap).forEach(([lk, rKeys]) => {
      const lEl = leftRefs.current[lk];
      if (!lEl) return;
      const lr = lEl.getBoundingClientRect();
      const x1 = lr.right - wr.left;
      const y1 = lr.top + lr.height / 2 - wr.top;
      (rKeys || []).forEach((rk) => {
        const rEl = rightRefs.current[rk];
        if (!rEl) return;
        const rr = rEl.getBoundingClientRect();
        const x2 = rr.left - wr.left;
        const y2 = rr.top + rr.height / 2 - wr.top;
        nextWires.push({ key: `${lk}->${rk}`, x1, y1, x2, y2, lKey: lk, rKey: rk });
      });
    });
    setSvgSize({ w: wr.width, h: wr.height });
    setWires(nextWires);
  };

  useLayoutEffect(() => {
    recomputeWires();
  }, [value, leftItems.length, rightItems.length]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => recomputeWires());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [value]);

  const toggleLink = (lk: string, rk: string) => {
    const next: Record<string, string[]> = { ...linkMap };
    const list = [...(next[lk] || [])];
    const idx = list.indexOf(rk);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (list.length === 0) delete next[lk];
      else next[lk] = list;
    } else {
      next[lk] = [...list, rk];
    }
    onChange(serializeMatchingAnswerMap(next));
  };

  const handleRightClick = (rk: string) => {
    if (!activeLeft) {
      if (leftItems.length > 0) {
        setActiveLeft(leftItems[0].key);
        toggleLink(leftItems[0].key, rk);
      }
      return;
    }
    toggleLink(activeLeft, rk);
  };

  const allPairs = useMemo(() => {
    const res: Array<{ lk: string; rk: string }> = [];
    Object.entries(linkMap).forEach(([lk, rks]) => {
      (rks || []).forEach((rk) => res.push({ lk, rk }));
    });
    return res;
  }, [linkMap]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        ref={wrapRef}
        className="quiz-match-grid"
        style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(44px, 76px) minmax(0, 1fr)',
          gap: 10,
          alignItems: 'stretch',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, zIndex: 2 }}>
          {leftItems.map((li) => {
            const isSel = activeLeft === li.key;
            const linkedCount = (linkMap[li.key] || []).length;
            return (
              <button
                key={li.key}
                type="button"
                ref={(el) => { leftRefs.current[li.key] = el; }}
                onClick={() => setActiveLeft(li.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 9,
                  textAlign: 'left',
                  border: `1.5px solid ${isSel ? 'var(--accent)' : linkedCount > 0 ? 'rgba(37, 99, 235, 0.45)' : 'var(--border)'}`,
                  background: isSel ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                  <span className="badge" style={{ flexShrink: 0 }}>{li.key}</span>
                  <div style={{ flex: 1, fontSize: 13 }}>
                    <MarkdownLatexView content={li.text} theme={theme} />
                  </div>
                </div>
                {linkedCount > 0 && (
                  <span className="badge badge-ok" style={{ flexShrink: 0 }}>{linkedCount}</span>
                )}
              </button>
            );
          })}
        </div>

        <div aria-hidden="true" style={{ minHeight: 40 }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, zIndex: 2 }}>
          {rightItems.map((ri) => {
            const linkedToActive = activeLeft ? (linkMap[activeLeft] || []).includes(ri.key) : false;
            const anyLinked = Object.values(linkMap).some((rks) => rks.includes(ri.key));
            return (
              <button
                key={ri.key}
                type="button"
                ref={(el) => { rightRefs.current[ri.key] = el; }}
                onClick={() => handleRightClick(ri.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 10px',
                  borderRadius: 9,
                  textAlign: 'left',
                  border: `1.5px solid ${linkedToActive ? 'var(--accent)' : anyLinked ? 'rgba(52, 211, 153, 0.45)' : 'var(--border)'}`,
                  background: linkedToActive ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
              >
                <span className="badge" style={{ flexShrink: 0 }}>{ri.key}</span>
                <div style={{ flex: 1, fontSize: 13 }}>
                  <MarkdownLatexView content={ri.text} theme={theme} />
                </div>
              </button>
            );
          })}
        </div>

        {svgSize.w > 0 && svgSize.h > 0 && wires.length > 0 && (
          <svg
            width={svgSize.w}
            height={svgSize.h}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1, overflow: 'visible' }}
          >
            {wires.map((w) => {
              const dx = Math.max(20, Math.abs(w.x2 - w.x1) * 0.52);
              const d = `M ${w.x1} ${w.y1} C ${w.x1 + dx} ${w.y1}, ${w.x2 - dx} ${w.y2}, ${w.x2} ${w.y2}`;
              const isAct = activeLeft === w.lKey;
              return (
                <g key={w.key}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isAct ? 'var(--accent)' : 'rgba(59, 130, 246, 0.65)'}
                    strokeWidth={isAct ? 2.5 : 1.9}
                    strokeLinecap="round"
                  />
                  <circle cx={w.x1} cy={w.y1} r={3.5} fill={isAct ? 'var(--accent)' : '#3b82f6'} />
                  <circle cx={w.x2} cy={w.y2} r={3.5} fill={isAct ? 'var(--accent)' : '#3b82f6'} />
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12 }}>
        <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Link2 size={12} />{' '}
          {activeLeft
            ? tx('当前左项 {{left}}，点击右项可自由连线或取消（支持多对多）', 'Selected {{left}}; click any right item to toggle link (many-to-many)', { left: activeLeft })
            : tx('先点击左栏任意一项，再点击右栏对应项连线（不限1对1）', 'Click a left item, then click a right item to connect')}
        </span>
        {allPairs.map(({ lk, rk }) => (
          <button
            key={`${lk}-${rk}`}
            type="button"
            className="badge"
            style={{ cursor: 'pointer' }}
            onClick={() => toggleLink(lk, rk)}
            title={tx('点击移除此连线', 'Click to remove link')}
          >
            {lk} → {rk} ×
          </button>
        ))}
        {allPairs.length > 0 && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange('')}>
            <Trash2 size={12} /> {tx('清空连线', 'Clear Links')}
          </button>
        )}
      </div>
    </div>
  );
};

interface MChooseNBoardProps {
  options: { key: string; text: string }[];
  slotCount: number;
  slots: string[];
  value: string;
  theme: 'dark' | 'light';
  onChange: (nextValue: string) => void;
}

const MChooseNBoard: React.FC<MChooseNBoardProps> = ({
  options,
  slotCount,
  slots,
  value,
  theme,
  onChange,
}) => {
  const { tx } = useI18n();
  const n = Math.max(1, slotCount || slots.length || 2);
  const slotLabels = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(slots[i] || tx('空位 {{n}}', 'Slot {{n}}', { n: i + 1 }));
    return out;
  }, [n, slots, tx]);

  const currentArr = useMemo(() => {
    const parsed = parseSequenceKeysClient(value);
    const out = new Array<string>(n).fill('');
    for (let i = 0; i < n && i < parsed.length; i++) out[i] = parsed[i];
    return out;
  }, [value, n]);

  const [focusedSlot, setFocusedSlot] = useState(0);
  const optMap = useMemo(() => {
    const m = new Map<string, string>();
    options.forEach((o) => m.set(o.key, o.text));
    return m;
  }, [options]);

  const commitArr = (arr: string[]) => {
    onChange(arr.join(', '));
  };

  const assignOption = (optKey: string) => {
    const next = [...currentArr];
    const targetIdx = Math.min(Math.max(0, focusedSlot), n - 1);
    next[targetIdx] = optKey;
    commitArr(next);
    // Advance to next empty slot cleanly
    const nextEmpty = next.findIndex((x, idx) => idx > targetIdx && !x);
    if (nextEmpty >= 0) setFocusedSlot(nextEmpty);
    else if (targetIdx + 1 < n) setFocusedSlot(targetIdx + 1);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {slotLabels.map((lbl, idx) => {
          const pickedKey = currentArr[idx];
          const isFocus = focusedSlot === idx;
          return (
            <div
              key={idx}
              onClick={() => setFocusedSlot(idx)}
              style={{
                minWidth: 120,
                padding: '7px 10px',
                borderRadius: 9,
                border: `1.5px solid ${isFocus ? 'var(--accent)' : pickedKey ? 'rgba(52, 211, 153, 0.5)' : 'var(--border)'}`,
                background: isFocus ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{lbl}</span>
                <strong style={{ fontSize: 13, color: pickedKey ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {pickedKey ? `${pickedKey}. ${(optMap.get(pickedKey) || '').slice(0, 18)}` : tx('待选择', 'Select')}
                </strong>
              </div>
              {pickedKey && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  style={{ padding: '2px 5px' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = [...currentArr];
                    next[idx] = '';
                    commitArr(next);
                    setFocusedSlot(idx);
                  }}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
          gap: 6,
        }}
      >
        {options.map((opt) => {
          const usedIdx = currentArr.findIndex((x) => x === opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => assignOption(opt.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 9px',
                borderRadius: 8,
                textAlign: 'left',
                border: `1px solid ${usedIdx >= 0 ? 'var(--accent)' : 'var(--border)'}`,
                background: usedIdx >= 0 ? 'var(--accent-dim)' : 'transparent',
                color: 'var(--text)',
                cursor: 'pointer',
              }}
            >
              <strong style={{ minWidth: 18, color: 'var(--accent)' }}>{opt.key}.</strong>
              <div style={{ flex: 1, fontSize: 12.5 }}>
                <MarkdownLatexView content={opt.text} theme={theme} />
              </div>
              {usedIdx >= 0 && <span className="badge">#{usedIdx + 1}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface OrderingBoardProps {
  options: { key: string; text: string }[];
  value: string;
  theme: 'dark' | 'light';
  onChange: (nextValue: string) => void;
}

const OrderingQuestionBoard: React.FC<OrderingBoardProps> = ({ options, value, theme, onChange }) => {
  const { tx } = useI18n();
  const chosen = useMemo(() => parseSequenceKeysClient(value), [value]);
  const optMap = useMemo(() => {
    const m = new Map<string, string>();
    options.forEach((o) => m.set(o.key, o.text));
    return m;
  }, [options]);

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...chosen];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onChange(next.join(', '));
  };

  const togglePool = (key: string) => {
    if (chosen.includes(key)) {
      onChange(chosen.filter((k) => k !== key).join(', '));
    } else {
      onChange([...chosen, key].join(', '));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          padding: 8,
          borderRadius: 9,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
          <span>{tx('已排顺序（{{cur}} / {{total}}）', 'Ordered ({{cur}} / {{total}})', { cur: chosen.length, total: options.length })}</span>
          {chosen.length > 0 && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange('')}>
              {tx('清空重排', 'Reset Order')}
            </button>
          )}
        </div>
        {chosen.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--text-faint)', padding: '4px 0' }}>
            {tx('点击下方候选条目的顺序依次加入排列', 'Click options below in order')}
          </div>
        ) : (
          chosen.map((k, idx) => (
            <div
              key={`${k}-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 9px',
                borderRadius: 8,
                border: '1px solid var(--accent)',
                background: 'var(--accent-dim)',
              }}
            >
              <span className="badge" style={{ minWidth: 24, justifyContent: 'center' }}>{idx + 1}</span>
              <strong style={{ minWidth: 20 }}>{k}.</strong>
              <div style={{ flex: 1, fontSize: 13 }}>
                <MarkdownLatexView content={optMap.get(k) || ''} theme={theme} />
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn btn-sm btn-ghost" disabled={idx === 0} onClick={() => move(idx, -1)}>
                  <ArrowUp size={12} />
                </button>
                <button type="button" className="btn btn-sm btn-ghost" disabled={idx === chosen.length - 1} onClick={() => move(idx, 1)}>
                  <ArrowDown size={12} />
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => togglePool(k)}>
                  ×
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {options.map((opt) => {
          const pos = chosen.indexOf(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => togglePool(opt.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 8,
                textAlign: 'left',
                border: `1px solid ${pos >= 0 ? 'var(--accent)' : 'var(--border)'}`,
                background: pos >= 0 ? 'var(--accent-dim)' : 'transparent',
                color: 'var(--text)',
                cursor: 'pointer',
              }}
            >
              <strong style={{ minWidth: 18 }}>{opt.key}.</strong>
              <div style={{ flex: 1, fontSize: 13 }}>
                <MarkdownLatexView content={opt.text} theme={theme} />
              </div>
              {pos >= 0 && <span className="badge">{tx('第 {{n}} 位', '#{{n}}', { n: pos + 1 })}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface QuizSourceMeta {
  id?: string;
  title: string;
  book_id: string;
  group_name?: string;
  path: string;
  storage?: 'local' | 'cloud';
}

export interface TeachingQuizContextMeta {
  courseId: string;
  courseTitle: string;
  lessonId?: string;
  lessonTitle?: string;
  quizDocId?: string;
  quizTitle?: string;
  mode?: 'per_question' | 'full_page';
}

interface Props {
  theme: 'dark' | 'light';
  initialMarkdown?: string;
  initialImportNonce?: number;
  docs: DocSummary[];
  books: Book[];
  activeDoc: Document | null;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  onSaveQuizResultDoc: (source: QuizSourceMeta, resultTitle: string, markdown: string) => Promise<void>;
  onSendToAssistant: (prompt: string) => void;
  teachingSession?: TeachingQuizContextMeta | null;
  onTeachingQuizGraded?: (payload: TeachingQuizCallbackPayload, session: TeachingQuizContextMeta) => Promise<void> | void;
  onReturnToTeaching?: () => void;
  allowArchivedTools?: boolean;
  ownerKey?: string;
}

interface QuizDraftSnapshot {
  selectedDocId?: string;
  importedMeta?: QuizSourceMeta | null;
  quizMd?: string;
  quizMode?: 'full' | 'step';
  currentStepIdx?: number;
  targetTotalPoints?: string;
  pointOverrides?: Record<string, number>;
  judgePresetId?: string;
  customTrueMark?: string;
  customFalseMark?: string;
  answers?: Record<string, string>;
  stepGrades?: Record<string, QuizGradeItem>;
  gradeResult?: {
    title: string;
    total_score: number;
    max_score: number;
    items: QuizGradeItem[];
    overall_evaluation: string;
  } | null;
  savedNotice?: string;
  consumedImportNonce?: number;
}

function quizDraftStorageKey(ownerKey: string): string {
  return storagePrefix(`logos_quiz_draft_v1_${ownerKey || 'guest'}`);
}

function loadQuizDraft(ownerKey: string): QuizDraftSnapshot | null {
  try {
    const raw = localStorage.getItem(quizDraftStorageKey(ownerKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function getConsumedImportNonce(ownerKey: string): number {
  try {
    return Number(sessionStorage.getItem(storagePrefix(`logos_quiz_import_nonce_${ownerKey || 'guest'}`)) || '0') || 0;
  } catch {
    return 0;
  }
}

function saveConsumedImportNonce(ownerKey: string, nonce: number) {
  try {
    sessionStorage.setItem(storagePrefix(`logos_quiz_import_nonce_${ownerKey || 'guest'}`), String(nonce));
  } catch {}
}

export const QuizWorkbenchPanel: React.FC<Props> = ({
  theme,
  initialMarkdown,
  initialImportNonce,
  docs,
  books,
  activeDoc,
  onLoadDocContent,
  onSaveQuizResultDoc,
  onSendToAssistant,
  teachingSession,
  onTeachingQuizGraded,
  onReturnToTeaching,
  allowArchivedTools = false,
  ownerKey = 'guest',
}) => {
  const dialog = useDialog();
  const initialDraft = useMemo(() => loadQuizDraft(ownerKey), [ownerKey]);
  const consumedImportNonceRef = useRef<number>(getConsumedImportNonce(ownerKey));
  const hasNewIncomingQuiz = Boolean(
    initialMarkdown && ((initialImportNonce || 0) > consumedImportNonceRef.current || !initialDraft?.quizMd),
  );

  const [modelRoute, setModelRoute] = useState<FeatureModelRoute>(() => ({}));
  const [selectedDocId, setSelectedDocId] = useState(() => (hasNewIncomingQuiz ? '' : initialDraft?.selectedDocId || ''));
  const [verifiedQuizDocs, setVerifiedQuizDocs] = useState<Record<string, boolean>>({});
  const [checkingQuizDocs, setCheckingQuizDocs] = useState(false);
  const [importedMeta, setImportedMeta] = useState<QuizSourceMeta | null>(() => (hasNewIncomingQuiz ? null : initialDraft?.importedMeta || null));
  const [quizMd, setQuizMd] = useState(() => (hasNewIncomingQuiz ? initialMarkdown || '' : initialDraft?.quizMd || initialMarkdown || ''));
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [showSpec, setShowSpec] = useState(false);
  const [quizMode, setQuizMode] = useState<'full' | 'step'>(() => (hasNewIncomingQuiz ? 'full' : initialDraft?.quizMode || 'full'));
  const [currentStepIdx, setCurrentStepIdx] = useState(() => (hasNewIncomingQuiz ? 0 : Number(initialDraft?.currentStepIdx || 0)));
  const [showPointsConfig, setShowPointsConfig] = useState(false);
  const [targetTotalPoints, setTargetTotalPoints] = useState<string>(() => (hasNewIncomingQuiz ? '' : initialDraft?.targetTotalPoints || ''));
  const [pointOverrides, setPointOverrides] = useState<Record<string, number>>(() => (hasNewIncomingQuiz ? {} : initialDraft?.pointOverrides || {}));
  const [judgePresetId, setJudgePresetId] = useState<string>(() => (hasNewIncomingQuiz ? 'check' : initialDraft?.judgePresetId || 'check'));
  const [customTrueMark, setCustomTrueMark] = useState<string>(() => (hasNewIncomingQuiz ? '✓' : initialDraft?.customTrueMark || '✓'));
  const [customFalseMark, setCustomFalseMark] = useState<string>(() => (hasNewIncomingQuiz ? '✗' : initialDraft?.customFalseMark || '✗'));
  const [answers, setAnswers] = useState<Record<string, string>>(() => (hasNewIncomingQuiz ? {} : initialDraft?.answers || {}));
  const [stepGrades, setStepGrades] = useState<Record<string, QuizGradeItem>>(() => (hasNewIncomingQuiz ? {} : initialDraft?.stepGrades || {}));
  const [gradingOneId, setGradingOneId] = useState('');
  const [grading, setGrading] = useState(false);
  const [mathImeQid, setMathImeQid] = useState<string | null>(null);
  const [mathImeSuppressOS, setMathImeSuppressOS] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 900,
  );
  const mathInputRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});
  const [savingResult, setSavingResult] = useState(false);
  const [savedNotice, setSavedNotice] = useState(() => (hasNewIncomingQuiz ? '' : initialDraft?.savedNotice || ''));
  const [gradeErr, setGradeErr] = useState('');
  const [gradeResult, setGradeResult] = useState<{
    title: string;
    total_score: number;
    max_score: number;
    items: QuizGradeItem[];
    overall_evaluation: string;
  } | null>(() => (hasNewIncomingQuiz ? null : initialDraft?.gradeResult || null));

  const prevOwnerKeyRef = useRef<string>(ownerKey);
  useEffect(() => {
    if (prevOwnerKeyRef.current === ownerKey) return;
    prevOwnerKeyRef.current = ownerKey;
    const saved = loadQuizDraft(ownerKey);
    if (saved) {
      consumedImportNonceRef.current = saved.consumedImportNonce || 0;
      setSelectedDocId(saved.selectedDocId || '');
      setImportedMeta(saved.importedMeta || null);
      setQuizMd(saved.quizMd || '');
      setQuizMode(saved.quizMode || 'full');
      setCurrentStepIdx(Number(saved.currentStepIdx || 0));
      setTargetTotalPoints(saved.targetTotalPoints || '');
      setPointOverrides(saved.pointOverrides || {});
      setJudgePresetId(saved.judgePresetId || 'check');
      setCustomTrueMark(saved.customTrueMark || '✓');
      setCustomFalseMark(saved.customFalseMark || '✗');
      setAnswers(saved.answers || {});
      setStepGrades(saved.stepGrades || {});
      setGradeResult(saved.gradeResult || null);
      setSavedNotice(saved.savedNotice || '');
    } else {
      consumedImportNonceRef.current = 0;
      setSelectedDocId('');
      setImportedMeta(null);
      setQuizMd('');
      setQuizMode('full');
      setCurrentStepIdx(0);
      setTargetTotalPoints('');
      setPointOverrides({});
      setJudgePresetId('check');
      setCustomTrueMark('✓');
      setCustomFalseMark('✗');
      setAnswers({});
      setStepGrades({});
      setGradeResult(null);
      setSavedNotice('');
    }
  }, [ownerKey]);

  useEffect(() => {
    if (!initialMarkdown) return;
    const incomingNonce = initialImportNonce || 0;
    if (incomingNonce <= consumedImportNonceRef.current && quizMd) {
      return;
    }
    consumedImportNonceRef.current = incomingNonce;
    saveConsumedImportNonce(ownerKey, incomingNonce);
    setQuizMd(initialMarkdown);
    setAnswers({});
    setStepGrades({});
    setPointOverrides({});
    setTargetTotalPoints('');
    setCurrentStepIdx(0);
    setGradeResult(null);
    setGradeErr('');
    setSavedNotice('');
    // Derive source metadata accurately; never attach an unrelated open KB doc!
    const parsedIncoming = parseQuizMarkdownClient(initialMarkdown);
    if (teachingSession?.quizTitle) {
      setImportedMeta({
        id: teachingSession.quizDocId || '',
        title: teachingSession.quizTitle,
        book_id: '',
        path: `${teachingSession.courseTitle} / ${teachingSession.quizTitle}`,
      });
    } else if (activeDoc && activeDoc.content && activeDoc.content.trim() === initialMarkdown.trim()) {
      setImportedMeta({
        id: activeDoc.id,
        title: activeDoc.title,
        book_id: activeDoc.book_id,
        group_name: activeDoc.group_name,
        path: activeDoc.path,
        storage: activeDoc.storage,
      });
    } else if (parsedIncoming.title) {
      setImportedMeta({
        title: parsedIncoming.title,
        book_id: '',
        path: parsedIncoming.title,
      });
    } else {
      setImportedMeta(null);
    }
    setSelectedDocId('');
  }, [initialMarkdown, initialImportNonce]);

  useEffect(() => {
    try {
      const snap: QuizDraftSnapshot = {
        selectedDocId,
        importedMeta,
        quizMd,
        quizMode,
        currentStepIdx,
        targetTotalPoints,
        pointOverrides,
        judgePresetId,
        customTrueMark,
        customFalseMark,
        answers,
        stepGrades,
        gradeResult,
        savedNotice,
        consumedImportNonce: consumedImportNonceRef.current,
      };
      localStorage.setItem(quizDraftStorageKey(ownerKey), JSON.stringify(snap));
    } catch {}
  }, [
    ownerKey,
    selectedDocId,
    importedMeta,
    quizMd,
    quizMode,
    currentStepIdx,
    targetTotalPoints,
    pointOverrides,
    judgePresetId,
    customTrueMark,
    customFalseMark,
    answers,
    stepGrades,
    gradeResult,
    savedNotice,
  ]);

  const parsed = useMemo(
    () =>
      quizMd
        ? parseQuizMarkdownClient(quizMd)
        : { title: '', total_points: 0, judge_true_label: '√', judge_false_label: '×', questions: [] },
    [quizMd],
  );
  const { tx } = useI18n();

  useEffect(() => {
    if (teachingSession?.mode === 'per_question') {
      setQuizMode('step');
    } else if (teachingSession?.mode === 'full_page') {
      setQuizMode('full');
    }
  }, [teachingSession?.courseId, teachingSession?.quizDocId, teachingSession?.quizTitle, teachingSession?.mode]);

  useEffect(() => {
    const t = (parsed.judge_true_label || '').trim();
    const f = (parsed.judge_false_label || '').trim();
    if (!t || !f) return;
    const pid = matchJudgePresetId(t, f);
    setJudgePresetId(pid);
    if (pid === 'custom') {
      setCustomTrueMark(t);
      setCustomFalseMark(f);
    }
  }, [parsed.judge_true_label, parsed.judge_false_label]);

  const activeJudgeMarks = useMemo(() => {
    if (judgePresetId === 'custom') {
      return {
        trueMark: customTrueMark.trim() || '√',
        falseMark: customFalseMark.trim() || '×',
      };
    }
    const found = JUDGE_MARKER_PRESETS.find((p) => p.id === judgePresetId) || JUDGE_MARKER_PRESETS[0];
    return { trueMark: found.trueMark, falseMark: found.falseMark };
  }, [judgePresetId, customTrueMark, customFalseMark]);

  const effectiveQuestions = useMemo(() => {
    return parsed.questions.map((q) => ({
      ...q,
      points: pointOverrides[q.id] && pointOverrides[q.id] > 0 ? pointOverrides[q.id] : q.points,
    }));
  }, [parsed.questions, pointOverrides]);

  const effectiveTotalPoints = useMemo(() => {
    return Math.round(effectiveQuestions.reduce((acc, q) => acc + q.points, 0) * 10) / 10;
  }, [effectiveQuestions]);

  useEffect(() => {
    if (effectiveTotalPoints > 0 && !targetTotalPoints) {
      setTargetTotalPoints(String(effectiveTotalPoints));
    }
  }, [effectiveTotalPoints]);

  const activeBooks = useMemo(() => (allowArchivedTools ? books : books.filter((b) => !b.archived)), [books, allowArchivedTools]);
  const activeDocs = useMemo(
    () => (allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books))),
    [docs, books, allowArchivedTools],
  );

  const docCheckKey = (d: DocSummary) => `${d.storage || 'local'}:${d.id}:${d.updated_at || ''}:${d.locked ? 'L' : 'O'}`;

  useEffect(() => {
    let cancelled = false;
    const pending = activeDocs.filter((d) => !d.locked && verifiedQuizDocs[docCheckKey(d)] === undefined);
    if (pending.length === 0) {
      setCheckingQuizDocs(false);
      return;
    }
    setCheckingQuizDocs(true);
    const run = async () => {
      const updates: Record<string, boolean> = {};
      const batchSize = 4;
      for (let i = 0; i < pending.length && !cancelled; i += batchSize) {
        const chunk = pending.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (d) => {
            try {
              const full = await onLoadDocContent(d);
              updates[docCheckKey(d)] = !!full && isConformantQuizDocument(full.content || '', full.title || d.title);
            } catch {
              updates[docCheckKey(d)] = false;
            }
          }),
        );
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setVerifiedQuizDocs((prev) => ({ ...prev, ...updates }));
      }
      if (!cancelled) setCheckingQuizDocs(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [activeDocs, onLoadDocContent]);

  const eligibleQuizDocs = useMemo(
    () => activeDocs.filter((d) => verifiedQuizDocs[docCheckKey(d)] === true),
    [activeDocs, verifiedQuizDocs],
  );

  const bookMap = useMemo(() => {
    const m = new Map<string, string>();
    activeBooks.forEach((b) => m.set(b.id, b.title));
    return m;
  }, [activeBooks]);

  const importFromSummary = async (summary: DocSummary) => {
    if (!allowArchivedTools && isDocEffectivelyArchived(summary, books)) {
      dialog.toast(tx('已归档的文档或书籍无法导入，请先解除归档', 'Archived document/book cannot be imported'), 'warn');
      return;
    }
    setLoadingDoc(true);
    setGradeErr('');
    setSavedNotice('');
    try {
      const full = await onLoadDocContent(summary);
      if (!full) {
        if (summary.locked) {
          dialog.toast(tx('该文档已设置密码锁定，请在解锁弹窗完成验证后重试导入', 'Document is locked; unlock first and retry'), 'info');
        } else {
          dialog.toast(tx('未能读取选中文档内容', 'Failed to read document'), 'error');
        }
        return;
      }
      if (!isConformantQuizDocument(full.content || '', full.title || summary.title)) {
        dialog.toast(tx('当前文档不符合测验格式规范，请点击「格式规范」查看要求或由助手生成标准测验文档', 'Document does not match quiz format spec'), 'warn');
        setSelectedDocId('');
        return;
      }
      setVerifiedQuizDocs((prev) => ({ ...prev, [docCheckKey(summary)]: true }));
      setSelectedDocId(full.id);
      setImportedMeta({
        id: full.id,
        title: full.title,
        book_id: full.book_id,
        group_name: full.group_name,
        path: full.path,
        storage: full.storage,
      });
      setQuizMd(full.content || '');
      setAnswers({});
      setStepGrades({});
      setPointOverrides({});
      setTargetTotalPoints('');
      setCurrentStepIdx(0);
      setGradeResult(null);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleSelectChange = async (docId: string) => {
    setSelectedDocId(docId);
    if (!docId) return;
    const summary = activeDocs.find((d) => d.id === docId);
    if (summary) await importFromSummary(summary);
  };

  const toggleMulti = (qId: string, optKey: string) => {
    const cur = (answers[qId] || '').split(',').map((s) => s.trim()).filter(Boolean);
    const exists = cur.includes(optKey);
    const next = exists ? cur.filter((k) => k !== optKey) : [...cur, optKey].sort();
    setAnswers((prev) => ({ ...prev, [qId]: next.join(',') }));
  };

  const buildPointPayload = () => {
    const ov: Record<string, number> = {};
    effectiveQuestions.forEach((q) => {
      ov[q.id] = q.points;
    });
    return ov;
  };

  const scalePointsToTotal = (equalMode: boolean) => {
    const target = Number(targetTotalPoints) || effectiveTotalPoints || 100;
    if (target <= 0 || effectiveQuestions.length === 0) return;
    const next: Record<string, number> = {};
    if (equalMode) {
      const per = Math.round((target / effectiveQuestions.length) * 10) / 10;
      let run = 0;
      effectiveQuestions.forEach((q, idx) => {
        if (idx === effectiveQuestions.length - 1) {
          next[q.id] = Math.max(0.5, Math.round((target - run) * 10) / 10);
        } else {
          next[q.id] = Math.max(0.5, per);
          run += next[q.id];
        }
      });
    } else {
      const curSum = effectiveQuestions.reduce((acc, q) => acc + q.points, 0) || effectiveQuestions.length;
      const ratio = target / curSum;
      let run = 0;
      effectiveQuestions.forEach((q, idx) => {
        if (idx === effectiveQuestions.length - 1) {
          next[q.id] = Math.max(0.5, Math.round((target - run) * 10) / 10);
        } else {
          next[q.id] = Math.max(0.5, Math.round(q.points * ratio * 10) / 10);
          run += next[q.id];
        }
      });
    }
    setPointOverrides(next);
    dialog.toast(tx('已重新调配各题分值，当前总分 {{total}} 分', 'Rescaled points to {{total}} total', { total: target }), 'success');
  };

  const handleGrade = async () => {
    setGrading(true);
    setGradeErr('');
    setSavedNotice('');
    const taskId = taskStatus.start({ title: tx('AI 测验评阅', 'AI Quiz Grading'), detail: tx('正在批改 {{count}} 道题目…', 'Grading {{count}} question(s)...', { count: effectiveQuestions.length }) });
    try {
      const hasModelOv = Boolean(modelRoute.profile_id || modelRoute.model || modelRoute.thinking_level);
      const res = await api.executeTool('quiz_engine', {
        mode: 'grade',
        markdown_content: quizMd,
        answers,
        judge_true_label: activeJudgeMarks.trueMark,
        judge_false_label: activeJudgeMarks.falseMark,
        total_points: effectiveTotalPoints,
        point_overrides: buildPointPayload(),
        ...(hasModelOv ? { llm: modelRoute } : {}),
      });
      if (res.data) {
        const items = (res.data.items || []) as QuizGradeItem[];
        setGradeResult({
          title: res.data.title || parsed.title || importedMeta?.title || '测验',
          total_score: Number(res.data.total_score || 0),
          max_score: Number(res.data.max_score || 0),
          items,
          overall_evaluation: String(res.data.overall_evaluation || ''),
        });
        const nextStep: Record<string, QuizGradeItem> = {};
        items.forEach((it) => { nextStep[it.id] = it; });
        setStepGrades(nextStep);

        if (teachingSession && onTeachingQuizGraded) {
          const totalScoreNum = Number(res.data.total_score || 0);
          const maxScoreNum = Number(res.data.max_score || 0);
          const pct = maxScoreNum > 0 ? Math.round((totalScoreNum / maxScoreNum) * 1000) / 10 : 0;
          let correctCnt = 0;
          let wrongCnt = 0;
          let manualCnt = 0;
          const cbItems = effectiveQuestions.map((q) => {
            const g = nextStep[q.id];
            if (!g) {
              manualCnt++;
            } else if (g.verdict === 'correct') {
              correctCnt++;
            } else {
              wrongCnt++;
            }
            return {
              index: q.index,
              type: q.type_label || q.type || '题目',
              prompt: q.prompt,
              user_answer: (answers[q.id] || '').trim(),
              expected_answer: g?.ref_answer || q.answer || '',
              is_correct: g?.verdict === 'correct' ? true : g?.verdict === 'wrong' || g?.verdict === 'partial' ? false : undefined,
              earned_score: g?.score || 0,
              max_score: g?.max_score || q.points,
              analysis: g?.ai_feedback || g?.explanation || q.explanation || '',
            };
          });
          const summaryLines = cbItems.map((it) => {
            const verdict = it.is_correct === true ? '正确' : it.is_correct === false ? '错误' : '待评';
            return `- 第${it.index}题 [${it.type}] ${verdict} (${it.earned_score}/${it.max_score}分)：${it.prompt}\n  学生作答：${it.user_answer || '（未作答）'} | 参考答案：${it.expected_answer}`;
          });
          await onTeachingQuizGraded(
            {
              lesson_id: teachingSession.lessonId || '',
              quiz_doc_id: teachingSession.quizDocId || importedMeta?.id || '',
              quiz_title: res.data.title || teachingSession.quizTitle || parsed.title || '随堂测验',
              quiz_mode: quizMode === 'step' ? 'per_question' : 'full_page',
              earned_score: totalScoreNum,
              total_score: maxScoreNum,
              percent: pct,
              correct_count: correctCnt,
              wrong_count: wrongCnt,
              manual_count: manualCnt,
              total_questions: effectiveQuestions.length,
              items: cbItems,
              summary_md: summaryLines.join('\n'),
            },
            teachingSession,
          );
        }
      }
      taskStatus.finish(taskId, '测验批改完成');
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || '批改失败');
      setGradeErr(e.message || '批改失败');
    } finally {
      setGrading(false);
    }
  };

  const handleGradeOne = async (q: QuizQuestion) => {
    setGradingOneId(q.id);
    setGradeErr('');
    const taskId = taskStatus.start({ title: 'AI 单题评阅', detail: `正在批改第 ${q.index} 题…` });
    try {
      const hasModelOv = Boolean(modelRoute.profile_id || modelRoute.model || modelRoute.thinking_level);
      const res = await api.executeTool('quiz_engine', {
        mode: 'grade_one',
        markdown_content: quizMd,
        question_id: q.id,
        answers: { [q.id]: answers[q.id] || '' },
        judge_true_label: activeJudgeMarks.trueMark,
        judge_false_label: activeJudgeMarks.falseMark,
        total_points: effectiveTotalPoints,
        point_overrides: buildPointPayload(),
        ...(hasModelOv ? { llm: modelRoute } : {}),
      });
      const graded = res.data?.item as QuizGradeItem | undefined;
      if (graded) {
        setStepGrades((prev) => ({ ...prev, [q.id]: graded }));
      }
      taskStatus.finish(taskId, tx('第 {{idx}} 题批改完成', 'Graded question #{{idx}}', { idx: q.index }));
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('单题批改失败', 'Question grading failed'));
      setGradeErr(e.message || tx('单题批改失败', 'Question grading failed'));
    } finally {
      setGradingOneId('');
    }
  };

  const buildResultMarkdown = (): { resultTitle: string; md: string; source: QuizSourceMeta } => {
    const baseSource: QuizSourceMeta = importedMeta || (activeDoc
      ? {
          id: activeDoc.id,
          title: activeDoc.title,
          book_id: activeDoc.book_id,
          group_name: activeDoc.group_name,
          path: activeDoc.path,
          storage: activeDoc.storage,
        }
      : {
          title: gradeResult?.title || parsed.title || '测验试题',
          book_id: '',
          group_name: '',
          path: '',
          storage: 'local',
        });

    const cleanBaseName = (baseSource.title || '测验').replace(/\.md$/i, '');
    const today = localDateStamp();
    const resultTitle = `${cleanBaseName}-测试结果-${today}`;
    const itemByQ = new Map<string, QuizGradeItem>();
    gradeResult?.items.forEach((it) => itemByQ.set(it.id, it));

    const rate =
      gradeResult && gradeResult.max_score > 0
        ? ((gradeResult.total_score / gradeResult.max_score) * 100).toFixed(1)
        : '0.0';

    const lines: string[] = [
      `# ${resultTitle}`,
      '',
      `- **原测验文档**：${cleanBaseName}`,
      `- **测验模式**：${quizMode === 'step' ? '分题实时测验' : '全页集中测验'}`,
      `- **测试时间**：${formatChinaDateTime(undefined, { hour12: false })}`,
      `- **最终得分**：**${gradeResult?.total_score.toFixed(1)} / ${gradeResult?.max_score.toFixed(1)}**（得分率 ${rate}%）`,
      '',
    ];

    if (gradeResult?.overall_evaluation) {
      lines.push('## AI 综合评价', '', gradeResult.overall_evaluation.trim(), '');
    }

    lines.push('## 逐题作答记录与解析', '');
    effectiveQuestions.forEach((q) => {
      const g = itemByQ.get(q.id);
      const verdictText = !g
        ? '未判分'
        : g.verdict === 'correct'
          ? '正确'
          : g.verdict === 'partial'
            ? '部分正确'
            : '待改进';
      const userAns = (answers[q.id] || '').trim() || '（未作答）';
      lines.push(`### 第 ${q.index} 题 · [${q.type_label}] · ${verdictText}（${g ? `${g.score.toFixed(1)}/${g.max_score}` : `${q.points}分`}）`);
      lines.push('');
      lines.push(q.prompt);
      if (q.left_items && q.left_items.length > 0) {
        lines.push('');
        q.left_items.forEach((li) => lines.push(`- ${li.key}. ${li.text}`));
      }
      if (q.right_items && q.right_items.length > 0) {
        q.right_items.forEach((ri) => lines.push(`- ${ri.key}. ${ri.text}`));
      }
      if (q.options && q.options.length > 0) {
        lines.push('');
        q.options.forEach((opt) => lines.push(`- ${opt.key}. ${opt.text}`));
      }
      lines.push('');
      lines.push(`- **你的作答**：${userAns}`);
      lines.push(`- **参考答案**：${g?.ref_answer || q.answer || '详见解析'}`);
      if (g?.ai_feedback) {
        lines.push(`- **AI 评分点评**：${g.ai_feedback}`);
      }
      if (g?.explanation || q.explanation) {
        lines.push(`- **详细解析**：${g?.explanation || q.explanation}`);
      }
      lines.push('');
    });

    return { resultTitle, md: lines.join('\n'), source: baseSource };
  };

  const handleSaveResultDoc = async () => {
    if (!gradeResult) return;
    setSavingResult(true);
    try {
      const { resultTitle, md, source } = buildResultMarkdown();
      await onSaveQuizResultDoc(source, resultTitle, md);
      setSavedNotice(tx('已保存至同目录：《{{title}}》', 'Saved to same folder: "{{title}}"', { title: resultTitle }));
      dialog.toast(tx('测试结果已保存到同目录：《{{title}}》', 'Quiz results saved: "{{title}}"', { title: resultTitle }), 'success');
    } catch (e: any) {
      dialog.toast(e.message || tx('保存测试结果失败', 'Failed to save quiz results'), 'error');
    } finally {
      setSavingResult(false);
    }
  };

  const itemByQ = new Map<string, QuizGradeItem>();
  Object.values(stepGrades).forEach((it) => itemByQ.set(it.id, it));
  gradeResult?.items.forEach((it) => itemByQ.set(it.id, it));

  const liveStepSummary = useMemo(() => {
    const vals = Object.values(stepGrades);
    const earned = vals.reduce((s, x) => s + x.score, 0);
    return {
      gradedCount: vals.length,
      earned: Math.round(earned * 10) / 10,
    };
  }, [stepGrades]);

  const targetLocationDesc = useMemo(() => {
    const cloudTxt = tx('云端', 'Cloud');
    const localTxt = tx('本地', 'Local');
    if (!importedMeta) return activeDoc ? tx('当前目录（{{storage}}）', 'Current folder ({{storage}})', { storage: activeDoc.storage === 'cloud' ? cloudTxt : localTxt }) : tx('本地根目录', 'Local Root');
    const bName = importedMeta.book_id ? bookMap.get(importedMeta.book_id) || tx('所属书籍', 'Book') : tx('根目录', 'Root');
    const gPart = importedMeta.group_name ? ` / ${importedMeta.group_name}` : '';
    return `${importedMeta.storage === 'cloud' ? cloudTxt : localTxt} · ${bName}${gPart}`;
  }, [importedMeta, activeDoc, bookMap, tx]);

  const visibleQuestions = useMemo(() => {
    if (quizMode === 'step' && effectiveQuestions.length > 0) {
      const safeIdx = Math.min(Math.max(0, currentStepIdx), effectiveQuestions.length - 1);
      return [effectiveQuestions[safeIdx]];
    }
    return effectiveQuestions;
  }, [quizMode, effectiveQuestions, currentStepIdx]);

  return (
    <>
      {teachingSession && (
        <div
          className="msg-bubble"
          style={{
            alignSelf: 'stretch',
            borderColor: 'var(--accent)',
            background: 'var(--accent-dim)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '8px 12px',
          }}
        >
          <span style={{ fontSize: 12.5 }}>
            {tx('正在作答来自 1对1 教学课程《', 'Taking quiz for 1-on-1 course "')}<strong>{teachingSession.courseTitle}</strong>
            {teachingSession.lessonTitle ? ` · ${teachingSession.lessonTitle}` : ''}
            {tx('》的随堂测验，交卷批改后将自动回传结果并由 AI 导师流式逐题诊断。', '". Results will be sent back to your AI tutor upon submission.')}
          </span>
          {onReturnToTeaching && (
            <button type="button" className="btn btn-sm" onClick={onReturnToTeaching}>
              <ChevronLeft size={13} /> {tx('返回 1对1 课堂', 'Back to Teaching')}
            </button>
          )}
        </div>
      )}
      <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', flex: '1 1 280px' }}>
            <ClipboardCheck size={16} color="var(--accent)" />
            <CustomSelect
              className="select"
              style={{ flex: '1 1 210px', maxWidth: 340 }}
              sheetTitle={tx('导入知识库测验文档', 'Import Quiz from Library')}
              value={selectedDocId}
              disabled={loadingDoc}
              onChange={(e) => void handleSelectChange(e.target.value)}
            >
              <option value="">
                {checkingQuizDocs && eligibleQuizDocs.length === 0
                  ? tx('正在筛选符合测验规范的文档...', 'Scanning quiz documents...')
                  : eligibleQuizDocs.length === 0
                  ? tx('暂无符合测验格式规范的文档...', 'No matching quiz documents found...')
                  : tx('选择知识库测验文档导入 ({{count}})...', 'Select quiz document ({{count}})...', { count: eligibleQuizDocs.length })}
              </option>
              {eligibleQuizDocs.map((d) => {
                const b = d.book_id ? bookMap.get(d.book_id) : '';
                const scope = d.storage === 'cloud' ? tx('云端', 'Cloud') : tx('本地', 'Local');
                const prefix = b ? `${b}${d.group_name ? `/${d.group_name}` : ''} · ` : '';
                return (
                  <option key={d.id} value={d.id}>
                    [{scope}] {prefix}
                    {d.title}
                  </option>
                );
              })}
            </CustomSelect>
            {activeDoc && (allowArchivedTools || !isDocEffectivelyArchived(activeDoc, books)) && (
              <button className="btn btn-sm" disabled={loadingDoc} onClick={() => void importFromSummary(activeDoc)}>
                <FileText size={13} /> {tx('导入当前文档', 'Import Current')}
              </button>
            )}
            <button
              className="btn btn-sm"
              onClick={() =>
                onSendToAssistant(
                  `请在知识库中帮我创建一份符合测验格式规范的 Markdown+LaTeX 测验文档（顶部标注 \`> 总分: 100\` 与 \`> 判断标志: ${activeJudgeMarks.trueMark}/${activeJudgeMarks.falseMark}\`，题型可涵盖 \`[单选 · 10分]\`、\`[多选]\`、\`[判断 · 10分]\`（使用 ${activeJudgeMarks.trueMark} 与 ${activeJudgeMarks.falseMark} 作为答案）、\`[填空]\`、\`[连线]\`（多对多 \`L1->R1,R2\`）、\`[M选N]\`、\`[排序]\`、\`[论述]\`，附 \`> 答案:\` 与 \`> 解析:\`）。`,
                )
              }
            >
              <Sparkles size={13} /> {tx('AI 出题', 'AI Generate Quiz')}
            </button>
            <CustomSelect
              className="select"
              style={{ width: 'auto', minWidth: 126, fontSize: 12.5, padding: '4px 8px' }}
              sheetTitle={tx('判断题判断标志', 'True/False Labels')}
              value={judgePresetId}
              onChange={(e) => setJudgePresetId(e.target.value)}
              title={tx('自定义判断题判断标志', 'Customize True/False labels')}
              aria-label={tx('判断题判断标志', 'True/False Labels')}
            >
              {JUDGE_MARKER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {tx('判断：{{label}}', 'Judge: {{label}}', { label: tx(p.label) })}
                </option>
              ))}
              <option value="custom">{tx('判断：自定义', 'Judge: Custom')}</option>
            </CustomSelect>
            {judgePresetId === 'custom' && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <input
                  className="input mono"
                  style={{ width: 58, padding: '4px 6px', fontSize: 12, textAlign: 'center' }}
                  value={customTrueMark}
                  maxLength={12}
                  onChange={(e) => setCustomTrueMark(e.target.value)}
                  placeholder={tx('真(✓)', 'True')}
                  title={tx('“正确/真”自定义标志', 'Custom True label')}
                />
                <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>/</span>
                <input
                  className="input mono"
                  style={{ width: 58, padding: '4px 6px', fontSize: 12, textAlign: 'center' }}
                  value={customFalseMark}
                  maxLength={12}
                  onChange={(e) => setCustomFalseMark(e.target.value)}
                  placeholder={tx('假(✗)', 'False')}
                  title={tx('“错误/假”自定义标志', 'Custom False label')}
                />
              </div>
            )}
            <button className="btn btn-sm btn-ghost" onClick={() => setShowSpec((v) => !v)}>
              <HelpCircle size={13} /> {tx('格式规范', 'Format Spec')}
            </button>
          </div>

          {effectiveQuestions.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <ModelRoutePicker
                compact
                ownerKey={ownerKey}
                featureKey="quiz"
                value={modelRoute}
                onChange={setModelRoute}
              />
              <div className="segmented-tabs" style={{ display: 'inline-flex', background: 'var(--bg-elevated)', padding: 2, borderRadius: 8, border: '1px solid var(--border)' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${quizMode === 'full' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setQuizMode('full')}
                >
                  {tx('全页测验', 'Full Page')}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${quizMode === 'step' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setQuizMode('step')}
                >
                  {tx('分题测验', 'Step-by-Step')}
                </button>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${showPointsConfig ? 'btn-primary' : ''}`}
                onClick={() => setShowPointsConfig((v) => !v)}
              >
                <SlidersHorizontal size={13} /> {tx('分数调配 ({{pts}}分)', 'Points ({{pts}})', { pts: effectiveTotalPoints })}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setAnswers({});
                  setStepGrades({});
                  setGradeResult(null);
                  setGradeErr('');
                  setSavedNotice('');
                  setCurrentStepIdx(0);
                }}
              >
                <RotateCcw size={13} /> {tx('重做', 'Reset')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={async () => {
                  const ok = await dialog.confirm({
                    title: tx('清空当前测验页面', 'Clear Quiz Page'),
                    message: tx('确定清空当前导入的试卷、已作答内容和批改结果吗？不会删除知识库原文档。', 'Clear the loaded quiz, answers, and grading results from this page? Source documents in your KB will not be deleted.'),
                    confirmText: tx('清空页面', 'Clear'),
                    danger: true,
                  });
                  if (!ok) return;
                  setSelectedDocId('');
                  setImportedMeta(null);
                  setQuizMd('');
                  setCurrentStepIdx(0);
                  setTargetTotalPoints('');
                  setPointOverrides({});
                  setAnswers({});
                  setStepGrades({});
                  setGradeResult(null);
                  setGradeErr('');
                  setSavedNotice('');
                  try {
                    localStorage.removeItem(quizDraftStorageKey(ownerKey));
                  } catch {}
                }}
              >
                <Trash2 size={13} /> {tx('清空', 'Clear')}
              </button>
              <button type="button" className="btn btn-sm btn-primary" disabled={grading} onClick={() => void handleGrade()}>
                <Play size={13} />{' '}
                {grading
                  ? tx('批改评阅中...', 'Grading...')
                  : quizMode === 'step'
                    ? tx('汇总整卷总结', 'Summarize Quiz')
                    : tx('提交交卷 ({{count}} 题)', 'Submit ({{count}} Qs)', { count: effectiveQuestions.length })}
              </button>
            </div>
          )}
        </div>

        {showPointsConfig && effectiveQuestions.length > 0 && (
          <div
            style={{
              padding: 10,
              borderRadius: 9,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>{tx('试卷总分调配', 'Total Score Allocation')}</span>
              <input
                type="number"
                min={1}
                step={1}
                className="input mono"
                style={{ width: 92, padding: '4px 8px' }}
                value={targetTotalPoints}
                onChange={(e) => setTargetTotalPoints(e.target.value)}
                placeholder="100"
              />
              <button type="button" className="btn btn-sm" onClick={() => scalePointsToTotal(false)}>
                {tx('按权重缩放到总分', 'Scale Proportionally')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => scalePointsToTotal(true)}>
                {tx('全部题目均分', 'Distribute Equally')}
              </button>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                {tx('当前合计：', 'Current total: ')}<strong>{effectiveTotalPoints}</strong> {tx('分', 'pts')}
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {effectiveQuestions.map((q) => (
                <label
                  key={q.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 7px',
                    borderRadius: 7,
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    fontSize: 12,
                  }}
                >
                  <span>#{q.index}</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={q.points}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (v > 0) setPointOverrides((prev) => ({ ...prev, [q.id]: v }));
                    }}
                    style={{ width: 50, background: 'transparent', border: 'none', color: 'var(--accent)', fontWeight: 600, textAlign: 'right' }}
                  />
                  <span>{tx('分', 'pts')}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {(importedMeta || effectiveQuestions.length > 0) && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>
              {importedMeta
                ? `${tx('已导入试题：', 'Imported: ')}`
                : `${tx('当前试卷：', 'Current quiz: ')}`}
              <strong style={{ color: 'var(--text)' }}>{importedMeta?.title || parsed.title || tx('未命名试卷', 'Untitled Quiz')}</strong> · {tx('{{q}} 道题目 · 总分 {{pts}} 分', '{{q}} questions · {{pts}} pts', { q: effectiveQuestions.length, pts: effectiveTotalPoints })}
            </span>
            {importedMeta && <span>{tx('结果保存目录：{{loc}}', 'Save location: {{loc}}', { loc: targetLocationDesc })}</span>}
          </div>
        )}

        {quizMode === 'step' && effectiveQuestions.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingTop: 4, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {effectiveQuestions.map((q, idx) => {
                const g = itemByQ.get(q.id);
                const answered = Boolean((answers[q.id] || '').trim());
                const isCur = idx === currentStepIdx;
                let bg = 'transparent';
                let border = isCur ? 'var(--accent)' : 'var(--border)';
                let color = 'var(--text)';
                if (g?.verdict === 'correct') {
                  bg = 'var(--ok-dim)';
                  border = 'var(--ok)';
                  color = 'var(--ok)';
                } else if (g?.verdict === 'partial') {
                  bg = 'var(--accent-dim)';
                  border = 'var(--accent)';
                  color = 'var(--accent)';
                } else if (g?.verdict === 'wrong') {
                  bg = 'var(--danger-dim)';
                  border = 'var(--danger)';
                  color = 'var(--danger)';
                } else if (answered) {
                  bg = 'var(--accent-dim)';
                }
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentStepIdx(idx)}
                    style={{
                      minWidth: 28,
                      height: 28,
                      padding: '0 7px',
                      borderRadius: 7,
                      border: `1.5px solid ${border}`,
                      background: isCur && !g ? 'var(--accent)' : bg,
                      color: isCur && !g ? '#fff' : color,
                      fontWeight: 600,
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    {q.index}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              {tx('分题进度：', 'Progress: ')}<strong style={{ color: 'var(--accent)' }}>{liveStepSummary.gradedCount}/{effectiveQuestions.length}</strong> {tx('已判分 · 已得', 'graded · Earned')}{' '}
              <strong style={{ color: 'var(--ok)' }}>{liveStepSummary.earned.toFixed(1)}</strong> / {effectiveTotalPoints} {tx('分', 'pts')}
            </div>
          </div>
        )}

        {showSpec && (
          <div
            style={{
              padding: 10,
              borderRadius: 8,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              fontSize: 12,
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{tx('知识库测验文档格式规范（支持 8 类题型、自定义分值与总分）', 'Quiz Markdown Format Spec (8 question types & custom scoring)')}</div>
            <pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 11.5 }}>{`# 测验标题
> 总分: 100
> 判断标志: √ / ×    （可选 T/F、Y/N、对/错、正确/错误、True/False 或任意自定义符号）

## 1. [单选 · 10分] 题干支持 $LaTeX$ 公式
- A. 选项一
- B. 选项二
> 答案: B

## 2. [判断 · 10分] 线性定常系统的频率特性与初始状态无关。
> 答案: √

## 3. [连线 · 15分] 支持一对多/多对一连线
- L1. 左项一
- L2. 左项二
- R1. 右项甲
- R2. 右项乙
> 答案: L1->R1,R2; L2->R2

## 4. [M选N · 20分] 依次选出 [1] 与 [2]
- A. 候选1   - B. 候选2   - C. 候选3   - D. 候选4   - E. 候选5
> 答案: C, E

## 5. [排序 · 15分] 按正确流程排序
- A. 步骤甲   - B. 步骤乙   - C. 步骤丙
> 答案: B, A, C`}</pre>
          </div>
        )}
      </div>

      {gradeErr && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{gradeErr}</div>}

      {gradeResult && (
        <div
          className="msg-bubble"
          style={{
            alignSelf: 'stretch',
            borderColor: 'var(--accent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <strong>{tx('《{{title}}》测验结果', '"{{title}}" Quiz Results', { title: gradeResult.title })}</strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {tx('目标位置：', 'Target: ')}{targetLocationDesc} · {tx('文件名：', 'File: ')}{((importedMeta?.title || gradeResult.title).replace(/\.md$/i, ''))}-{tx('测试结果', 'Results')}-{localDateStamp()}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)' }}>
                {gradeResult.total_score.toFixed(1)} / {gradeResult.max_score.toFixed(1)} {tx('分', 'pts')}
              </div>
              <button className="btn btn-sm btn-primary" disabled={savingResult} onClick={() => void handleSaveResultDoc()}>
                <FolderOutput size={13} /> {savingResult ? tx('保存中...', 'Saving...') : tx('保存测试结果到同目录', 'Save Results to Folder')}
              </button>
            </div>
          </div>

          {gradeResult.overall_evaluation && (
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                fontSize: 13,
                lineHeight: 1.65,
              }}
            >
              <strong style={{ color: 'var(--accent)' }}>{tx('AI 综合评价：', 'AI Overall Evaluation:')}</strong>
              <div style={{ marginTop: 4 }}>
                <MarkdownLatexView content={gradeResult.overall_evaluation} theme={theme} />
              </div>
            </div>
          )}

          {savedNotice && <div style={{ fontSize: 12.5, color: 'var(--ok)' }}>{savedNotice}</div>}
        </div>
      )}

      {!quizMd ? (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', color: 'var(--text-muted)', textAlign: 'center', padding: '32px 16px' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>{tx('从知识库导入测验文档开始作答', 'Import a Quiz Document from Library to Begin')}</div>
          <div style={{ fontSize: 13 }}>
            {tx('支持全页测验与分题实时测验，涵盖单选、多选、判断、填空、连线（非强制1对1）、M选N、排序与论述题，并支持自由调配题分与总分。', 'Supports full-page and step-by-step quizzes across 8 question types with custom point allocation.')}
          </div>
        </div>
      ) : effectiveQuestions.length === 0 ? (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', color: 'var(--danger)' }}>
          {tx('当前导入文档未识别出符合规范的题目。可点击上方「格式规范」确认题号（如 `## 1. [单选] ...`）与 `> 答案:` 写法。', 'No valid quiz questions found. Check Format Spec for heading & answer syntax.')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visibleQuestions.map((q) => {
            const graded = itemByQ.get(q.id);
            const val = answers[q.id] || '';
            return (
              <div key={q.id} className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="badge">{q.type_label}</span>
                    <strong>{tx('第 {{idx}} 题', 'Question {{idx}}', { idx: q.index })}</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>({q.points} {tx('分', 'pts')})</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {graded && (
                      <span
                        className={`badge ${
                          graded.verdict === 'correct' ? 'badge-ok' : graded.verdict === 'partial' ? '' : 'badge-danger'
                        }`}
                      >
                        {graded.verdict === 'correct' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        &nbsp;{graded.verdict === 'correct' ? tx('正确', 'Correct') : graded.verdict === 'partial' ? tx('部分正确', 'Partial') : tx('待改进', 'Needs Work')} ·{' '}
                        {graded.score.toFixed(1)}/{graded.max_score}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <MarkdownLatexView content={q.prompt} theme={theme} />
                </div>

                {q.type === 'single' && q.options && q.options.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {q.options.map((opt) => (
                      <label
                        key={opt.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: `1px solid ${val === opt.key ? 'var(--accent)' : 'var(--border)'}`,
                          background: val === opt.key ? 'var(--accent-dim)' : 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="radio"
                          name={`quiz_${q.id}`}
                          checked={val === opt.key}
                          onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt.key }))}
                        />
                        <strong style={{ minWidth: 18 }}>{opt.key}.</strong>
                        <div style={{ flex: 1 }}>
                          <MarkdownLatexView content={opt.text} theme={theme} />
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'judge' && (() => {
                  const tMark = activeJudgeMarks.trueMark;
                  const fMark = activeJudgeMarks.falseMark;
                  const pol = normalizeJudgePolarityClient(val, tMark, fMark, q.options);
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                      {[
                        { polarity: 'true' as const, mark: tMark, sub: '正确 / True' },
                        { polarity: 'false' as const, mark: fMark, sub: '错误 / False' },
                      ].map((choice) => {
                        const selected = pol === choice.polarity;
                        const redundantSub = ['正确', '错误', '对', '错', '是', '否', 'true', 'false'].includes(
                          choice.mark.toLowerCase(),
                        );
                        return (
                          <button
                            key={choice.polarity}
                            type="button"
                            onClick={() => setAnswers((p) => ({ ...p, [q.id]: choice.mark }))}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 10,
                              padding: '10px 14px',
                              borderRadius: 10,
                              border: `1.5px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                              background: selected ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                              color: selected ? 'var(--accent)' : 'var(--text)',
                              fontWeight: 600,
                              fontSize: 15,
                              cursor: 'pointer',
                              transition: 'border-color 0.15s ease, background 0.15s ease',
                            }}
                          >
                            <span style={{ fontSize: 17, fontWeight: 700 }}>{choice.mark}</span>
                            {!redundantSub && (
                              <span style={{ fontSize: 12, color: selected ? 'var(--accent)' : 'var(--text-muted)', fontWeight: 500 }}>
                                {choice.polarity === 'true' ? tx('正确', 'True') : tx('错误', 'False')}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}

                {q.type === 'multiple' && q.options && q.options.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {q.options.map((opt) => {
                      const checked = val.split(',').includes(opt.key);
                      return (
                        <label
                          key={opt.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 10px',
                            borderRadius: 8,
                            border: `1px solid ${checked ? 'var(--accent)' : 'var(--border)'}`,
                            background: checked ? 'var(--accent-dim)' : 'transparent',
                            cursor: 'pointer',
                          }}
                        >
                          <input type="checkbox" checked={checked} onChange={() => toggleMulti(q.id, opt.key)} />
                          <strong style={{ minWidth: 18 }}>{opt.key}.</strong>
                          <div style={{ flex: 1 }}>
                            <MarkdownLatexView content={opt.text} theme={theme} />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'matching' && (q.left_items?.length || 0) > 0 && (q.right_items?.length || 0) > 0 && (
                  <MatchingQuestionBoard
                    questionId={q.id}
                    leftItems={q.left_items || []}
                    rightItems={q.right_items || []}
                    value={val}
                    theme={theme}
                    onChange={(nextVal) => setAnswers((p) => ({ ...p, [q.id]: nextVal }))}
                  />
                )}

                {q.type === 'm_choose_n' && (q.options?.length || 0) > 0 && (
                  <MChooseNBoard
                    options={q.options || []}
                    slotCount={q.slot_count || 2}
                    slots={q.slots || []}
                    value={val}
                    theme={theme}
                    onChange={(nextVal) => setAnswers((p) => ({ ...p, [q.id]: nextVal }))}
                  />
                )}

                {q.type === 'ordering' && (q.options?.length || 0) > 0 && (
                  <OrderingQuestionBoard
                    options={q.options || []}
                    value={val}
                    theme={theme}
                    onChange={(nextVal) => setAnswers((p) => ({ ...p, [q.id]: nextVal }))}
                  />
                )}

                {q.type === 'blank' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        ref={(el) => {
                          mathInputRefs.current[q.id] = el;
                        }}
                        className="input mono"
                        style={{ flex: 1, minWidth: 0 }}
                        inputMode={mathImeQid === q.id && mathImeSuppressOS ? 'none' : 'text'}
                        value={val}
                        onFocus={() => {
                          if (mathImeQid && mathImeQid !== q.id) {
                            setMathImeQid(q.id);
                          }
                        }}
                        onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                        placeholder={tx('请输入填空答案（可点右侧数学键盘输公式与符号）', 'Enter answer (tap Σ math IME for formulas & symbols)')}
                      />
                      <button
                        type="button"
                        className={`btn btn-sm ${mathImeQid === q.id ? 'btn-primary' : ''}`}
                        style={{ flexShrink: 0 }}
                        title={tx('打开/收起数学公式专用输入法', 'Toggle dedicated math formula keyboard')}
                        onClick={() => {
                          setMathImeQid((prev) => {
                            const next = prev === q.id ? null : q.id;
                            if (next) {
                              window.setTimeout(() => mathInputRefs.current[q.id]?.focus({ preventScroll: true }), 20);
                            }
                            return next;
                          });
                        }}
                      >
                        Σ {tx('公式', 'Math')}
                      </button>
                    </div>
                    {mathImeQid === q.id && (
                      <MathFormulaKeyboard
                        open
                        compact
                        value={val}
                        onChange={(nextVal) => setAnswers((p) => ({ ...p, [q.id]: nextVal }))}
                        targetElement={mathInputRefs.current[q.id] || null}
                        defaultOutputMode="latex"
                        allowMultiline={false}
                        suppressSystemKeyboard={mathImeSuppressOS}
                        onToggleSuppressSystemKeyboard={() => setMathImeSuppressOS((v) => !v)}
                        onClose={() => setMathImeQid(null)}
                      />
                    )}
                  </div>
                )}

                {q.type === 'essay' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {tx('支持 Markdown + LaTeX 公式输入', 'Supports Markdown + LaTeX formulas')}
                      </span>
                      <button
                        type="button"
                        className={`btn btn-xs ${mathImeQid === q.id ? 'btn-primary' : ''}`}
                        onClick={() => {
                          setMathImeQid((prev) => {
                            const next = prev === q.id ? null : q.id;
                            if (next) {
                              window.setTimeout(() => mathInputRefs.current[q.id]?.focus({ preventScroll: true }), 20);
                            }
                            return next;
                          });
                        }}
                      >
                        Σ {mathImeQid === q.id ? tx('收起数学键盘', 'Hide Math IME') : tx('数学公式键盘', 'Math IME')}
                      </button>
                    </div>
                    <textarea
                      ref={(el) => {
                        mathInputRefs.current[q.id] = el;
                      }}
                      className="textarea"
                      rows={4}
                      inputMode={mathImeQid === q.id && mathImeSuppressOS ? 'none' : 'text'}
                      value={val}
                      onFocus={() => {
                        if (mathImeQid && mathImeQid !== q.id) {
                          setMathImeQid(q.id);
                        }
                      }}
                      onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      placeholder={tx('请输入你的推导或论述过程，提交后 AI 将实时对照解析批改点评...', 'Enter your solution or explanation; AI will grade it against the rubric...')}
                    />
                    {mathImeQid === q.id && (
                      <MathFormulaKeyboard
                        open
                        compact
                        value={val}
                        onChange={(nextVal) => setAnswers((p) => ({ ...p, [q.id]: nextVal }))}
                        targetElement={mathInputRefs.current[q.id] || null}
                        defaultOutputMode="latex"
                        allowMultiline
                        suppressSystemKeyboard={mathImeSuppressOS}
                        onToggleSuppressSystemKeyboard={() => setMathImeSuppressOS((v) => !v)}
                        onClose={() => setMathImeQid(null)}
                      />
                    )}
                  </div>
                )}

                {graded && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ marginBottom: 4 }}>
                      <strong>{tx('参考答案：', 'Reference Answer:')}</strong>
                      <span style={{ color: 'var(--accent)' }}>{graded.ref_answer || tx('详见解析', 'See explanation')}</span>
                    </div>
                    {graded.ai_feedback && (
                      <div style={{ marginBottom: 6, color: 'var(--ok)' }}>
                        <strong>{tx('AI 实时批改点评：', 'AI Grading Feedback:')}</strong>
                        {graded.ai_feedback}
                      </div>
                    )}
                    {graded.explanation && (
                      <div>
                        <strong>{tx('详细解析：', 'Detailed Explanation:')}</strong>
                        <MarkdownLatexView content={graded.explanation} theme={theme} />
                      </div>
                    )}
                  </div>
                )}

                {quizMode === 'step' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={currentStepIdx <= 0}
                      onClick={() => setCurrentStepIdx((i) => Math.max(0, i - 1))}
                    >
                      <ChevronLeft size={13} /> {tx('上一题', 'Previous')}
                    </button>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {tx('第 {{cur}} / {{total}} 题', 'Q {{cur}} / {{total}}', { cur: currentStepIdx + 1, total: effectiveQuestions.length })}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                        disabled={gradingOneId === q.id}
                        onClick={() => void handleGradeOne(q)}
                      >
                        <Play size={12} /> {gradingOneId === q.id ? tx('批改中...', 'Grading...') : graded ? tx('重新批改本题', 'Regrade') : tx('立即批改本题', 'Grade Question')}
                      </button>
                      {currentStepIdx < effectiveQuestions.length - 1 ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => setCurrentStepIdx((i) => Math.min(effectiveQuestions.length - 1, i + 1))}
                        >
                          {tx('下一题', 'Next')} <ChevronRight size={13} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={grading}
                          onClick={() => void handleGrade()}
                        >
                          <Play size={12} /> {grading ? tx('汇总中...', 'Summarizing...') : tx('完成交卷与总结', 'Finish & Summarize')}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
