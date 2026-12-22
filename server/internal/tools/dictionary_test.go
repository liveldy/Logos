package tools

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOxfordCollinsComprehensiveDictionaryLookup(t *testing.T) {
	origOxSearch := oxfordSearchEndpoint
	origOxBase := oxfordBaseOrigin
	origYoudao := youdaoDictEndpoint
	defer func() {
		oxfordSearchEndpoint = origOxSearch
		oxfordBaseOrigin = origOxBase
		youdaoDictEndpoint = origYoudao
		dictCache.Delete("set")
	}()

	var oxSrv *httptest.Server
	oxSrv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/search/english/" || r.URL.Path == "/definition/english/set_1":
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(`<!doctype html><html><body>
<div class="entry">
  <div class="top-g">
    <h1 class="headword">set</h1>
    <span class="pos">verb</span>
    <span class="symbols"><a href="/wordlists/oxford3000" title="Oxford 3000"><span cefr="a2">A2</span></a></span>
    <span class="phonons">
      <div class="phons_br"><div class="sound audio_play_button" data-src-mp3="/media/set_uk.mp3"></div><span class="phon">/set/</span></div>
      <div class="phons_n_am"><div class="sound audio_play_button" data-src-mp3="/media/set_us.mp3"></div><span class="phon">/set/</span></div>
    </span>
  </div>
  <ol class="senses_multiple">
    <li class="sense" cefr="b1">
      <span class="grammar">[transitive]</span>
      <span class="cf">set something</span>
      <span class="def">to put something down in a careful way</span>
      <ul class="examples"><li><span class="x">She set a tray down on the table.</span></li></ul>
    </li>
  </ol>
  <div class="idioms"><div class="idm-g"><span class="idm">set eyes on somebody</span><span class="def">to see someone for the first time</span></div></div>
  <div class="phrasal_verb_links"><a href="/definition/english/set-up">set up</a></div>
  <div unbox="wordorigin"><div class="body">Old English settan.</div></div>
</div>
<div id="relatedentries"><ul><li><a href="` + oxSrv.URL + `/definition/english/set_2">set noun</a></li></ul></div>
</body></html>`))
		case r.URL.Path == "/definition/english/set_2":
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(`<!doctype html><html><body>
<div class="entry">
  <div class="top-g">
    <h1 class="headword">set</h1>
    <span class="pos">noun</span>
  </div>
  <ol class="senses_multiple">
    <li class="sense" cefr="a2">
      <span class="def">a group of things that belong together</span>
      <ul class="examples"><li><span class="x">a chess set</span></li></ul>
    </li>
  </ol>
</div>
</body></html>`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer oxSrv.Close()

	ydSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"ec": map[string]any{
				"exam_type": []string{"CET4", "CET6", "IELTS"},
				"word": []map[string]any{{
					"ukphone": "set",
					"usphone": "set",
					"wfs": []map[string]any{
						{"wf": map[string]string{"name": "过去式", "value": "set"}},
					},
					"trs": []map[string]any{
						{"tr": []map[string]any{{"l": map[string]any{"i": []string{"v. 放，置；设置"}}}}},
					},
				}},
			},
			"collins": map[string]any{
				"collins_entries": []map[string]any{{
					"super_headword": "VERB USES",
					"headword":       "set",
					"phonetic":       "set",
					"star":           "5",
					"entries": map[string]any{
						"entry": []map[string]any{{
							"tran_entry": []map[string]any{{
								"registr": "常见",
								"pos_entry": map[string]string{
									"pos":      "VERB",
									"pos_tips": "动词",
								},
								"tran": "If you <b>set</b> something somewhere, you put it there. 放",
								"exam_sents": map[string]any{
									"sent": []map[string]string{{
										"eng_sent": "He set the box on the desk.",
										"chn_sent": "他把盒子放在桌上。",
									}},
								},
							}},
						}},
					},
				}},
			},
			"expand_ec": map[string]any{
				"word": []map[string]any{{
					"pos": "v.",
					"transList": []map[string]any{{
						"trans": "放，置",
						"content": map[string]any{
							"detailPos": "vt.",
							"sents": []map[string]any{{
								"sentOrig":  "She <b>set</b> a tray down.",
								"sentTrans": "她放下托盘。",
								"source":    "《牛津词典》",
							}},
						},
					}},
				}},
			},
			"phrs": map[string]any{
				"phrs": []map[string]any{{
					"phr": map[string]any{
						"headword": map[string]any{"l": map[string]string{"i": "set up"}},
						"trs":      []map[string]any{{"tr": map[string]any{"l": map[string]string{"i": "建立；设立"}}}},
					},
				}},
			},
			"syno": map[string]any{
				"synos": []map[string]any{{
					"syno": map[string]any{
						"pos":  "v.",
						"tran": "放置",
						"ws":   []map[string]string{{"w": "put"}, {"w": "place"}},
					},
				}},
			},
			"rel_word": map[string]any{
				"rels": []map[string]any{{
					"rel": map[string]any{
						"pos":   "n.",
						"words": []map[string]string{{"word": "setting", "tran": "环境；背景"}},
					},
				}},
			},
			"etym": map[string]any{
				"etyms": map[string]any{
					"zh": []map[string]string{{"source": "词源", "value": "源自古英语 settan。"}},
				},
			},
			"blng_sents_part": map[string]any{
				"sentence-pair": []map[string]string{{
					"sentence":             "Set the alarm for seven.",
					"sentence-translation": "把闹钟定在七点。",
					"source":               "双语例句",
				}},
			},
		})
	}))
	defer ydSrv.Close()

	oxfordSearchEndpoint = oxSrv.URL + "/search/english/?q="
	oxfordBaseOrigin = oxSrv.URL
	youdaoDictEndpoint = ydSrv.URL + "/jsonapi?q="

	res, err := LookupOxfordCollinsDictionary(context.Background(), DictionaryLookupInput{
		Word:    "set",
		Refresh: true,
	})
	if err != nil {
		t.Fatalf("LookupOxfordCollinsDictionary failed: %v", err)
	}
	if len(res.Oxford) != 2 {
		t.Fatalf("expected 2 Oxford POS blocks (verb + noun homograph), got %d: %+v", len(res.Oxford), res.Oxford)
	}
	if res.Oxford[0].OxfordLevel != "Oxford 3000" || res.Oxford[0].UKAudio != oxSrv.URL+"/media/set_uk.mp3" {
		t.Fatalf("Oxford top metadata mismatch: %+v", res.Oxford[0])
	}
	if len(res.Oxford[0].Idioms) != 1 || len(res.Oxford[0].PhrasalVerbs) != 1 || !strings.Contains(res.Oxford[0].WordOrigin, "settan") {
		t.Fatalf("Oxford idioms/phrasal/origin missing: %+v", res.Oxford[0])
	}
	if res.Collins == nil || res.Collins.StarRating != 5 || len(res.Collins.Entries) != 1 || len(res.Collins.Entries[0].Senses) != 1 {
		t.Fatalf("Collins section mismatch: %+v", res.Collins)
	}
	if len(res.ExamTags) != 3 || len(res.Phrases) != 1 || len(res.Synonyms) != 1 || len(res.Derivatives) != 1 || len(res.Etymology) != 1 {
		t.Fatalf("comprehensive sections incomplete: %+v", res)
	}

	// Second call hits in-memory cache
	res2, err := LookupOxfordCollinsDictionary(context.Background(), DictionaryLookupInput{Word: "set"})
	if err != nil || !res2.Cached {
		t.Fatalf("expected cache hit on second lookup, got cached=%v err=%v", res2 != nil && res2.Cached, err)
	}
}

func TestOxfordCollinsChineseKeywordLookup(t *testing.T) {
	origOxSearch := oxfordSearchEndpoint
	origOxBase := oxfordBaseOrigin
	origYoudao := youdaoDictEndpoint
	defer func() {
		oxfordSearchEndpoint = origOxSearch
		oxfordBaseOrigin = origOxBase
		youdaoDictEndpoint = origYoudao
		dictCache.Delete("缓解")
	}()

	oxSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := strings.ToLower(r.URL.Query().Get("q"))
		if q == "mitigate" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(`<!doctype html><html><body>
<div class="entry">
  <div class="top-g"><h1 class="headword">mitigate</h1><span class="pos">verb</span></div>
  <ol class="senses_multiple">
    <li class="sense" cefr="c1"><span class="def">to make something less harmful, serious, etc.</span></li>
  </ol>
</div></body></html>`))
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer oxSrv.Close()

	ydSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query().Get("q")
		if q == "缓解" {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ce": map[string]any{
					"word": []map[string]any{{
						"trs": []map[string]any{{
							"tr": []map[string]any{{
								"l": map[string]any{
									"pos": "v.",
									"i": []any{
										map[string]any{"#text": "mitigate", "#tran": "减轻；缓和"},
									},
								},
							}},
						}},
					}},
				},
				"web_trans": map[string]any{
					"web-translation": []map[string]any{{
						"key": "缓解",
						"trans": []map[string]any{
							{"value": "alleviate"},
							{"value": "relieve"},
						},
					}},
				},
			})
			return
		}
		if strings.EqualFold(q, "mitigate") {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ec": map[string]any{
					"word": []map[string]any{{
						"ukphone": "ˈmɪtɪɡeɪt",
						"usphone": "ˈmɪtɪɡeɪt",
						"trs": []map[string]any{
							{"tr": []map[string]any{{"l": map[string]any{"i": []string{"vt. 减轻；缓和；缓解"}}}}},
						},
					}},
				},
				"collins": map[string]any{
					"collins_entries": []map[string]any{{
						"headword": "mitigate",
						"star":     "2",
						"entries": map[string]any{
							"entry": []map[string]any{{
								"tran_entry": []map[string]any{{
									"pos_entry": map[string]string{"pos": "VERB", "pos_tips": "动词"},
									"tran":      "To <b>mitigate</b> something means to make it less unpleasant, serious, or painful. 缓解",
								}},
							}},
						},
					}},
				},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{})
	}))
	defer ydSrv.Close()

	oxfordSearchEndpoint = oxSrv.URL + "/search/english/?q="
	oxfordBaseOrigin = oxSrv.URL
	youdaoDictEndpoint = ydSrv.URL + "/jsonapi?q="

	res, err := LookupOxfordCollinsDictionary(context.Background(), DictionaryLookupInput{
		Word:    "缓解",
		Refresh: true,
	})
	if err != nil {
		t.Fatalf("Chinese keyword lookup failed: %v", err)
	}
	if res.Query != "缓解" {
		t.Fatalf("expected original query 缓解, got %q", res.Query)
	}
	if res.Word != "mitigate" {
		t.Fatalf("expected resolved headword mitigate, got %q", res.Word)
	}
	if len(res.MatchedCandidates) < 3 {
		t.Fatalf("expected >=3 matched candidates, got %+v", res.MatchedCandidates)
	}
	if len(res.Oxford) == 0 || res.Collins == nil || len(res.Collins.Entries) == 0 {
		t.Fatalf("expected Oxford & Collins details populated for mitigate, got oxford=%d collins=%v", len(res.Oxford), res.Collins)
	}

	resCached, err := LookupOxfordCollinsDictionary(context.Background(), DictionaryLookupInput{Word: "缓解"})
	if err != nil || !resCached.Cached || resCached.Word != "mitigate" {
		t.Fatalf("expected cached Chinese lookup hit, got err=%v cached=%v word=%q", err, resCached != nil && resCached.Cached, resCached.Word)
	}
}
