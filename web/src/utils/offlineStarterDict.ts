import { DictionaryLookupResult } from '../types';
import { storagePrefix } from '../config/edition';
import { LocalLLMConfig } from '../api';

const DICT_CACHE_KEY = storagePrefix('logos_dict_lookup_cache_v1');

const STARTER_LEXICON: Record<string, DictionaryLookupResult> = {
  ephemeral: {
    word: 'ephemeral',
    query: 'ephemeral',
    phonetic: { uk_ipa: '/ɪˈfemərəl/', us_ipa: '/ɪˈfemərəl/' },
    exam_tags: ['TOEFL', 'GRE', 'SAT'],
    summary_cn: [
      { pos: 'adj.', tran: '短暂的；瞬息的；朝生暮死的' },
      { pos: 'n.', tran: '只生存一天的事物；短生植物' },
    ],
    oxford: [
      {
        headword: 'ephemeral',
        pos: 'adjective',
        cefr: 'C2',
        uk_ipa: '/ɪˈfemərəl/',
        us_ipa: '/ɪˈfemərəl/',
        senses: [
          {
            number: '1',
            cefr: 'C2',
            labels: '(formal)',
            def_en: 'lasting or used for only a short period of time',
            def_cn: '短暂的；转瞬即逝的',
            synonyms: ['short-lived', 'transient'],
            examples: [
              { en: 'ephemeral fame / happiness', cn: '昙花一现的名声 / 短暂的快乐' },
              { en: 'Fashions are ephemeral, changing every season.', cn: '时尚是短暂的，每季都在变化。' },
            ],
          },
        ],
        word_origin: 'late 16th cent.: via Latin from Greek ephēmeros "lasting only a day", from epi- + hēmera "day".',
      },
    ],
    collins: {
      star_rating: 1,
      entries: [
        {
          headword: 'ephemeral',
          phonetic: '/ɪˈfemərəl/',
          senses: [
            {
              index: 1,
              pos: 'ADJ',
              pos_tips: '形容词',
              register: '正式',
              def_text: 'If you describe something as ephemeral, you mean that it lasts only for a short time. 短暂的; 瞬间的',
              examples: [
                {
                  en: "He talked about the country's ephemeral unity being shattered by the defeat.",
                  cn: '他谈到战败彻底粉碎了国家的短暂统一。',
                },
              ],
            },
          ],
        },
      ],
    },
    synonyms: [{ pos: 'adj.', tran: '短暂的；朝生暮死的', words: ['brief', 'transient', 'passing', 'fleeting'] }],
    derivatives: [{ pos: 'n.', words: [{ word: 'ephemerality', tran: '短暂；无常' }, { word: 'ephemeron', tran: '蜉蝣；短命事物' }] }],
    etymology: [{ source: '词根词源', value: 'epi-（在……上）+ hemera（一天），原指朝生暮死的昆虫，引申为转瞬即逝。' }],
    sources_used: ['离线内置牛津/柯林斯示例词典'],
  },
  ubiquitous: {
    word: 'ubiquitous',
    query: 'ubiquitous',
    phonetic: { uk_ipa: '/juːˈbɪkwɪtəs/', us_ipa: '/juːˈbɪkwɪtəs/' },
    exam_tags: ['TOEFL', 'GRE', 'IELTS'],
    summary_cn: [{ pos: 'adj.', tran: '似乎无所不在的；普遍存在的' }],
    oxford: [
      {
        headword: 'ubiquitous',
        pos: 'adjective',
        cefr: 'C1',
        senses: [
          {
            number: '1',
            cefr: 'C1',
            labels: '(formal)',
            def_en: 'seeming to be everywhere or in several places at the same time; very common',
            def_cn: '无处不在的；十分普遍的',
            examples: [
              { en: 'the ubiquitous bicycles of Amsterdam', cn: '阿姆斯特丹随处可见的自行车' },
              { en: 'Smartphones have become ubiquitous in modern life.', cn: '智能手机在现代生活中已变得无处不在。' },
            ],
          },
        ],
        word_origin: 'mid 19th cent.: from ubiquity (from Latin ubique "everywhere") + -ous.',
      },
    ],
    collins: {
      star_rating: 1,
      entries: [
        {
          headword: 'ubiquitous',
          senses: [
            {
              index: 1,
              pos: 'ADJ',
              pos_tips: '形容词',
              register: '正式',
              def_text: 'If you describe something or someone as ubiquitous, you mean that they seem to be everywhere. 无处不在的',
              examples: [{ en: 'Sugar is ubiquitous in the modern diet.', cn: '糖在现代饮食中无处不在。' }],
            },
          ],
        },
      ],
    },
    derivatives: [
      { pos: 'n.', words: [{ word: 'ubiquity', tran: '无所不在；普遍存在' }] },
      { pos: 'adv.', words: [{ word: 'ubiquitously', tran: '无处不在地' }] },
    ],
    sources_used: ['离线内置牛津/柯林斯示例词典'],
  },
  empirical: {
    word: 'empirical',
    query: 'empirical',
    phonetic: { uk_ipa: '/ɪmˈpɪrɪkəl/', us_ipa: '/ɪmˈpɪrɪkəl/' },
    exam_tags: ['CET6', '考研', 'IELTS', 'TOEFL'],
    summary_cn: [{ pos: 'adj.', tran: '以实验或观察为依据的；经验主义的' }],
    oxford: [
      {
        headword: 'empirical',
        pos: 'adjective',
        cefr: 'C1',
        senses: [
          {
            number: '1',
            def_en: 'based on experiments or experience rather than ideas or theories',
            def_cn: '基于实验或经验的（而非纯理论）',
            examples: [
              { en: 'empirical evidence / knowledge / research', cn: '实证依据 / 经验知识 / 实证研究' },
              { en: 'There is no empirical evidence to support his thesis.', cn: '没有实证证据支持他的论点。' },
            ],
          },
        ],
        word_origin: 'late 16th cent.: via Latin from Greek empeirikos, from empeiria "experience".',
      },
    ],
    collins: {
      star_rating: 2,
      entries: [
        {
          headword: 'empirical',
          senses: [
            {
              index: 1,
              pos: 'ADJ',
              pos_tips: '形容词',
              register: '学术/正式',
              def_text: 'Empirical evidence or study relies on practical experience rather than theories. 以经验为依据的；实证的',
              examples: [{ en: 'They collected empirical data from fieldwork.', cn: '他们从野外考察中收集了实证数据。' }],
            },
          ],
        },
      ],
    },
    derivatives: [
      { pos: 'adv.', words: [{ word: 'empirically', tran: '以经验为依据地' }] },
      { pos: 'n.', words: [{ word: 'empiricism', tran: '经验主义' }] },
    ],
    sources_used: ['离线内置牛津/柯林斯示例词典'],
  },
  paradigm: {
    word: 'paradigm',
    query: 'paradigm',
    phonetic: { uk_ipa: '/ˈpærədaɪm/', us_ipa: '/ˈpærədaɪm/' },
    exam_tags: ['CET6', '考研', 'IELTS', 'TOEFL', 'GRE'],
    summary_cn: [{ pos: 'n.', tran: '范式；典范；词形变化表' }],
    oxford: [
      {
        headword: 'paradigm',
        pos: 'noun',
        cefr: 'C1',
        senses: [
          {
            number: '1',
            def_en: 'a typical example or pattern of something; a model',
            def_cn: '典范；范例；模式',
            examples: [{ en: 'a paradigm shift in scientific thinking', cn: '科学思维的范式转变' }],
          },
        ],
      },
    ],
    collins: {
      star_rating: 2,
      entries: [
        {
          headword: 'paradigm',
          senses: [
            {
              index: 1,
              pos: 'N-COUNT',
              pos_tips: '可数名词',
              register: '正式',
              def_text: 'A paradigm is a clear and typical example of something, or a model for something. 典范；范式',
              examples: [{ en: 'a new paradigm of economic development', cn: '一种新的经济发展范式' }],
            },
          ],
        },
      ],
    },
    sources_used: ['离线内置牛津/柯林斯示例词典'],
  },
  mitigate: {
    word: 'mitigate',
    query: 'mitigate',
    phonetic: { uk_ipa: '/ˈmɪtɪɡeɪt/', us_ipa: '/ˈmɪtɪɡeɪt/' },
    exam_tags: ['CET6', 'IELTS', 'TOEFL', 'GRE'],
    summary_cn: [{ pos: 'v.', tran: '减轻；缓和；使柔和' }],
    inflections: [
      { name: '过去式', value: 'mitigated' },
      { name: '现在分词', value: 'mitigating' },
    ],
    oxford: [
      {
        headword: 'mitigate',
        pos: 'verb',
        cefr: 'C1',
        senses: [
          {
            number: '1',
            labels: '[transitive] (formal)',
            pattern: 'mitigate something',
            def_en: 'to make something less harmful, unpleasant, or bad',
            def_cn: '减轻；缓和；缓解',
            synonyms: ['alleviate'],
            examples: [
              { en: 'Soil erosion was mitigated by the planting of trees.', cn: '植树造林减轻了土壤侵蚀。' },
            ],
          },
        ],
      },
    ],
    collins: {
      star_rating: 1,
      entries: [
        {
          headword: 'mitigate',
          senses: [
            {
              index: 1,
              pos: 'V-T',
              pos_tips: '及物动词',
              register: '正式',
              def_text: 'To mitigate something means to make it less unpleasant, serious, or painful. 缓解；减轻',
              examples: [{ en: '...ways of mitigating the effects of an explosion.', cn: '……减轻爆炸后果的方法。' }],
            },
          ],
        },
      ],
    },
    sources_used: ['离线内置牛津/柯林斯示例词典'],
  },
};

export function readCachedDictionaryResult(word: string): DictionaryLookupResult | null {
  const key = word.trim().toLowerCase();
  if (!key) return null;
  try {
    const raw = localStorage.getItem(DICT_CACHE_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, DictionaryLookupResult>;
      if (map && map[key]) return { ...map[key], cached: true };
    }
  } catch {}
  if (STARTER_LEXICON[key]) return { ...STARTER_LEXICON[key], cached: true };
  return null;
}

export function saveCachedDictionaryResult(res: DictionaryLookupResult) {
  const key = (res.query || res.word || '').trim().toLowerCase();
  if (!key) return;
  try {
    const raw = localStorage.getItem(DICT_CACHE_KEY);
    const map: Record<string, DictionaryLookupResult> = raw ? JSON.parse(raw) : {};
    map[key] = { ...res, cached: undefined };
    const keys = Object.keys(map);
    if (keys.length > 80) {
      for (const k of keys.slice(0, keys.length - 80)) {
        delete map[k];
      }
    }
    localStorage.setItem(DICT_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

export async function lookupPortableDictionaryWithLLM(
  word: string,
  llm: LocalLLMConfig,
): Promise<DictionaryLookupResult> {
  const base = (llm.base_url || '').trim().replace(/\/+$/, '');
  const apiKey = (llm.api_key || '').trim();
  const model = (llm.model || '').trim();
  if (!base || !apiKey || !model) {
    throw new Error('离线便携版需先在「设置 → 模型配置」配置模型后才可生成扩展词典词条');
  }
  const prompt = `请作为权威双语词典专家，参照牛津高阶（Oxford）与柯林斯（Collins COBUILD）体例，全面解析词汇「${word}」，仅输出合法 JSON（不要 Markdown 代码块）：
{
  "word": "${word}",
  "phonetic": {"uk_ipa": "/.../", "us_ipa": "/.../"},
  "exam_tags": ["CET4", "CET6"],
  "summary_cn": [{"pos": "...", "tran": "..."}],
  "inflections": [{"name": "...", "value": "..."}],
  "oxford": [{"headword": "${word}", "pos": "...", "cefr": "...", "senses": [{"number": "1", "labels": "...", "def_en": "...", "def_cn": "...", "examples": [{"en": "...", "cn": "..."}]}], "idioms": [{"idiom": "...", "def_en": "...", "examples": ["..."]}], "word_origin": "..."}],
  "collins": {"star_rating": 3, "entries": [{"headword": "${word}", "senses": [{"index": 1, "pos": "...", "pos_tips": "...", "register": "...", "def_text": "...", "examples": [{"en": "...", "cn": "..."}]}]}]},
  "phrases": [{"phrase": "...", "mean": "..."}],
  "synonyms": [{"pos": "...", "tran": "...", "words": ["..."]}],
  "derivatives": [{"pos": "...", "words": [{"word": "...", "tran": "..."}]}],
  "etymology": [{"source": "词源", "value": "..."}],
  "bilingual_examples": [{"en": "...", "cn": "..."}]
}`;

  const resp = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: '你是牛津高阶与柯林斯权威双解词典引擎，只输出严格 JSON。' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!resp.ok) {
    throw new Error(`AI 词典请求失败 (HTTP ${resp.status})`);
  }
  const data = await resp.json();
  let txt: string = data?.choices?.[0]?.message?.content || '';
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(txt);
  if (fence?.[1]) txt = fence[1];
  const s = txt.indexOf('{');
  const e = txt.lastIndexOf('}');
  if (s >= 0 && e > s) txt = txt.slice(s, e + 1);
  const parsed = JSON.parse(txt) as DictionaryLookupResult;
  parsed.query = word;
  parsed.word = parsed.word || word;
  parsed.sources_used = [`AI 牛津/柯林斯双解 (${model})`];
  saveCachedDictionaryResult(parsed);
  return parsed;
}
