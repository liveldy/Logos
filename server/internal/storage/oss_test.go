package storage

import (
	"bytes"
	"context"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

type mockObj struct {
	data        []byte
	contentType string
	modTime     time.Time
}

func newMockOSSServer(t *testing.T) (*httptest.Server, map[string]mockObj, *sync.Mutex) {
	t.Helper()
	var mu sync.Mutex
	objs := map[string]mockObj{}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Path-style: /<bucket>/<key...>
		trim := strings.TrimPrefix(r.URL.Path, "/")
		slash := strings.IndexByte(trim, '/')
		key := ""
		if slash >= 0 {
			key = trim[slash+1:]
		}

		// ListObjectsV2
		if r.Method == http.MethodGet && r.URL.Query().Get("list-type") == "2" {
			prefix := r.URL.Query().Get("prefix")
			mu.Lock()
			keys := make([]string, 0, len(objs))
			for k := range objs {
				if strings.HasPrefix(k, prefix) {
					keys = append(keys, k)
				}
			}
			sort.Strings(keys)
			type content struct {
				Key          string `xml:"Key"`
				LastModified string `xml:"LastModified"`
				Size         int64  `xml:"Size"`
				ETag         string `xml:"ETag"`
			}
			type listResp struct {
				XMLName     xml.Name  `xml:"ListBucketResult"`
				Name        string    `xml:"Name"`
				Prefix      string    `xml:"Prefix"`
				IsTruncated bool      `xml:"IsTruncated"`
				Contents    []content `xml:"Contents"`
			}
			resp := listResp{Name: "test-bucket", Prefix: prefix, IsTruncated: false}
			for _, k := range keys {
				o := objs[k]
				resp.Contents = append(resp.Contents, content{
					Key:          k,
					LastModified: o.modTime.UTC().Format(time.RFC3339),
					Size:         int64(len(o.data)),
					ETag:         `"mock"`,
				})
			}
			mu.Unlock()
			w.Header().Set("Content-Type", "application/xml")
			_ = xml.NewEncoder(w).Encode(resp)
			return
		}

		switch r.Method {
		case http.MethodPut:
			if copySrc := r.Header.Get("X-Oss-Copy-Source"); copySrc != "" {
				src := strings.TrimPrefix(copySrc, "/")
				if i := strings.IndexByte(src, '/'); i >= 0 {
					src = src[i+1:]
				}
				mu.Lock()
				o, ok := objs[src]
				if ok {
					objs[key] = mockObj{data: append([]byte(nil), o.data...), contentType: o.contentType, modTime: time.Now().UTC()}
				}
				mu.Unlock()
				if !ok {
					w.WriteHeader(http.StatusNotFound)
					_, _ = w.Write([]byte(`<Error><Code>NoSuchKey</Code></Error>`))
					return
				}
				w.Header().Set("Content-Type", "application/xml")
				_, _ = w.Write([]byte(`<CopyObjectResult><ETag>"mock"</ETag></CopyObjectResult>`))
				return
			}
			b, _ := io.ReadAll(r.Body)
			ct := r.Header.Get("Content-Type")
			mu.Lock()
			objs[key] = mockObj{data: b, contentType: ct, modTime: time.Now().UTC()}
			mu.Unlock()
			w.Header().Set("ETag", `"mock"`)
			w.WriteHeader(http.StatusOK)

		case http.MethodGet:
			mu.Lock()
			o, ok := objs[key]
			mu.Unlock()
			if !ok {
				w.WriteHeader(http.StatusNotFound)
				_, _ = w.Write([]byte(`<Error><Code>NoSuchKey</Code></Error>`))
				return
			}
			w.Header().Set("Content-Type", o.contentType)
			w.Header().Set("Content-Length", strconv.Itoa(len(o.data)))
			_, _ = w.Write(o.data)

		case http.MethodHead:
			mu.Lock()
			o, ok := objs[key]
			mu.Unlock()
			if !ok {
				w.WriteHeader(http.StatusNotFound)
				return
			}
			w.Header().Set("Content-Type", o.contentType)
			w.Header().Set("Content-Length", strconv.Itoa(len(o.data)))
			w.Header().Set("Last-Modified", o.modTime.UTC().Format(http.TimeFormat))
			w.WriteHeader(http.StatusOK)

		case http.MethodDelete:
			mu.Lock()
			delete(objs, key)
			mu.Unlock()
			w.WriteHeader(http.StatusNoContent)

		default:
			w.WriteHeader(http.StatusMethodNotAllowed)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, objs, &mu
}

func TestOSSStoreCRUDListCacheAndPresign(t *testing.T) {
	srv, _, _ := newMockOSSServer(t)
	st, err := NewOSSStore(Options{
		AccessKeyID:     "mock-ak",
		AccessKeySecret: "mock-sk",
		Bucket:          "test-bucket",
		Region:          "cn-chengdu",
		Endpoint:        srv.URL,
		Prefix:          "logos",
		UsePathStyle:    true,
		CacheTTL:        time.Minute,
	})
	if err != nil {
		t.Fatalf("NewOSSStore: %v", err)
	}
	ctx := context.Background()

	if _, err := CleanKey("logos/../secret"); !errors.Is(err, ErrInvalidKey) {
		t.Fatalf("expected ErrInvalidKey for traversal, got %v", err)
	}

	k1 := st.Key("users", "u1", "uploads", "hello.txt")
	if k1 != "logos/users/u1/uploads/hello.txt" {
		t.Fatalf("unexpected key %q", k1)
	}
	if err := st.Put(ctx, k1, []byte("hello world"), "text/plain"); err != nil {
		t.Fatalf("Put: %v", err)
	}

	got, ct, err := st.Get(ctx, k1)
	if err != nil || string(got) != "hello world" || ct != "text/plain" {
		t.Fatalf("Get mismatch: got=%q ct=%q err=%v", string(got), ct, err)
	}

	info, err := st.Head(ctx, k1)
	if err != nil || info.Size != 11 {
		t.Fatalf("Head mismatch: %+v err=%v", info, err)
	}

	sum := st.SumBytesCached(ctx, st.Key("users", "u1", "uploads")+"/")
	if sum != 11 {
		t.Fatalf("expected SumBytesCached=11, got %d", sum)
	}

	// Copy updates cache invalidation cleanly
	k2 := st.Key("users", "u1", "uploads", "copy.txt")
	if err := st.Copy(ctx, k1, k2); err != nil {
		t.Fatalf("Copy: %v", err)
	}
	if sum2 := st.SumBytesCached(ctx, st.Key("users", "u1", "uploads")+"/"); sum2 != 22 {
		t.Fatalf("expected SumBytesCached=22 after copy, got %d", sum2)
	}

	// PutFile & GetToFile roundtrip
	tmpDir := t.TempDir()
	srcPath := filepath.Join(tmpDir, "bin.dat")
	payload := bytes.Repeat([]byte{0x42}, 1024)
	if err := os.WriteFile(srcPath, payload, 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	kBin := st.Key("users", "u1", "artifacts", "bin.dat")
	if err := st.PutFile(ctx, kBin, srcPath, "application/octet-stream"); err != nil {
		t.Fatalf("PutFile: %v", err)
	}
	dstPath := filepath.Join(tmpDir, "dl.dat")
	if err := st.GetToFile(ctx, kBin, dstPath); err != nil {
		t.Fatalf("GetToFile: %v", err)
	}
	dl, _ := os.ReadFile(dstPath)
	if !bytes.Equal(dl, payload) {
		t.Fatalf("GetToFile payload mismatch")
	}

	// Presign URL generated cleanly
	u, err := st.PresignGet(ctx, k1, 5*time.Minute)
	if err != nil || !strings.Contains(u, "logos/users/u1/uploads/hello.txt") {
		t.Fatalf("PresignGet failed: url=%q err=%v", u, err)
	}

	// DeletePrefix clears uploads and updates sum
	rm, freed, err := st.DeletePrefix(ctx, st.Key("users", "u1", "uploads")+"/")
	if err != nil || rm != 2 || freed != 22 {
		t.Fatalf("DeletePrefix mismatch: rm=%d freed=%d err=%v", rm, freed, err)
	}
	if _, _, err := st.Get(ctx, k1); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}
	if sum3 := st.SumBytesCached(ctx, st.Key("users", "u1", "uploads")+"/"); sum3 != 0 {
		t.Fatalf("expected SumBytesCached=0 after DeletePrefix, got %d", sum3)
	}

	// Verify QueryBucketStats prefix aggregation (gracefully handles unimplemented BucketStat on minimal mock)
	bs := st.QueryBucketStats(ctx, true)
	if !bs.Enabled || bs.Bucket != "test-bucket" || bs.LogosPrefixBytes != 1024 || bs.LogosUsersBytes != 1024 || bs.LogosPrefixObjects != 1 {
		t.Fatalf("QueryBucketStats prefix mismatch: %+v", bs)
	}
}
