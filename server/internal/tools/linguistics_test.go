package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func TestTranslateFreeWithFallbackAndPairs(t *testing.T) {
	origGoogle := googleTranslateEndpoint
	origMyMem := myMemoryEndpoint
	defer func() {
		googleTranslateEndpoint = origGoogle
		myMemoryEndpoint = origMyMem
	}()

	gSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query().Get("q")
		if strings.Contains(q, "§§LOGOS_LINE§§") {
			resp := []any{
				[]any{[]any{"你好世界\n§§LOGOS_LINE§§\n第二行测试", q}},
				nil,
				"en",
			}
			_ = json.NewEncoder(w).Encode(resp)
			return
		}
		resp := []any{
			[]any{[]any{"你好世界", q}},
			nil,
			"en",
		}
		_ = json.NewEncoder(w).Encode(resp)
	}))
	defer gSrv.Close()
	googleTranslateEndpoint = gSrv.URL

	res, err := TranslateText(context.Background(), TranslateInput{
		Text: "Hello world\nSecond line test\n\n```go\nfmt.Println(\"keep code\")\n```",
		Mode: "free",
	})
	if err != nil {
		t.Fatalf("TranslateText failed: %v", err)
	}
	if res.EngineUsed != "google-free" {
		t.Fatalf("expected google-free, got %s", res.EngineUsed)
	}
	if len(res.Pairs) != 2 {
		t.Fatalf("expected 2 pairs, got %d: %#v", len(res.Pairs), res.Pairs)
	}
	if !strings.Contains(res.TranslatedText, "fmt.Println(\"keep code\")") {
		t.Fatalf("code fence altered: %s", res.TranslatedText)
	}

	// Test automatic fallback to MyMemory when Google fails
	googleTranslateEndpoint = "http://127.0.0.1:1/bad"
	mSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"responseStatus": 200,
			"responseData": map[string]any{
				"translatedText": "Fallback translation",
			},
		})
	}))
	defer mSrv.Close()
	myMemoryEndpoint = mSrv.URL

	res2, err := TranslateText(context.Background(), TranslateInput{
		Text:       "备用翻译测试",
		Mode:       "free",
		TargetLang: "en",
	})
	if err != nil {
		t.Fatalf("fallback failed: %v", err)
	}
	if res2.EngineUsed != "mymemory-free" || res2.TranslatedText != "Fallback translation" {
		t.Fatalf("unexpected fallback result: %#v", res2)
	}
}

func TestTranslateAIModeAndPhoneticLookup(t *testing.T) {
	origDict := dictionaryAPIEndpoint
	defer func() { dictionaryAPIEndpoint = origDict }()

	llmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{
					"message": map[string]any{
						"content": `{"detected_lang":"en","translated_text":"量子力学基础","pairs":[{"source":"Quantum Mechanics","target":"量子力学基础"}]}`,
					},
				},
			},
		})
	}))
	defer llmSrv.Close()

	res, err := TranslateText(context.Background(), TranslateInput{
		Text:       "Quantum Mechanics",
		Mode:       "ai",
		TargetLang: "zh-CN",
		BaseURL:    llmSrv.URL,
		APIKey:     "sk-test",
		Model:      "test-model",
	})
	if err != nil {
		t.Fatalf("AI translate failed: %v", err)
	}
	if res.Mode != "ai" || res.TranslatedText != "量子力学基础" || len(res.Pairs) != 1 {
		t.Fatalf("unexpected AI result: %#v", res)
	}

	dictSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode([]map[string]any{
			{
				"phonetic": "/ˈlɒɡɒs/",
				"phonetics": []map[string]string{
					{"text": "/ˈlɒɡɒs/", "audio": "https://example.com/logos.mp3"},
				},
				"meanings": []map[string]string{
					{"partOfSpeech": "noun"},
				},
			},
		})
	}))
	defer dictSrv.Close()
	dictionaryAPIEndpoint = dictSrv.URL + "/"

	ph, err := LookupPhonetics(context.Background(), PhoneticLookupInput{
		Words: []string{"logos"},
	})
	if err != nil {
		t.Fatalf("LookupPhonetics failed: %v", err)
	}
	if ph.IPAMap["logos"] != "/ˈlɒɡɒs/" {
		t.Fatalf("expected IPA for logos, got %#v", ph)
	}
}

func TestFetchPronunciationAudioAndCache(t *testing.T) {
	origPronounce := youdaoPronounceEndpoint
	defer func() { youdaoPronounceEndpoint = origPronounce }()
	pronounceCache.Clear()

	var hits atomic.Int32
	fakeMP3 := append([]byte("ID3\x03\x00\x00\x00\x00\x00\x20"), bytes.Repeat([]byte{0xFF, 0xFB, 0x90, 0x00}, 48)...)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		q := r.URL.Query()
		audio := q.Get("audio")
		if audio == "apple" && q.Get("type") != "1" {
			t.Fatalf("expected uk type=1 query param, got %v", q)
		}
		if audio == "中文" && q.Get("le") != "zh" {
			t.Fatalf("expected le=zh query param for Chinese, got %v", q)
		}
		w.Header().Set("Content-Type", "audio/mpeg")
		_, _ = w.Write(fakeMP3)
	}))
	defer srv.Close()
	youdaoPronounceEndpoint = srv.URL

	b1, ct1, err := FetchPronunciationAudio(context.Background(), "apple", "uk")
	if err != nil || ct1 != "audio/mpeg" || len(b1) != len(fakeMP3) {
		t.Fatalf("FetchPronunciationAudio uk failed: err=%v ct=%s len=%d", err, ct1, len(b1))
	}
	b2, ct2, err := FetchPronunciationAudio(context.Background(), "apple", "uk")
	if err != nil || ct2 != "audio/mpeg" || len(b2) != len(fakeMP3) {
		t.Fatalf("cached FetchPronunciationAudio failed: err=%v ct=%s len=%d", err, ct2, len(b2))
	}
	if hits.Load() != 1 {
		t.Fatalf("expected 1 upstream request due to cache hit, got %d", hits.Load())
	}

	_, _, err = FetchPronunciationAudio(context.Background(), "中文", "")
	if err != nil || hits.Load() != 2 {
		t.Fatalf("expected zh lookup to succeed, err=%v hits=%d", err, hits.Load())
	}
}
