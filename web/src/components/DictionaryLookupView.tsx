import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  ExternalLink,
  GitBranch,
  History,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { DictionaryLookupResult } from '../types';
import { useDialog } from './DialogContext';

interface DictionaryLookupViewProps {
  initialWord?: string;
  onClose?: () => void;
  onAddWordToDeck?: (word: string, meaning: string, phonetic: string) => void;
  hasActiveDeck?: boolean;
  deckTitle?: string;
}

function playDictionaryAudio(audioUrl: string | undefined, fallbackWord: string, lang: 'en-GB' | 'en-US') {
  const speakTTS = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !fallbackWord.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(fallbackWord);
      u.lang = lang;
      u.rate = 0.92;
      window.speechSynthesis.speak(u);
    } catch {}
  };
  if (audioUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(audioUrl);
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => speakTTS());
      }
      return;
    } catch {
      speakTTS();
      return;
    }
  }
  speakTTS();
}

export const DictionaryLookupView: React.FC<DictionaryLookupViewProps> = ({
  initialWord = '',
  onClose,
  onAddWordToDeck,
  hasActiveDeck,
  deckTitle,
}) => {
  const dialog = useDialog();
  const [queryInput, setQueryInput] = useState(initialWord);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<DictionaryLookupResult | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'oxford' | 'collins' | 'relations' | 'examples'>('all');

  const runLookup = async (rawWord: string, opts?: { refresh?: boolean; mode?: 'auto' | 'ai' }) => {
    const clean = rawWord.trim();
    if (!clean) {
      dialog.toast('请输入需要查询的英文词汇或短语', 'warn');
      return;
    }
    setQueryInput(clean);
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await api.lookupDictionary({
        word: clean,
        refresh: Boolean(opts?.refresh),
        mode: opts?.mode || 'auto',
      });
      setResult(data);
    } catch (e: any) {
      setErrorMsg(e?.message || '词典查询失败，请检查网络或拼写后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialWord.trim()) {
      void runLookup(initialWord.trim());
    }
  }, [initialWord]);

  const handleQuickAdd = () => {
    if (!result || !onAddWordToDeck) return;
    const summaryMeaning =
      result.summary_cn && result.summary_cn.length > 0
        ? result.summary_cn
            .slice(0, 3)
            .map((s) => `${s.pos ? s.pos + ' ' : ''}${s.tran}`)
            .join('；')
        : result.oxford?.[0]?.senses?.[0]?.def_cn ||
          result.oxford?.[0]?.senses?.[0]?.def_en ||
          result.collins?.entries?.[0]?.senses?.[0]?.def_text ||
          '';
    const phonetic = result.phonetic?.uk_ipa || result.phonetic?.us_ipa || '';
    onAddWordToDeck(result.word || result.query, summaryMeaning, phonetic);
  };

  const starsCount = Math.min(5, Math.max(0, result?.collins?.star_rating || 0));

  return (
    <div className="dict-lookup-shell">
      <div className="dict-lookup-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BookOpen size={17} color="var(--accent)" />
          <strong>牛津 · 柯林斯权威词典</strong>
          {result?.cached && <span className="badge">已缓存</span>}
        </div>
        {onClose && (
          <button type="button" className="btn btn-xs btn-icon-only" onClick={onClose} aria-label="关闭词典">
            <X size={15} />
          </button>
        )}
      </div>

      <form
        className="dict-search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void runLookup(queryInput);
        }}
      >
        <div className="dict-search-input-wrap">
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            className="input dict-search-input"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="输入英文单词或短语（如 empirical、set、mitigate）…"
          />
          {queryInput && (
            <button
              type="button"
              className="custom-select-clear"
              onClick={() => setQueryInput('')}
              aria-label="清空"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
          {loading ? <Loader2 size={13} className="logos-spin" /> : <Search size={13} />}
          <span>查询</span>
        </button>
        {result && (
          <>
            <button
              type="button"
              className="btn btn-sm"
              disabled={loading}
              onClick={() => void runLookup(queryInput, { refresh: true })}
              title="强制在线刷新最新释义"
            >
              <RefreshCw size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={loading}
              onClick={() => void runLookup(queryInput, { refresh: true, mode: 'ai' })}
              title="使用配置模型生成深度双解解析"
            >
              <Sparkles size={13} /> <span>AI 深析</span>
            </button>
          </>
        )}
      </form>

      {errorMsg && <div className="dict-error-banner">{errorMsg}</div>}

      {loading && !result && (
        <div className="dict-loading-state">
          <Loader2 size={24} className="logos-spin" color="var(--accent)" />
          <span>正在同步检索牛津高阶、柯林斯 COBUILD 与权威语料…</span>
        </div>
      )}

      {result && (
        <div className="dict-result-body">
          {/* Hero Card */}
          <div className="dict-hero-card">
            <div className="dict-hero-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 className="dict-headword mono">{result.word}</h2>
                {result.oxford?.[0]?.oxford_level && (
                  <span className="badge badge-ok">{result.oxford[0].oxford_level}</span>
                )}
                {result.oxford?.[0]?.cefr && (
                  <span className="badge">{`CEFR ${result.oxford[0].cefr}`}</span>
                )}
                {starsCount > 0 && (
                  <span className="dict-collins-stars" title={`柯林斯 ${starsCount} 星高频词`}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 3 }}>柯林斯</span>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        size={12}
                        fill={i < starsCount ? 'var(--accent)' : 'none'}
                        color={i < starsCount ? 'var(--accent)' : 'var(--border-strong)'}
                      />
                    ))}
                  </span>
                )}
              </div>

              {hasActiveDeck && onAddWordToDeck && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={handleQuickAdd}
                  title={`添加到当前词表《${deckTitle || ''}》`}
                >
                  <Plus size={13} /> 加入词表
                </button>
              )}
            </div>

            <div className="dict-phonetics-row">
              {(result.phonetic?.uk_ipa || result.phonetic?.uk_audio) && (
                <button
                  type="button"
                  className="dict-phon-btn"
                  onClick={() => playDictionaryAudio(result.phonetic.uk_audio, result.word, 'en-GB')}
                  title="播放英式发音"
                >
                  <span className="dict-phon-tag">英</span>
                  <span className="mono">{result.phonetic.uk_ipa || '/英音/'}</span>
                  <Volume2 size={13} color="var(--accent)" />
                </button>
              )}
              {(result.phonetic?.us_ipa || result.phonetic?.us_audio) && (
                <button
                  type="button"
                  className="dict-phon-btn"
                  onClick={() => playDictionaryAudio(result.phonetic.us_audio, result.word, 'en-US')}
                  title="播放美式发音"
                >
                  <span className="dict-phon-tag">美</span>
                  <span className="mono">{result.phonetic.us_ipa || '/美音/'}</span>
                  <Volume2 size={13} color="var(--accent)" />
                </button>
              )}
            </div>

            {result.summary_cn && result.summary_cn.length > 0 && (
              <div className="dict-summary-list">
                {result.summary_cn.map((item, idx) => (
                  <div key={idx} className="dict-summary-item">
                    {item.pos && <span className="dict-pos-chip">{item.pos}</span>}
                    <span>{item.tran}</span>
                  </div>
                ))}
              </div>
            )}

            {(result.exam_tags?.length || result.inflections?.length) ? (
              <div className="dict-meta-pills">
                {result.exam_tags?.map((tag) => (
                  <span key={tag} className="badge">
                    <Award size={10} /> {tag}
                  </span>
                ))}
                {result.inflections?.map((inf, idx) => (
                  <span key={idx} className="dict-inflection-pill">
                    <span style={{ color: 'var(--text-muted)' }}>{inf.name}:</span> <strong>{inf.value}</strong>
                  </span>
                ))}
              </div>
            ) : null}

            {result.sources_used && result.sources_used.length > 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                数据来源：{result.sources_used.join(' · ')}
              </div>
            )}
          </div>

          {/* Section Tabs */}
          <div className="dict-tabs-bar">
            {[
              { id: 'all', label: '完整全览' },
              { id: 'oxford', label: `牛津词典 (${result.oxford?.length || 0})` },
              { id: 'collins', label: `柯林斯 (${result.collins?.entries?.reduce((a, g) => a + g.senses.length, 0) || 0})` },
              { id: 'relations', label: '短语·同义·词源' },
              { id: 'examples', label: '双语例句' },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                className={`btn btn-sm ${activeTab === tb.id ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab(tb.id as any)}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {/* Oxford Section */}
          {(activeTab === 'all' || activeTab === 'oxford') && (
            <div className="dict-section-card">
              <div className="dict-section-title">
                <BookOpen size={15} color="var(--accent)" />
                <span>牛津高阶词典 · Oxford Learner&apos;s Dictionary</span>
              </div>

              {result.oxford && result.oxford.length > 0 ? (
                <div className="dict-pos-stack">
                  {result.oxford.map((blk, bIdx) => (
                    <div key={bIdx} className="dict-pos-block">
                      <div className="dict-pos-header">
                        <span className="dict-pos-badge">{blk.pos || 'entry'}</span>
                        {blk.cefr && <span className="badge">{blk.cefr}</span>}
                        {blk.oxford_level && <span className="badge badge-ok">{blk.oxford_level}</span>}
                        {(blk.uk_ipa || blk.uk_audio) && (
                          <button
                            type="button"
                            className="dict-mini-audio"
                            onClick={() => playDictionaryAudio(blk.uk_audio || result.phonetic.uk_audio, blk.headword || result.word, 'en-GB')}
                          >
                            英 {blk.uk_ipa || ''} <Volume2 size={11} />
                          </button>
                        )}
                        {(blk.us_ipa || blk.us_audio) && (
                          <button
                            type="button"
                            className="dict-mini-audio"
                            onClick={() => playDictionaryAudio(blk.us_audio || result.phonetic.us_audio, blk.headword || result.word, 'en-US')}
                          >
                            美 {blk.us_ipa || ''} <Volume2 size={11} />
                          </button>
                        )}
                      </div>

                      {blk.inflections && blk.inflections.length > 0 && (
                        <div className="dict-sub-line">词形：{blk.inflections.join(' · ')}</div>
                      )}

                      <div className="dict-sense-list">
                        {blk.senses.map((sense, sIdx) => (
                          <div key={sIdx} className="dict-sense-item">
                            {sense.section && (
                              <div className="dict-sense-section">{sense.section}</div>
                            )}
                            <div className="dict-sense-main">
                              <span className="dict-sense-num">{sense.number || sIdx + 1}.</span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="dict-sense-badges">
                                  {sense.cefr && <span className="badge">{sense.cefr}</span>}
                                  {sense.labels && <span className="dict-grammar-tag">{sense.labels}</span>}
                                  {sense.pattern && <span className="dict-pattern-tag">{sense.pattern}</span>}
                                </div>
                                <div className="dict-def-en">{sense.def_en}</div>
                                {sense.def_cn && <div className="dict-def-cn">{sense.def_cn}</div>}
                                {sense.examples && sense.examples.length > 0 && (
                                  <ul className="dict-example-list">
                                    {sense.examples.map((ex, eIdx) => (
                                      <li key={eIdx}>
                                        <div className="dict-ex-en">{ex.en}</div>
                                        {ex.cn && <div className="dict-ex-cn">{ex.cn}</div>}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                {sense.synonyms && sense.synonyms.length > 0 && (
                                  <div className="dict-chip-row">
                                    <span className="dict-chip-label">同义：</span>
                                    {sense.synonyms.map((syn) => (
                                      <button
                                        key={syn}
                                        type="button"
                                        className="dict-word-link"
                                        onClick={() => void runLookup(syn)}
                                      >
                                        {syn}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {blk.idioms && blk.idioms.length > 0 && (
                        <div className="dict-subblock">
                          <div className="dict-subblock-title">牛津习语 · Idioms</div>
                          {blk.idioms.map((idm, iIdx) => (
                            <div key={iIdx} className="dict-idiom-item">
                              <div style={{ fontWeight: 600 }}>
                                {idm.idiom} {idm.labels && <span className="dict-grammar-tag">{idm.labels}</span>}
                              </div>
                              <div className="dict-def-en">{idm.def_en}</div>
                              {idm.examples?.map((ex, k) => (
                                <div key={k} className="dict-ex-en" style={{ paddingLeft: 10 }}>
                                  · {ex}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}

                      {blk.phrasal_verbs && blk.phrasal_verbs.length > 0 && (
                        <div className="dict-chip-row" style={{ marginTop: 8 }}>
                          <span className="dict-chip-label">短语动词：</span>
                          {blk.phrasal_verbs.map((pv) => (
                            <button key={pv} type="button" className="dict-word-link" onClick={() => void runLookup(pv)}>
                              {pv}
                            </button>
                          ))}
                        </div>
                      )}

                      {blk.word_origin && (
                        <div className="dict-origin-box">
                          <strong>Word Origin：</strong> {blk.word_origin}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dict-empty-note">暂未匹配到牛津高阶原版词条（可尝试切换到“柯林斯”或点击上方“AI 深析”）</div>
              )}

              {result.oxford_bilingual && result.oxford_bilingual.length > 0 && (
                <div className="dict-subblock" style={{ marginTop: 12 }}>
                  <div className="dict-subblock-title">牛津双语精解与考纲例句</div>
                  <div className="dict-sense-list">
                    {result.oxford_bilingual.slice(0, 10).map((ob, idx) => (
                      <div key={idx} className="dict-sense-item">
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          {ob.pos && <span className="dict-pos-chip">{ob.detail_pos || ob.pos}</span>}
                          <strong>{ob.mean}</strong>
                          {ob.exam_tags?.map((t) => (
                            <span key={t} className="badge">{t}</span>
                          ))}
                        </div>
                        {ob.examples && ob.examples.length > 0 && (
                          <ul className="dict-example-list">
                            {ob.examples.map((ex, k) => (
                              <li key={k}>
                                <div className="dict-ex-en">
                                  {ex.en} {ex.source && <span className="dict-ex-source">[{ex.source}]</span>}
                                </div>
                                {ex.cn && <div className="dict-ex-cn">{ex.cn}</div>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Collins Section */}
          {(activeTab === 'all' || activeTab === 'collins') && (
            <div className="dict-section-card">
              <div className="dict-section-title">
                <Layers size={15} color="var(--accent)" />
                <span>柯林斯高阶词典 · Collins COBUILD</span>
                {starsCount > 0 && <span className="badge badge-ok">{starsCount} 星词汇</span>}
              </div>

              {result.collins && result.collins.entries.length > 0 ? (
                <div className="dict-pos-stack">
                  {result.collins.entries.map((grp, gIdx) => (
                    <div key={gIdx} className="dict-pos-block">
                      {(grp.super_headword || grp.phonetic) && (
                        <div className="dict-pos-header">
                          {grp.super_headword && <span className="dict-pos-badge">{grp.super_headword}</span>}
                          {grp.headword && <strong className="mono">{grp.headword}</strong>}
                          {grp.phonetic && <span className="mono" style={{ color: 'var(--text-muted)' }}>{grp.phonetic}</span>}
                        </div>
                      )}
                      <div className="dict-sense-list">
                        {grp.senses.map((cs, cIdx) => (
                          <div key={cIdx} className="dict-sense-item">
                            <div className="dict-sense-main">
                              <span className="dict-sense-num">{cs.index}.</span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="dict-sense-badges">
                                  {cs.pos && (
                                    <span className="dict-pos-chip">
                                      {cs.pos}
                                      {cs.pos_tips ? ` · ${cs.pos_tips}` : ''}
                                    </span>
                                  )}
                                  {cs.register && <span className="badge">{cs.register}</span>}
                                </div>
                                <div className="dict-def-en">{cs.def_text}</div>
                                {cs.examples && cs.examples.length > 0 && (
                                  <ul className="dict-example-list">
                                    {cs.examples.map((ex, eIdx) => (
                                      <li key={eIdx}>
                                        <div className="dict-ex-en">{ex.en}</div>
                                        {ex.cn && <div className="dict-ex-cn">{ex.cn}</div>}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dict-empty-note">暂未收录柯林斯 COBUILD 对应词条（可点击“AI 深析”补充生成）</div>
              )}
            </div>
          )}

          {/* Phrases / Synonyms / Discriminate / Derivatives / Etymology */}
          {(activeTab === 'all' || activeTab === 'relations') && (
            <>
              {result.phrases && result.phrases.length > 0 && (
                <div className="dict-section-card">
                  <div className="dict-section-title">
                    <ExternalLink size={14} color="var(--accent)" />
                    <span>常用词组与固定搭配</span>
                  </div>
                  <div className="dict-phrases-grid">
                    {result.phrases.map((ph, idx) => (
                      <div key={idx} className="dict-phrase-item">
                        <button type="button" className="dict-word-link mono" onClick={() => void runLookup(ph.phrase)}>
                          {ph.phrase}
                        </button>
                        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ph.mean}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.synonyms && result.synonyms.length > 0 && (
                <div className="dict-section-card">
                  <div className="dict-section-title">
                    <GitBranch size={14} color="var(--accent)" />
                    <span>同义词与词族派生</span>
                  </div>
                  <div className="dict-sense-list">
                    {result.synonyms.map((sg, idx) => (
                      <div key={idx} className="dict-chip-row">
                        {sg.pos && <span className="dict-pos-chip">{sg.pos}</span>}
                        {sg.tran && <span style={{ fontSize: 12.5 }}>{sg.tran}：</span>}
                        {sg.words.map((w) => (
                          <button key={w} type="button" className="dict-word-link" onClick={() => void runLookup(w)}>
                            {w}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                  {result.derivatives && result.derivatives.length > 0 && (
                    <div className="dict-subblock" style={{ marginTop: 10 }}>
                      <div className="dict-subblock-title">同根派生词</div>
                      {result.derivatives.map((dg, idx) => (
                        <div key={idx} className="dict-chip-row" style={{ marginBottom: 4 }}>
                          {dg.pos && <span className="dict-pos-chip">{dg.pos}</span>}
                          {dg.words.map((dw) => (
                            <button
                              key={dw.word}
                              type="button"
                              className="dict-word-link"
                              onClick={() => void runLookup(dw.word)}
                              title={dw.tran}
                            >
                              {dw.word}
                              {dw.tran ? ` (${dw.tran})` : ''}
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {result.discriminate && result.discriminate.length > 0 && (
                <div className="dict-section-card">
                  <div className="dict-section-title">
                    <Layers size={14} color="var(--accent)" />
                    <span>近义词权威辨析</span>
                  </div>
                  {result.discriminate.map((dg, idx) => (
                    <div key={idx} className="dict-subblock">
                      {dg.title && <div className="dict-subblock-title">辨析主题：{dg.title}</div>}
                      {dg.usages.map((u, k) => (
                        <div key={k} className="dict-origin-box">
                          <button
                            type="button"
                            className="dict-word-link mono"
                            style={{ marginRight: 6 }}
                            onClick={() => void runLookup(u.word)}
                          >
                            {u.word}
                          </button>
                          <span>{u.usage}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {result.etymology && result.etymology.length > 0 && (
                <div className="dict-section-card">
                  <div className="dict-section-title">
                    <History size={14} color="var(--accent)" />
                    <span>词源演变 · Etymology</span>
                  </div>
                  {result.etymology.map((et, idx) => (
                    <div key={idx} className="dict-origin-box" style={{ whiteSpace: 'pre-wrap' }}>
                      {et.source && <span className="badge" style={{ marginRight: 6 }}>{et.source}</span>}
                      {et.value}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Bilingual Examples & WordNet */}
          {(activeTab === 'all' || activeTab === 'examples') && (
            <>
              {result.bilingual_examples && result.bilingual_examples.length > 0 && (
                <div className="dict-section-card">
                  <div className="dict-section-title">
                    <BookOpen size={14} color="var(--accent)" />
                    <span>权威双语例句</span>
                  </div>
                  <ul className="dict-example-list">
                    {result.bilingual_examples.map((ex, idx) => (
                      <li key={idx}>
                        <div className="dict-ex-en">
                          {ex.en} {ex.source && <span className="dict-ex-source">[{ex.source}]</span>}
                        </div>
                        {ex.cn && <div className="dict-ex-cn">{ex.cn}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.wordnet_en && result.wordnet_en.length > 0 && (
                <div className="dict-section-card">
                  <div className="dict-section-title">
                    <BookOpen size={14} color="var(--accent)" />
                    <span>WordNet 英英释义</span>
                  </div>
                  {result.wordnet_en.map((wg, idx) => (
                    <div key={idx} className="dict-pos-block">
                      {wg.pos && <span className="dict-pos-chip">{wg.pos}</span>}
                      {wg.senses.map((ws, k) => (
                        <div key={k} style={{ marginTop: 4, fontSize: 13 }}>
                          <div>• {ws.def}</div>
                          {ws.examples?.map((e, ei) => (
                            <div key={ei} className="dict-ex-en" style={{ paddingLeft: 12 }}>
                              "{e}"
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
