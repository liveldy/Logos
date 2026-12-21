package storage

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/aliyun/alibabacloud-oss-go-sdk-v2/oss"
	"github.com/aliyun/alibabacloud-oss-go-sdk-v2/oss/credentials"

	"logos-server/internal/config"
)

var (
	// ErrNotFound is returned when an object key does not exist in object storage.
	ErrNotFound = errors.New("object not found")
	// ErrInvalidKey is returned when a key contains traversal segments or is empty.
	ErrInvalidKey = errors.New("invalid object key")
)

const dirMarkerName = ".logos_dir"

// ObjectInfo describes a single stored object returned by List or Head.
type ObjectInfo struct {
	Key          string
	Size         int64
	LastModified time.Time
	ContentType  string
}

// BucketStats holds official Alibaba Cloud OSS bucket telemetry (GetBucketStat + GetBucketInfo)
// alongside Logos-prefix object accounting.
type BucketStats struct {
	Enabled             bool   `json:"enabled"`
	Bucket              string `json:"bucket"`
	Prefix              string `json:"prefix"`
	Region              string `json:"region,omitempty"`
	StorageClass        string `json:"storage_class,omitempty"`
	DataRedundancyType  string `json:"data_redundancy_type,omitempty"`
	ACL                 string `json:"acl,omitempty"`
	Versioning          string `json:"versioning,omitempty"`
	ExtranetEndpoint    string `json:"extranet_endpoint,omitempty"`
	IntranetEndpoint    string `json:"intranet_endpoint,omitempty"`
	CreationDate        string `json:"creation_date,omitempty"`
	BucketStatOK        bool   `json:"bucket_stat_ok"`
	BucketStatError     string `json:"bucket_stat_error,omitempty"`
	BucketInfoOK        bool   `json:"bucket_info_ok"`
	BucketInfoError     string `json:"bucket_info_error,omitempty"`
	TotalStorageBytes   int64  `json:"total_storage_bytes"`
	TotalObjectCount    int64  `json:"total_object_count"`
	StandardBytes       int64  `json:"standard_bytes"`
	StandardObjects     int64  `json:"standard_objects"`
	IABytes             int64  `json:"ia_bytes"`
	IAObjects           int64  `json:"ia_objects"`
	ArchiveBytes        int64  `json:"archive_bytes"`
	ArchiveObjects      int64  `json:"archive_objects"`
	ColdArchiveBytes    int64  `json:"cold_archive_bytes"`
	ColdArchiveObjects  int64  `json:"cold_archive_objects"`
	DeepColdBytes       int64  `json:"deep_cold_bytes"`
	DeepColdObjects     int64  `json:"deep_cold_objects"`
	MultipartUploads    int64  `json:"multipart_uploads"`
	MultipartParts      int64  `json:"multipart_parts"`
	DeleteMarkers       int64  `json:"delete_markers"`
	StatLastModified    string `json:"stat_last_modified,omitempty"`
	LogosPrefixBytes    int64  `json:"logos_prefix_bytes"`
	LogosPrefixObjects  int64  `json:"logos_prefix_objects"`
	LogosUsersBytes     int64  `json:"logos_users_bytes"`
	LogosUsersObjects   int64  `json:"logos_users_objects"`
	LogosSharesBytes    int64  `json:"logos_shares_bytes"`
	LogosSharesObjects  int64  `json:"logos_shares_objects"`
	LogosArtifactsBytes int64  `json:"logos_artifacts_bytes"`
	LogosUploadsBytes   int64  `json:"logos_uploads_bytes"`
	QueriedAt           string `json:"queried_at"`
}

// Store abstracts cloud object storage (Alibaba Cloud OSS in production, disabled/noop in local mode).
type Store interface {
	Enabled() bool
	Bucket() string
	Prefix() string
	Key(parts ...string) string
	Put(ctx context.Context, key string, data []byte, contentType string) error
	PutReader(ctx context.Context, key string, r io.Reader, size int64, contentType string) error
	PutFile(ctx context.Context, key, localPath, contentType string) error
	Get(ctx context.Context, key string) ([]byte, string, error)
	GetToFile(ctx context.Context, key, localPath string) error
	Head(ctx context.Context, key string) (ObjectInfo, error)
	Delete(ctx context.Context, key string) error
	Copy(ctx context.Context, srcKey, dstKey string) error
	List(ctx context.Context, prefix string) ([]ObjectInfo, error)
	DeletePrefix(ctx context.Context, prefix string) (int, int64, error)
	SumBytesCached(ctx context.Context, prefix string) int64
	InvalidatePrefix(prefix string)
	PresignGet(ctx context.Context, key string, ttl time.Duration) (string, error)
	QueryBucketStats(ctx context.Context, forceRefresh bool) BucketStats
}

// CleanKey normalizes slashes and rejects traversal segments.
func CleanKey(raw string) (string, error) {
	norm := strings.ReplaceAll(strings.TrimSpace(raw), "\\", "/")
	parts := strings.Split(norm, "/")
	clean := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		if p == "." || p == ".." {
			return "", ErrInvalidKey
		}
		clean = append(clean, p)
	}
	if len(clean) == 0 {
		return "", ErrInvalidKey
	}
	return strings.Join(clean, "/"), nil
}

// CleanPrefix normalizes a listing prefix and allows trailing slash semantics.
func CleanPrefix(raw string) (string, error) {
	norm := strings.ReplaceAll(strings.TrimSpace(raw), "\\", "/")
	trailing := strings.HasSuffix(norm, "/")
	parts := strings.Split(norm, "/")
	clean := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		if p == "." || p == ".." {
			return "", ErrInvalidKey
		}
		clean = append(clean, p)
	}
	if len(clean) == 0 {
		return "", nil
	}
	out := strings.Join(clean, "/")
	if trailing {
		out += "/"
	}
	return out, nil
}

// DetectContentType resolves MIME type by extension, falling back to sniffing data bytes.
func DetectContentType(key string, data []byte) string {
	ext := strings.ToLower(filepath.Ext(key))
	switch ext {
	case ".md":
		return "text/markdown; charset=utf-8"
	case ".json":
		return "application/json; charset=utf-8"
	case ".svg":
		return "image/svg+xml"
	case ".pdf":
		return "application/pdf"
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	}
	if ext != "" {
		if ct := mime.TypeByExtension(ext); ct != "" {
			return ct
		}
	}
	if len(data) > 0 {
		return http.DetectContentType(data)
	}
	return "application/octet-stream"
}

// DirMarkerName returns the sentinel object name used to persist empty virtual folders in OSS.
func DirMarkerName() string {
	return dirMarkerName
}

// IsDirMarker reports whether key is an internal empty-folder sentinel object.
func IsDirMarker(key string) bool {
	return strings.HasSuffix(key, "/"+dirMarkerName) || key == dirMarkerName
}

// NoopStore is returned when OSS credentials are not configured (local desktop / offline portable / unit tests).
type NoopStore struct{}

func (NoopStore) Enabled() bool                                     { return false }
func (NoopStore) Bucket() string                                    { return "" }
func (NoopStore) Prefix() string                                    { return "" }
func (NoopStore) Key(parts ...string) string                        { return strings.Join(parts, "/") }
func (NoopStore) Put(context.Context, string, []byte, string) error { return ErrNotFound }
func (NoopStore) PutReader(context.Context, string, io.Reader, int64, string) error {
	return ErrNotFound
}
func (NoopStore) PutFile(context.Context, string, string, string) error    { return ErrNotFound }
func (NoopStore) Get(context.Context, string) ([]byte, string, error)      { return nil, "", ErrNotFound }
func (NoopStore) GetToFile(context.Context, string, string) error          { return ErrNotFound }
func (NoopStore) Head(context.Context, string) (ObjectInfo, error)         { return ObjectInfo{}, ErrNotFound }
func (NoopStore) Delete(context.Context, string) error                     { return nil }
func (NoopStore) Copy(context.Context, string, string) error               { return ErrNotFound }
func (NoopStore) List(context.Context, string) ([]ObjectInfo, error)       { return nil, nil }
func (NoopStore) DeletePrefix(context.Context, string) (int, int64, error) { return 0, 0, nil }
func (NoopStore) SumBytesCached(context.Context, string) int64             { return 0 }
func (NoopStore) InvalidatePrefix(string)                                  {}
func (NoopStore) PresignGet(context.Context, string, time.Duration) (string, error) {
	return "", ErrNotFound
}
func (NoopStore) QueryBucketStats(context.Context, bool) BucketStats {
	return BucketStats{Enabled: false, QueriedAt: time.Now().UTC().Format(time.RFC3339)}
}

type cachedPrefixSum struct {
	bytes   int64
	expires time.Time
}

// OSSStore implements Store on top of Alibaba Cloud OSS Go SDK v2.
type OSSStore struct {
	client *oss.Client
	bucket string
	prefix string

	cacheTTL time.Duration
	cacheMu  sync.RWMutex
	cache    map[string]cachedPrefixSum

	statsMu      sync.RWMutex
	cachedStats  *BucketStats
	statsExpires time.Time
}

// Options configures OSSStore construction.
type Options struct {
	AccessKeyID     string
	AccessKeySecret string
	Bucket          string
	Region          string
	Endpoint        string
	Prefix          string
	UsePathStyle    bool
	CacheTTL        time.Duration
}

// NewFromConfig builds an OSSStore from config.Config if OSS env vars are set; otherwise returns NoopStore.
func NewFromConfig(cfg *config.Config) (Store, error) {
	if cfg == nil || !cfg.OSSEnabled() {
		return NoopStore{}, nil
	}
	snap := cfg.Snapshot()
	return NewOSSStore(Options{
		AccessKeyID:     snap.OSSAccessKeyID,
		AccessKeySecret: snap.OSSAccessKeySecret,
		Bucket:          snap.OSSBucket,
		Region:          snap.OSSRegion,
		Endpoint:        snap.OSSEndpoint,
		Prefix:          snap.OSSPrefix,
	})
}

// NewOSSStore initializes an authenticated Alibaba Cloud OSS v2 client.
func NewOSSStore(opts Options) (*OSSStore, error) {
	ak := strings.TrimSpace(opts.AccessKeyID)
	sk := strings.TrimSpace(opts.AccessKeySecret)
	bucket := strings.TrimSpace(opts.Bucket)
	region := strings.TrimSpace(opts.Region)
	endpoint := strings.TrimRight(strings.TrimSpace(opts.Endpoint), "/")
	prefix := strings.Trim(strings.TrimSpace(opts.Prefix), "/")
	if prefix == "" {
		prefix = "logos"
	}
	if ak == "" || sk == "" || bucket == "" || (region == "" && endpoint == "") {
		return nil, fmt.Errorf("OSS configuration incomplete (need access key, secret, bucket, and region/endpoint)")
	}
	if region == "" {
		region = "cn-chengdu"
	}
	ossCfg := oss.LoadDefaultConfig().
		WithCredentialsProvider(credentials.NewStaticCredentialsProvider(ak, sk)).
		WithRegion(region)
	if endpoint != "" {
		ossCfg = ossCfg.WithEndpoint(endpoint)
	}
	if opts.UsePathStyle {
		ossCfg = ossCfg.WithUsePathStyle(true)
	}
	ttl := opts.CacheTTL
	if ttl <= 0 {
		ttl = 30 * time.Second
	}
	return &OSSStore{
		client:   oss.NewClient(ossCfg),
		bucket:   bucket,
		prefix:   prefix,
		cacheTTL: ttl,
		cache:    map[string]cachedPrefixSum{},
	}, nil
}

func (s *OSSStore) Enabled() bool  { return s != nil && s.client != nil && s.bucket != "" }
func (s *OSSStore) Bucket() string { return s.bucket }
func (s *OSSStore) Prefix() string { return s.prefix }

// Key joins parts under the configured store prefix (e.g. "logos/users/<uid>/uploads/a.png").
func (s *OSSStore) Key(parts ...string) string {
	segs := make([]string, 0, len(parts)+1)
	if s.prefix != "" {
		segs = append(segs, s.prefix)
	}
	for _, p := range parts {
		trim := strings.Trim(strings.ReplaceAll(strings.TrimSpace(p), "\\", "/"), "/")
		if trim != "" {
			segs = append(segs, trim)
		}
	}
	k, err := CleanKey(strings.Join(segs, "/"))
	if err != nil {
		return ""
	}
	return k
}

func isOSSNotFound(err error) bool {
	if err == nil {
		return false
	}
	var svcErr *oss.ServiceError
	if errors.As(err, &svcErr) {
		if svcErr.StatusCode == http.StatusNotFound || svcErr.Code == "NoSuchKey" || svcErr.Code == "NoSuchBucket" {
			return true
		}
	}
	low := strings.ToLower(err.Error())
	return strings.Contains(low, "nosuchkey") || strings.Contains(low, "statuscode: 404") || strings.Contains(low, "status code: 404")
}

func (s *OSSStore) Put(ctx context.Context, key string, data []byte, contentType string) error {
	clean, err := CleanKey(key)
	if err != nil {
		return err
	}
	if strings.TrimSpace(contentType) == "" {
		contentType = DetectContentType(clean, data)
	}
	size := int64(len(data))
	_, err = s.client.PutObject(ctx, &oss.PutObjectRequest{
		Bucket:        oss.Ptr(s.bucket),
		Key:           oss.Ptr(clean),
		Body:          bytes.NewReader(data),
		ContentLength: oss.Ptr(size),
		ContentType:   oss.Ptr(contentType),
	})
	if err == nil {
		s.invalidateAncestors(clean)
	}
	return err
}

func (s *OSSStore) PutReader(ctx context.Context, key string, r io.Reader, size int64, contentType string) error {
	clean, err := CleanKey(key)
	if err != nil {
		return err
	}
	if strings.TrimSpace(contentType) == "" {
		contentType = DetectContentType(clean, nil)
	}
	req := &oss.PutObjectRequest{
		Bucket:      oss.Ptr(s.bucket),
		Key:         oss.Ptr(clean),
		Body:        r,
		ContentType: oss.Ptr(contentType),
	}
	if size >= 0 {
		req.ContentLength = oss.Ptr(size)
	}
	_, err = s.client.PutObject(ctx, req)
	if err == nil {
		s.invalidateAncestors(clean)
	}
	return err
}

func (s *OSSStore) PutFile(ctx context.Context, key, localPath, contentType string) error {
	clean, err := CleanKey(key)
	if err != nil {
		return err
	}
	f, err := os.Open(localPath)
	if err != nil {
		return err
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		return err
	}
	if strings.TrimSpace(contentType) == "" {
		head := make([]byte, 512)
		n, _ := f.Read(head)
		_, _ = f.Seek(0, io.SeekStart)
		contentType = DetectContentType(clean, head[:n])
	}
	return s.PutReader(ctx, clean, f, st.Size(), contentType)
}

func (s *OSSStore) Get(ctx context.Context, key string) ([]byte, string, error) {
	clean, err := CleanKey(key)
	if err != nil {
		return nil, "", err
	}
	res, err := s.client.GetObject(ctx, &oss.GetObjectRequest{
		Bucket: oss.Ptr(s.bucket),
		Key:    oss.Ptr(clean),
	})
	if err != nil {
		if isOSSNotFound(err) {
			return nil, "", ErrNotFound
		}
		return nil, "", err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, "", err
	}
	ct := ""
	if res.ContentType != nil {
		ct = *res.ContentType
	}
	if ct == "" {
		ct = DetectContentType(clean, data)
	}
	return data, ct, nil
}

func (s *OSSStore) GetToFile(ctx context.Context, key, localPath string) error {
	clean, err := CleanKey(key)
	if err != nil {
		return err
	}
	res, err := s.client.GetObject(ctx, &oss.GetObjectRequest{
		Bucket: oss.Ptr(s.bucket),
		Key:    oss.Ptr(clean),
	})
	if err != nil {
		if isOSSNotFound(err) {
			return ErrNotFound
		}
		return err
	}
	defer res.Body.Close()
	if err := os.MkdirAll(filepath.Dir(localPath), 0o755); err != nil {
		return err
	}
	out, err := os.Create(localPath)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, res.Body); err != nil {
		_ = out.Close()
		_ = os.Remove(localPath)
		return err
	}
	return out.Close()
}

func (s *OSSStore) Head(ctx context.Context, key string) (ObjectInfo, error) {
	clean, err := CleanKey(key)
	if err != nil {
		return ObjectInfo{}, err
	}
	res, err := s.client.HeadObject(ctx, &oss.HeadObjectRequest{
		Bucket: oss.Ptr(s.bucket),
		Key:    oss.Ptr(clean),
	})
	if err != nil {
		if isOSSNotFound(err) {
			return ObjectInfo{}, ErrNotFound
		}
		return ObjectInfo{}, err
	}
	info := ObjectInfo{Key: clean, Size: res.ContentLength}
	if res.ContentType != nil {
		info.ContentType = *res.ContentType
	}
	if res.LastModified != nil {
		info.LastModified = *res.LastModified
	}
	return info, nil
}

func (s *OSSStore) Delete(ctx context.Context, key string) error {
	clean, err := CleanKey(key)
	if err != nil {
		return err
	}
	_, err = s.client.DeleteObject(ctx, &oss.DeleteObjectRequest{
		Bucket: oss.Ptr(s.bucket),
		Key:    oss.Ptr(clean),
	})
	if err != nil && !isOSSNotFound(err) {
		return err
	}
	s.invalidateAncestors(clean)
	return nil
}

func (s *OSSStore) Copy(ctx context.Context, srcKey, dstKey string) error {
	srcClean, err := CleanKey(srcKey)
	if err != nil {
		return err
	}
	dstClean, err := CleanKey(dstKey)
	if err != nil {
		return err
	}
	_, err = s.client.CopyObject(ctx, &oss.CopyObjectRequest{
		Bucket:       oss.Ptr(s.bucket),
		Key:          oss.Ptr(dstClean),
		SourceBucket: oss.Ptr(s.bucket),
		SourceKey:    oss.Ptr(srcClean),
	})
	if err != nil {
		if isOSSNotFound(err) {
			return ErrNotFound
		}
		return err
	}
	s.invalidateAncestors(dstClean)
	return nil
}

func (s *OSSStore) List(ctx context.Context, prefix string) ([]ObjectInfo, error) {
	clean, err := CleanPrefix(prefix)
	if err != nil {
		return nil, err
	}
	out := make([]ObjectInfo, 0, 32)
	token := ""
	for {
		req := &oss.ListObjectsV2Request{
			Bucket:  oss.Ptr(s.bucket),
			MaxKeys: 1000,
		}
		if clean != "" {
			req.Prefix = oss.Ptr(clean)
		}
		if token != "" {
			req.ContinuationToken = oss.Ptr(token)
		}
		res, lErr := s.client.ListObjectsV2(ctx, req)
		if lErr != nil {
			if isOSSNotFound(lErr) {
				return out, nil
			}
			return nil, lErr
		}
		for _, obj := range res.Contents {
			k := ""
			if obj.Key != nil {
				k = *obj.Key
			}
			var lm time.Time
			if obj.LastModified != nil {
				lm = *obj.LastModified
			}
			out = append(out, ObjectInfo{
				Key:          k,
				Size:         obj.Size,
				LastModified: lm,
			})
		}
		if !res.IsTruncated || res.NextContinuationToken == nil || *res.NextContinuationToken == "" {
			break
		}
		token = *res.NextContinuationToken
	}
	return out, nil
}

func (s *OSSStore) DeletePrefix(ctx context.Context, prefix string) (int, int64, error) {
	objs, err := s.List(ctx, prefix)
	if err != nil {
		return 0, 0, err
	}
	removed := 0
	var freed int64
	for _, o := range objs {
		if err := s.Delete(ctx, o.Key); err != nil {
			return removed, freed, err
		}
		if !IsDirMarker(o.Key) {
			removed++
			freed += o.Size
		}
	}
	s.InvalidatePrefix(prefix)
	return removed, freed, nil
}

func (s *OSSStore) SumBytesCached(ctx context.Context, prefix string) int64 {
	clean, err := CleanPrefix(prefix)
	if err != nil {
		return 0
	}
	now := time.Now()
	s.cacheMu.RLock()
	if ent, ok := s.cache[clean]; ok && now.Before(ent.expires) {
		s.cacheMu.RUnlock()
		return ent.bytes
	}
	s.cacheMu.RUnlock()

	objs, err := s.List(ctx, clean)
	if err != nil {
		return 0
	}
	var total int64
	for _, o := range objs {
		if !IsDirMarker(o.Key) {
			total += o.Size
		}
	}
	s.cacheMu.Lock()
	s.cache[clean] = cachedPrefixSum{bytes: total, expires: now.Add(s.cacheTTL)}
	s.cacheMu.Unlock()
	return total
}

func (s *OSSStore) InvalidatePrefix(prefix string) {
	clean, err := CleanPrefix(prefix)
	if err != nil {
		return
	}
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	if clean == "" {
		clear(s.cache)
		return
	}
	for k := range s.cache {
		if strings.HasPrefix(k, clean) || strings.HasPrefix(clean, k) {
			delete(s.cache, k)
		}
	}
}

func (s *OSSStore) invalidateAncestors(key string) {
	s.cacheMu.Lock()
	defer s.cacheMu.Unlock()
	for k := range s.cache {
		if k == "" || strings.HasPrefix(key, k) {
			delete(s.cache, k)
		}
	}
}

func (s *OSSStore) PresignGet(ctx context.Context, key string, ttl time.Duration) (string, error) {
	clean, err := CleanKey(key)
	if err != nil {
		return "", err
	}
	if ttl <= 0 {
		ttl = 15 * time.Minute
	}
	res, err := s.client.Presign(ctx, &oss.GetObjectRequest{
		Bucket: oss.Ptr(s.bucket),
		Key:    oss.Ptr(clean),
	}, oss.PresignExpires(ttl))
	if err != nil {
		return "", err
	}
	return res.URL, nil
}

// QueryBucketStats fetches official Alibaba Cloud OSS bucket telemetry (GetBucketStat + GetBucketInfo)
// and computes Logos-prefix object breakdown, caching results for 60s unless forceRefresh is true.
func (s *OSSStore) QueryBucketStats(ctx context.Context, forceRefresh bool) BucketStats {
	now := time.Now().UTC()
	if !forceRefresh {
		s.statsMu.RLock()
		if s.cachedStats != nil && now.Before(s.statsExpires) {
			cp := *s.cachedStats
			s.statsMu.RUnlock()
			return cp
		}
		s.statsMu.RUnlock()
	}

	out := BucketStats{
		Enabled:   s.Enabled(),
		Bucket:    s.bucket,
		Prefix:    s.prefix,
		QueriedAt: now.Format(time.RFC3339),
	}
	if !out.Enabled {
		return out
	}

	// 1. Official Aliyun OSS GetBucketStat API
	if statRes, err := s.client.GetBucketStat(ctx, &oss.GetBucketStatRequest{
		Bucket: oss.Ptr(s.bucket),
	}); err == nil && statRes != nil {
		out.BucketStatOK = true
		out.TotalStorageBytes = statRes.Storage
		out.TotalObjectCount = statRes.ObjectCount
		out.StandardBytes = statRes.StandardStorage
		out.StandardObjects = statRes.StandardObjectCount
		out.IABytes = statRes.InfrequentAccessStorage
		out.IAObjects = statRes.InfrequentAccessObjectCount
		out.ArchiveBytes = statRes.ArchiveStorage
		out.ArchiveObjects = statRes.ArchiveObjectCount
		out.ColdArchiveBytes = statRes.ColdArchiveStorage
		out.ColdArchiveObjects = statRes.ColdArchiveObjectCount
		out.DeepColdBytes = statRes.DeepColdArchiveStorage
		out.DeepColdObjects = statRes.DeepColdArchiveObjectCount
		out.MultipartUploads = statRes.MultipartUploadCount
		out.MultipartParts = statRes.MultipartPartCount
		out.DeleteMarkers = statRes.DeleteMarkerCount
		if statRes.LastModifiedTime > 0 {
			out.StatLastModified = time.Unix(statRes.LastModifiedTime, 0).UTC().Format(time.RFC3339)
		}
	} else if err != nil {
		out.BucketStatError = err.Error()
	}

	// 2. Official Aliyun OSS GetBucketInfo API
	if infoRes, err := s.client.GetBucketInfo(ctx, &oss.GetBucketInfoRequest{
		Bucket: oss.Ptr(s.bucket),
	}); err == nil && infoRes != nil {
		out.BucketInfoOK = true
		bi := infoRes.BucketInfo
		if bi.Location != nil {
			out.Region = *bi.Location
		}
		if bi.StorageClass != nil {
			out.StorageClass = *bi.StorageClass
		}
		if bi.DataRedundancyType != nil {
			out.DataRedundancyType = *bi.DataRedundancyType
		}
		if bi.ACL != nil {
			out.ACL = *bi.ACL
		}
		if bi.Versioning != nil {
			out.Versioning = *bi.Versioning
		}
		if bi.ExtranetEndpoint != nil {
			out.ExtranetEndpoint = *bi.ExtranetEndpoint
		}
		if bi.IntranetEndpoint != nil {
			out.IntranetEndpoint = *bi.IntranetEndpoint
		}
		if bi.CreationDate != nil && !bi.CreationDate.IsZero() {
			out.CreationDate = bi.CreationDate.UTC().Format(time.RFC3339)
		}
	} else if err != nil {
		out.BucketInfoError = err.Error()
	}

	// 3. Exact Logos-prefix breakdown (works even if bucket-level GetBucketStat RAM action is restricted)
	rootPrefix := ""
	if s.prefix != "" {
		rootPrefix = s.prefix + "/"
	}
	if objs, lErr := s.List(ctx, rootPrefix); lErr == nil {
		usersPfx := rootPrefix + "users/"
		sharesPfx := rootPrefix + "shares/"
		artsPfx := rootPrefix + "artifacts/"
		upsPfx := rootPrefix + "uploads/"
		for _, o := range objs {
			if IsDirMarker(o.Key) {
				continue
			}
			out.LogosPrefixBytes += o.Size
			out.LogosPrefixObjects++
			switch {
			case strings.HasPrefix(o.Key, usersPfx):
				out.LogosUsersBytes += o.Size
				out.LogosUsersObjects++
			case strings.HasPrefix(o.Key, sharesPfx):
				out.LogosSharesBytes += o.Size
				out.LogosSharesObjects++
			case strings.HasPrefix(o.Key, artsPfx):
				out.LogosArtifactsBytes += o.Size
			case strings.HasPrefix(o.Key, upsPfx):
				out.LogosUploadsBytes += o.Size
			}
		}
	}

	s.statsMu.Lock()
	cp := out
	s.cachedStats = &cp
	s.statsExpires = now.Add(60 * time.Second)
	s.statsMu.Unlock()
	return out
}
