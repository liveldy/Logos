import { pinyin } from 'pinyin-pro';
import { dictionary as cmuDictionary } from 'cmu-pronouncing-dictionary';
import { api } from '../api';
import { PinyinToneStyle, TranslatePair, TranslateResult, UserLinguisticsPrefs } from '../types';

const ARPABET_TO_IPA: Record<string, string> = {
  AA: 'ɑ',
  AE: 'æ',
  AH0: 'ə',
  AH: 'ʌ',
  AO: 'ɔ',
  AW: 'aʊ',
  AY: 'aɪ',
  B: 'b',
  CH: 'tʃ',
  D: 'd',
  DH: 'ð',
  EH: 'ɛ',
  ER0: 'ɚ',
  ER: 'ɝ',
  EY: 'eɪ',
  F: 'f',
  G: 'ɡ',
  HH: 'h',
  IH: 'ɪ',
  IY: 'i',
  JH: 'dʒ',
  K: 'k',
  L: 'l',
  M: 'm',
  N: 'n',
  NG: 'ŋ',
  OW: 'oʊ',
  OY: 'ɔɪ',
  P: 'p',
  R: 'ɹ',
  S: 's',
  SH: 'ʃ',
  T: 't',
  TH: 'θ',
  UH: 'ʊ',
  UW: 'u',
  V: 'v',
  W: 'w',
  Y: 'j',
  Z: 'z',
  ZH: 'ʒ',
};

const CMU_MAP: Record<string, string> = (cmuDictionary as Record<string, string>) || {};

export function arpabetToIpa(arpabet: string): string {
  if (!arpabet) return '';
  const tokens = arpabet.trim().split(/\s+/);
  let out = '';
  for (const tok of tokens) {
    const stress = /[012]$/.test(tok) ? tok[tok.length - 1] : '';
    const base = stress ? tok.slice(0, -1) : tok;
    if (stress === '1') out += 'ˈ';
    else if (stress === '2') out += 'ˌ';
    const ipa = ARPABET_TO_IPA[tok] || ARPABET_TO_IPA[base] || base.toLowerCase();
    out += ipa;
  }
  return out ? `/${out}/` : '';
}

export function lookupEnglishWordIpaLocal(word: string): string {
  const norm = word.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
  if (!norm) return '';
  const raw = CMU_MAP[norm];
  if (raw) return arpabetToIpa(raw);
  // Try stripping simple plural / inflection suffix when root is in CMU
  if (norm.endsWith('s') && norm.length > 3 && CMU_MAP[norm.slice(0, -1)]) {
    const rootIpa = arpabetToIpa(CMU_MAP[norm.slice(0, -1)]);
    return rootIpa.replace(/\/$/, 'z/');
  }
  return '';
}

export interface PhoneticLineResult {
  source: string;
  annotated: string;
}

export interface PhoneticBubbleToken {
  text: string;
  phonetic?: string;
}

export interface PhoneticProcessResult {
  replacedText: string;
  bilingualText: string;
  pairs: PhoneticLineResult[];
  bubbleLines: PhoneticBubbleToken[][];
  oovResolvedCount: number;
}

function mapToneType(style: PinyinToneStyle): 'symbol' | 'num' | 'none' {
  if (style === 'tone_num') return 'num';
  if (style === 'plain') return 'none';
  return 'symbol';
}

export async function generatePhoneticAnnotation(
  rawText: string,
  prefs: Pick<UserLinguisticsPrefs, 'phonetic_cn_style' | 'phonetic_en_oov_ai'>,
): Promise<PhoneticProcessResult> {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  // Collect English tokens not present in offline CMU dictionary for batch lookup
  const oovSet = new Set<string>();
  const engRe = /[A-Za-z][A-Za-z'-]{1,40}/g;
  let inCode = false;
  for (const line of lines) {
    const trim = line.trim();
    if (trim.startsWith('```') || trim.startsWith('~~~')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    let m: RegExpExecArray | null;
    engRe.lastIndex = 0;
    while ((m = engRe.exec(line)) !== null) {
      const w = m[0].toLowerCase();
      if (!lookupEnglishWordIpaLocal(w)) {
        oovSet.add(w);
      }
      if (oovSet.size >= 48) break;
    }
  }

  let remoteIpaMap: Record<string, string> = {};
  if (oovSet.size > 0) {
    try {
      const res = await api.lookupPhonetics({
        words: Array.from(oovSet),
        mode: prefs.phonetic_en_oov_ai ? 'ai' : 'dict',
      });
      remoteIpaMap = res.ipa_map || {};
    } catch {
      // keep silent offline resilience when network lookup fails
    }
  }

  const toneType = mapToneType(prefs.phonetic_cn_style);
  const replacedLines: string[] = [];
  const bilingualLines: string[] = [];
  const pairs: PhoneticLineResult[] = [];
  const bubbleLines: PhoneticBubbleToken[][] = [];

  inCode = false;
  for (const line of lines) {
    const trim = line.trim();
    if (trim.startsWith('```') || trim.startsWith('~~~')) {
      inCode = !inCode;
      replacedLines.push(line);
      bilingualLines.push(line);
      continue;
    }
    if (inCode || !trim || /^[-*_]{3,}$/.test(trim)) {
      replacedLines.push(line);
      bilingualLines.push(line);
      continue;
    }

    const { annotatedLine, tokens } = annotateLine(line, toneType, remoteIpaMap);
    replacedLines.push(annotatedLine);
    bilingualLines.push(line);
    if (annotatedLine.trim() !== trim) {
      bilingualLines.push(annotatedLine);
      pairs.push({ source: line, annotated: annotatedLine });
    }
    if (tokens.length > 0) {
      bubbleLines.push(tokens);
    }
  }

  return {
    replacedText: replacedLines.join('\n'),
    bilingualText: bilingualLines.join('\n'),
    pairs,
    bubbleLines,
    oovResolvedCount: Object.keys(remoteIpaMap).length,
  };
}

function annotateLine(
  line: string,
  toneType: 'symbol' | 'num' | 'none',
  remoteIpa: Record<string, string>,
): { annotatedLine: string; tokens: PhoneticBubbleToken[] } {
  // Preserve leading Markdown heading / blockquote / list prefix untouched
  const prefixMatch = /^(\s*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+|>\s+))(.*)$/.exec(line);
  const prefix = prefixMatch ? prefixMatch[1] : '';
  const body = prefixMatch ? prefixMatch[2] : line;

  // Compute Pinyin array across Han runs using pinyin-pro (with polyphonic context awareness!)
  const hanRuns = new Map<number, string[]>();
  const hanBlockRe = /[\u4e00-\u9fff\u3400-\u4dbf]+/g;
  let hm: RegExpExecArray | null;
  while ((hm = hanBlockRe.exec(body)) !== null) {
    const pyArr = pinyin(hm[0], { toneType, type: 'array', v: true });
    hanRuns.set(hm.index, Array.isArray(pyArr) ? pyArr : [String(pyArr)]);
  }

  // Tokenize sequentially across Han runs, English words, and other segments
  const tokenRe = /([\u4e00-\u9fff\u3400-\u4dbf]+)|([A-Za-z][A-Za-z'-]*)|([^\u4e00-\u9fff\u3400-\u4dbfA-Za-z]+)/g;
  let out = prefix;
  const bubbleTokens: PhoneticBubbleToken[] = [];
  let tm: RegExpExecArray | null;
  while ((tm = tokenRe.exec(body)) !== null) {
    if (tm[1]) {
      const chars = Array.from(tm[1]);
      const pyArr = hanRuns.get(tm.index) || pinyin(tm[1], { toneType, type: 'array', v: true });
      const annotatedRun = pyArr.join(' ');
      out += annotatedRun + ' ';
      chars.forEach((ch, idx) => {
        bubbleTokens.push({ text: ch, phonetic: pyArr[idx] || '' });
      });
    } else if (tm[2]) {
      const word = tm[2];
      const ipa = lookupEnglishWordIpaLocal(word) || remoteIpa[word.toLowerCase()] || '';
      out += ipa || word;
      bubbleTokens.push({ text: word, phonetic: ipa || undefined });
    } else if (tm[3]) {
      out += tm[3];
      bubbleTokens.push({ text: tm[3] });
    }
  }

  return {
    annotatedLine: out.replace(/\s{2,}/g, ' ').trimEnd(),
    tokens: bubbleTokens,
  };
}

export function buildBilingualTranslationMarkdown(rawText: string, pairs: TranslatePair[]): string {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  if (!pairs || pairs.length === 0) return rawText;

  let pairIdx = 0;
  let inCode = false;
  const out: string[] = [];
  for (const line of lines) {
    const trim = line.trim();
    out.push(line);
    if (trim.startsWith('```') || trim.startsWith('~~~')) {
      inCode = !inCode;
      continue;
    }
    if (inCode || !trim || /^[-*_]{3,}$/.test(trim)) continue;

    if (pairIdx < pairs.length) {
      const p = pairs[pairIdx];
      // Verify alignment loosely or advance
      if (p && p.target) {
        const leadIndent = line.slice(0, line.length - line.trimStart().length);
        out.push(`${leadIndent}${p.target}`);
        pairIdx++;
      }
    }
  }
  return out.join('\n');
}

export function extractPlainTextForTTS(markdown: string, skipCodeAndMath = true): string {
  let text = markdown.replace(/\r\n/g, '\n');
  if (skipCodeAndMath) {
    text = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/~~~[\s\S]*?~~~/g, ' ')
      .replace(/\$\$[\s\S]*?\$\$/g, ' ')
      .replace(/\$[^$\n]+\$/g, ' ');
  }
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+(?:\[[ xX]\]\s+)?/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[`*_~]/g, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\n{2,}/g, '。\n')
    .replace(/\s+/g, ' ')
    .trim();
}
