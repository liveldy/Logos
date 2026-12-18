package share

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"logos-server/internal/kb"
	"logos-server/internal/locks"
)

type ShareCollectionDoc struct {
	Title     string   `json:"title"`
	Path      string   `json:"path,omitempty"`
	Content   string   `json:"content"`
	Tags      []string `json:"tags,omitempty"`
	WordCount int      `json:"word_count,omitempty"`
}

type ShareCollectionBook struct {
	Title       string         `json:"title"`
	Author      string         `json:"author,omitempty"`
	Cover       string         `json:"cover,omitempty"`
	Description string         `json:"description,omitempty"`
	Tags        []string       `json:"tags,omitempty"`
	Chapters    []ShareChapter `json:"chapters"`
}

type ShareCollectionMeta struct {
	Cover  string                `json:"cover,omitempty"`
	Author string                `json:"author,omitempty"`
	Tags   []string              `json:"tags,omitempty"`
	Books  []ShareCollectionBook `json:"books"`
	Docs   []ShareCollectionDoc  `json:"docs"`
}

type CreateCollectionInput struct {
	SourceCollectionID string                `json:"source_collection_id"`
	Title              string                `json:"title"`
	Author             string                `json:"author"`
	Cover              string                `json:"cover"`
	Description        string                `json:"description"`
	Tags               []string              `json:"tags"`
	Books              []ShareCollectionBook `json:"books"`
	Docs               []ShareCollectionDoc  `json:"docs"`
}

func (m *Manager) loadCollectionFromKB(ownerID, colID string) (*kb.Collection, *ShareCollectionMeta, error) {
	if m.kbMgr == nil || strings.TrimSpace(colID) == "" {
		return nil, nil, ErrInvalid
	}
	if protected, _ := m.kbMgr.IsCollectionShareProtected(ownerID, colID); protected {
		return nil, nil, locks.ErrShareLockedForbidden
	}
	col, books, bookDocs, standaloneDocs, err := m.kbMgr.GetActiveCollectionContentOrdered(ownerID, colID)
	if err != nil {
		return nil, nil, err
	}
	meta := &ShareCollectionMeta{
		Cover:  col.Cover,
		Author: col.Author,
		Tags:   normalizeTags(col.Tags),
		Books:  make([]ShareCollectionBook, 0, len(books)),
		Docs:   make([]ShareCollectionDoc, 0, len(standaloneDocs)),
	}
	for _, b := range books {
		docs := bookDocs[b.ID]
		chapters := make([]ShareChapter, 0, len(docs))
		for _, d := range docs {
			chapters = append(chapters, ShareChapter{
				Title:     d.Title,
				GroupName: d.GroupName,
				Path:      d.Path,
				Content:   d.Content,
				Tags:      normalizeTags(d.Tags),
				WordCount: d.WordCount,
			})
		}
		meta.Books = append(meta.Books, ShareCollectionBook{
			Title:       b.Title,
			Author:      b.Author,
			Cover:       b.Cover,
			Description: b.Description,
			Tags:        normalizeTags(b.Tags),
			Chapters:    chapters,
		})
	}
	for _, d := range standaloneDocs {
		meta.Docs = append(meta.Docs, ShareCollectionDoc{
			Title:     d.Title,
			Path:      d.Path,
			Content:   d.Content,
			Tags:      normalizeTags(d.Tags),
			WordCount: d.WordCount,
		})
	}
	return col, meta, nil
}

func (m *Manager) normalizeAndSnapshotCollection(shareID, snapshotOwnerID string, inMeta ShareCollectionMeta, existingAssetsBytes int64) (*ShareCollectionMeta, int, int, int64, error) {
	copied := map[string]string{}
	runningBytes := existingAssetsBytes
	outBooks := make([]ShareCollectionBook, 0, len(inMeta.Books))
	totalDocs := 0

	for bIdx, b := range inMeta.Books {
		bTitle := strings.TrimSpace(b.Title)
		if bTitle == "" {
			bTitle = fmt.Sprintf("书籍 %d", bIdx+1)
		}
		cleanBookCover := strings.TrimSpace(b.Cover)
		if cleanBookCover != "" {
			san, cErr := kb.SanitizeCoverValue(cleanBookCover, "")
			if cErr != nil {
				return nil, 0, 0, 0, fmt.Errorf("%w: %v", ErrInvalid, cErr)
			}
			cleanBookCover = san
		}
		outCh := make([]ShareChapter, 0, len(b.Chapters))
		for cIdx, ch := range b.Chapters {
			chTitle := strings.TrimSpace(ch.Title)
			if chTitle == "" {
				chTitle = inferMarkdownTitle(ch.Content, fmt.Sprintf("第 %d 章", cIdx+1))
			}
			md := ch.Content
			runningBytes += int64(len(md))
			if runningBytes > MaxShareBytes {
				return nil, 0, 0, 0, ErrTooLarge
			}
			if snapshotOwnerID != "" {
				var err error
				md, err = m.snapshotArtifacts(shareID, snapshotOwnerID, md, copied, &runningBytes)
				if err != nil {
					return nil, 0, 0, 0, err
				}
			}
			wc := ch.WordCount
			if wc <= 0 {
				wc = utf8.RuneCountInString(md)
			}
			outCh = append(outCh, ShareChapter{
				Title:     chTitle,
				GroupName: strings.TrimSpace(ch.GroupName),
				Path:      strings.TrimSpace(ch.Path),
				Content:   md,
				Tags:      normalizeTags(ch.Tags),
				WordCount: wc,
			})
			totalDocs++
		}
		outBooks = append(outBooks, ShareCollectionBook{
			Title:       bTitle,
			Author:      strings.TrimSpace(b.Author),
			Cover:       cleanBookCover,
			Description: strings.TrimSpace(b.Description),
			Tags:        normalizeTags(b.Tags),
			Chapters:    outCh,
		})
	}

	outDocs := make([]ShareCollectionDoc, 0, len(inMeta.Docs))
	for dIdx, d := range inMeta.Docs {
		dTitle := strings.TrimSpace(d.Title)
		if dTitle == "" {
			dTitle = inferMarkdownTitle(d.Content, fmt.Sprintf("独立文档 %d", dIdx+1))
		}
		md := d.Content
		runningBytes += int64(len(md))
		if runningBytes > MaxShareBytes {
			return nil, 0, 0, 0, ErrTooLarge
		}
		if snapshotOwnerID != "" {
			var err error
			md, err = m.snapshotArtifacts(shareID, snapshotOwnerID, md, copied, &runningBytes)
			if err != nil {
				return nil, 0, 0, 0, err
			}
		}
		wc := d.WordCount
		if wc <= 0 {
			wc = utf8.RuneCountInString(md)
		}
		outDocs = append(outDocs, ShareCollectionDoc{
			Title:     dTitle,
			Path:      strings.TrimSpace(d.Path),
			Content:   md,
			Tags:      normalizeTags(d.Tags),
			WordCount: wc,
		})
		totalDocs++
	}

	if totalDocs == 0 && len(outBooks) == 0 {
		return nil, 0, 0, 0, fmt.Errorf("%w: collection must contain at least one book or document", ErrInvalid)
	}

	cover := strings.TrimSpace(inMeta.Cover)
	if !looksLikeImageCover(cover) {
	outer:
		for _, b := range outBooks {
			if looksLikeImageCover(b.Cover) {
				cover = b.Cover
				break outer
			}
			for _, ch := range b.Chapters {
				if img := extractFirstImageURLFromMarkdown(ch.Content); img != "" {
					cover = img
					break outer
				}
			}
		}
		if !looksLikeImageCover(cover) {
			for _, d := range outDocs {
				if img := extractFirstImageURLFromMarkdown(d.Content); img != "" {
					cover = img
					break
				}
			}
		}
	}

	outMeta := &ShareCollectionMeta{
		Cover:  cover,
		Author: strings.TrimSpace(inMeta.Author),
		Tags:   normalizeTags(inMeta.Tags),
		Books:  outBooks,
		Docs:   outDocs,
	}
	metaJSON, err := json.Marshal(outMeta)
	if err != nil {
		return nil, 0, 0, 0, err
	}
	assetsDir := filepath.Join(m.itemDir(shareID), "assets")
	totalBytes := int64(len(metaJSON)) + sumDirBytes(assetsDir)
	if totalBytes > MaxShareBytes {
		return nil, 0, 0, 0, ErrTooLarge
	}
	if err := os.MkdirAll(m.itemDir(shareID), 0o755); err != nil {
		return nil, 0, 0, 0, err
	}
	if err := os.WriteFile(filepath.Join(m.itemDir(shareID), "collection.json"), metaJSON, 0o644); err != nil {
		return nil, 0, 0, 0, err
	}
	return outMeta, len(outBooks), totalDocs, totalBytes, nil
}

func (m *Manager) CreateCollectionWithOptions(authorID, authorName string, in CreateCollectionInput, opts CreateOptions) (*ShareItem, error) {
	title := strings.TrimSpace(in.Title)
	colAuthor := strings.TrimSpace(in.Author)
	cover := strings.TrimSpace(in.Cover)
	desc := strings.TrimSpace(in.Description)
	tags := normalizeTags(in.Tags)
	books := in.Books
	docs := in.Docs

	if in.SourceCollectionID != "" && len(books) == 0 && len(docs) == 0 {
		col, kbMeta, err := m.loadCollectionFromKB(authorID, in.SourceCollectionID)
		if err != nil {
			return nil, err
		}
		if title == "" {
			title = col.Title
		}
		if colAuthor == "" {
			colAuthor = col.Author
		}
		if cover == "" {
			cover = col.Cover
		}
		if desc == "" {
			desc = col.Description
		}
		if len(tags) == 0 {
			tags = normalizeTags(col.Tags)
		}
		books = kbMeta.Books
		docs = kbMeta.Docs
	}
	if title == "" {
		return nil, fmt.Errorf("%w: collection title is required", ErrInvalid)
	}
	if len(books) == 0 && len(docs) == 0 {
		return nil, fmt.Errorf("%w: collection must contain at least one book or document", ErrInvalid)
	}
	if colAuthor == "" {
		colAuthor = normalizeAuthor(authorName)
	}
	cleanCover, cErr := kb.SanitizeCoverValue(cover, "")
	if cErr != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalid, cErr)
	}
	cover = cleanCover

	id := "shr_" + strings.ReplaceAll(uuid.NewString(), "-", "")[:16]
	dir := m.itemDir(id)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}

	outMeta, bookCount, totalDocs, totalBytes, err := m.normalizeAndSnapshotCollection(id, authorID, ShareCollectionMeta{
		Cover:  cover,
		Author: colAuthor,
		Tags:   tags,
		Books:  books,
		Docs:   docs,
	}, 0)
	if err != nil {
		_ = os.RemoveAll(dir)
		return nil, err
	}

	now := time.Now().Format(time.RFC3339)
	status := StatusPending
	reviewedBy := ""
	reviewedAt := ""
	if opts.AutoApprove {
		status = StatusApproved
		reviewedBy = strings.TrimSpace(opts.ReviewerName)
		if reviewedBy == "" {
			reviewedBy = "管理员直通免审"
		}
		reviewedAt = now
	}
	item := &ShareItem{
		ID:                 id,
		Kind:               KindCollection,
		Title:              title,
		Description:        desc,
		Tags:               tags,
		AuthorID:           authorID,
		AuthorName:         normalizeAuthor(colAuthor),
		PublisherName:      normalizeAuthor(authorName),
		Status:             status,
		ReviewedBy:         reviewedBy,
		ReviewedAt:         reviewedAt,
		SizeBytes:          totalBytes,
		MimeType:           "application/zip",
		FileExt:            ".zip",
		BookCount:          bookCount,
		ChapterCount:       totalDocs,
		Cover:              outMeta.Cover,
		SourceCollectionID: strings.TrimSpace(in.SourceCollectionID),
		CreatedAt:          now,
		UpdatedAt:          now,
		CollectionMeta:     outMeta,
	}
	if err := m.insertRow(item); err != nil {
		_ = os.RemoveAll(dir)
		return nil, err
	}
	m.recordApprovedContribution(item)
	m.attachPublisherName(item)
	m.notifyChanged("create", item.ID, item.AuthorID, item.Status, status == StatusApproved)
	return item, nil
}

func (m *Manager) buildCollectionZip(item *ShareItem) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	var readme strings.Builder
	readme.WriteString("# " + item.Title + "\n\n")
	if item.Description != "" {
		readme.WriteString(item.Description + "\n\n")
	}
	readme.WriteString(fmt.Sprintf("- 作者：%s\n- 来源：知明Logos 共享区（合集）\n- 书籍数：%d · 文档数：%d\n\n", item.AuthorName, item.BookCount, item.ChapterCount))

	usedNames := map[string]int{}
	uniqueZipPath := func(raw string) string {
		if cnt := usedNames[raw]; cnt > 0 {
			ext := filepath.Ext(raw)
			raw = fmt.Sprintf("%s_%d%s", strings.TrimSuffix(raw, ext), cnt+1, ext)
		}
		usedNames[raw]++
		return raw
	}

	if item.CollectionMeta != nil {
		if len(item.CollectionMeta.Books) > 0 {
			readme.WriteString("## 包含书籍\n\n")
			for _, b := range item.CollectionMeta.Books {
				bDir := sanitizeFilename(b.Title)
				readme.WriteString(fmt.Sprintf("### %s (%d 章)\n\n", b.Title, len(b.Chapters)))
				for idx, ch := range b.Chapters {
					groupFolder := ""
					if strings.TrimSpace(ch.GroupName) != "" {
						groupFolder = sanitizeFilename(ch.GroupName)
					}
					chBase := sanitizeFilename(ch.Title)
					if !strings.HasSuffix(strings.ToLower(chBase), ".md") {
						chBase += ".md"
					}
					zipPath := bDir + "/" + chBase
					relDepth := "../assets/"
					if groupFolder != "" {
						zipPath = bDir + "/" + groupFolder + "/" + chBase
						relDepth = "../../assets/"
					}
					zipPath = uniqueZipPath(zipPath)
					readme.WriteString(fmt.Sprintf("%d. [%s](%s)\n", idx+1, ch.Title, zipPath))
					md := shareAssetURLRe.ReplaceAllStringFunc(ch.Content, func(full string) string {
						sub := shareAssetURLRe.FindStringSubmatch(full)
						if len(sub) == 3 && sub[1] == item.ID {
							return relDepth + sub[2]
						}
						return full
					})
					w, err := zw.Create(zipPath)
					if err != nil {
						return nil, err
					}
					if _, err := w.Write([]byte(md)); err != nil {
						return nil, err
					}
				}
				readme.WriteString("\n")
			}
		}
		if len(item.CollectionMeta.Docs) > 0 {
			readme.WriteString("## 独立文档\n\n")
			for idx, d := range item.CollectionMeta.Docs {
				dBase := sanitizeFilename(d.Title)
				if !strings.HasSuffix(strings.ToLower(dBase), ".md") {
					dBase += ".md"
				}
				zipPath := uniqueZipPath(dBase)
				readme.WriteString(fmt.Sprintf("%d. [%s](%s)\n", idx+1, d.Title, zipPath))
				md := rewriteShareAssetsForZip(item.ID, d.Content, false)
				w, err := zw.Create(zipPath)
				if err != nil {
					return nil, err
				}
				if _, err := w.Write([]byte(md)); err != nil {
					return nil, err
				}
			}
		}
	}

	rw, err := zw.Create("README.md")
	if err != nil {
		return nil, err
	}
	if _, err := rw.Write([]byte(readme.String())); err != nil {
		return nil, err
	}

	assetsDir := filepath.Join(m.itemDir(item.ID), "assets")
	if entries, err := os.ReadDir(assetsDir); err == nil {
		for _, ent := range entries {
			if ent.IsDir() {
				continue
			}
			b, err := os.ReadFile(filepath.Join(assetsDir, ent.Name()))
			if err != nil {
				continue
			}
			aw, err := zw.Create("assets/" + ent.Name())
			if err != nil {
				return nil, err
			}
			if _, err := aw.Write(b); err != nil {
				return nil, err
			}
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func (m *Manager) importCollectionToCloudKB(item *ShareItem, targetUserID, targetCollectionID string, remapAssets func(string) string) (map[string]any, error) {
	cover := item.Cover
	if cover == "" {
		cover = "prism"
	}
	colAuthor := item.AuthorName
	if item.CollectionMeta != nil && item.CollectionMeta.Author != "" {
		colAuthor = item.CollectionMeta.Author
	}

	var col *kb.Collection
	var err error
	updated := false
	if strings.TrimSpace(targetCollectionID) != "" {
		col, err = m.kbMgr.UpdateCollectionFor(targetUserID, targetCollectionID, item.Title, colAuthor, cover, item.Description, item.Tags)
		if err != nil {
			return nil, err
		}
		updated = true
		// Replace books/standalone docs originating from this share while keeping unrelated personal notes
		existingBooks, _ := m.kbMgr.ListBooksFor(targetUserID)
		for _, eb := range existingBooks {
			if eb.CollectionID == col.ID && eb.SourceShareID == item.ID {
				_ = m.kbMgr.DeleteBookFor(targetUserID, eb.ID, true)
			}
		}
		existingDocs, _ := m.kbMgr.ListFor(targetUserID)
		for _, ed := range existingDocs {
			if ed.CollectionID == col.ID && ed.BookID == "" && ed.SourceShareID == item.ID {
				_ = m.kbMgr.DeleteFor(targetUserID, ed.ID)
			}
		}
	} else {
		col, err = m.kbMgr.CreateCollectionFor(targetUserID, item.Title, colAuthor, cover, item.Description, item.Tags)
		if err != nil {
			return nil, err
		}
	}

	booksImported := 0
	docsImported := 0
	if item.CollectionMeta != nil {
		for _, bMeta := range item.CollectionMeta.Books {
			bCover := bMeta.Cover
			if bCover == "" {
				bCover = cover
			}
			bAuthor := bMeta.Author
			if bAuthor == "" {
				bAuthor = colAuthor
			}
			nb, bErr := m.kbMgr.CreateBookInCollectionFor(targetUserID, col.ID, bMeta.Title, bAuthor, bCover, bMeta.Description, bMeta.Tags)
			if bErr != nil {
				continue
			}
			_ = m.kbMgr.SetBookShareSourceFor(targetUserID, nb.ID, item.ID, item.UpdatedAt)
			booksImported++
			for cIdx, ch := range bMeta.Chapters {
				md := remapAssets(ch.Content)
				p := strings.TrimSpace(ch.Path)
				if p == "" {
					p = fmt.Sprintf("chapter-%02d-%s.md", cIdx+1, sanitizeFilename(ch.Title))
				}
				if d, dErr := m.kbMgr.CreateDocInCollectionFor(targetUserID, col.ID, nb.ID, ch.GroupName, p, ch.Title, md, ch.Tags, "共享合集导入"); dErr == nil {
					_ = m.kbMgr.SetDocShareSourceFor(targetUserID, d.ID, item.ID, item.UpdatedAt)
					docsImported++
				}
			}
		}
		for dIdx, dMeta := range item.CollectionMeta.Docs {
			md := remapAssets(dMeta.Content)
			p := strings.TrimSpace(dMeta.Path)
			if p == "" {
				p = fmt.Sprintf("doc-%02d-%s.md", dIdx+1, sanitizeFilename(dMeta.Title))
			}
			if d, dErr := m.kbMgr.CreateDocInCollectionFor(targetUserID, col.ID, "", "", p, dMeta.Title, md, dMeta.Tags, "共享合集导入"); dErr == nil {
				_ = m.kbMgr.SetDocShareSourceFor(targetUserID, d.ID, item.ID, item.UpdatedAt)
				docsImported++
			}
		}
	}

	_ = m.kbMgr.SetCollectionShareSourceFor(targetUserID, col.ID, item.ID, item.UpdatedAt)
	col.SourceShareID = item.ID
	col.SourceShareUpdatedAt = item.UpdatedAt
	col.BookCount = booksImported
	return map[string]any{
		"kind":           KindCollection,
		"collection":     col,
		"books_imported": booksImported,
		"docs_imported":  docsImported,
		"updated":        updated,
	}, nil
}

func (m *Manager) SyncCollectionFromShare(ownerID, colID string) (map[string]any, error) {
	c, err := m.kbMgr.GetActiveCollectionFor(ownerID, colID)
	if err != nil {
		if err == kb.ErrArchived {
			return nil, err
		}
		return nil, ErrNotFound
	}
	if strings.TrimSpace(c.SourceShareID) == "" {
		return nil, fmt.Errorf("%w: 该合集未关联共享区来源", ErrInvalid)
	}
	return m.ImportToCloudKBWithTargetCollection(c.SourceShareID, ownerID, c.ID, "", "")
}
