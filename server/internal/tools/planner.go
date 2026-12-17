package tools

import (
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"regexp"
	"strings"
)

type PlanItem struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Status    string   `json:"status"` // "todo" | "doing" | "done"
	Time      string   `json:"time,omitempty"`
	EndTime   string   `json:"end_time,omitempty"`
	Repeat    string   `json:"repeat,omitempty"` // "once" | "daily" | "weekdays" | "weekly" | "monthly" | "hourly"
	Priority  string   `json:"priority,omitempty"` // "high" | "medium" | "low"
	Tags      []string `json:"tags,omitempty"`
	Note      string   `json:"note,omitempty"`
	SchedID   string   `json:"sched_id,omitempty"`
	LineIndex int      `json:"line_index"`
}

var rePlanTaskLine = regexp.MustCompile(`^\s*[-*+]\s+\[([ xX~-])\]\s+(.+)$`)
var rePlanFence = regexp.MustCompile(`^\s*(?:` + "`{3,}|~{3,})")

func stablePlanLineID(lineIndex int, title string) string {
	h := sha1.Sum([]byte(fmt.Sprintf("%d:%s", lineIndex, strings.TrimSpace(title))))
	return "pl_" + hex.EncodeToString(h[:4])
}

func cleanPlanTitleText(raw string) string {
	s := strings.TrimSpace(raw)
	if strings.HasPrefix(s, "**") && strings.HasSuffix(s, "**") && len(s) >= 4 {
		s = strings.TrimSpace(s[2 : len(s)-2])
	}
	return s
}

func normalizePlanStatus(mark string) string {
	switch strings.ToLower(strings.TrimSpace(mark)) {
	case "x", "done", "completed":
		return "done"
	case "~", "-", "doing", "in_progress":
		return "doing"
	default:
		return "todo"
	}
}

func statusMarkForPlan(status string) string {
	switch normalizePlanStatus(status) {
	case "done":
		return "x"
	case "doing":
		return "~"
	default:
		return " "
	}
}

// ParsePlanDocument extracts structured PlanItems from any .plan.md document,
// leaving all prose, headings, LaTeX, diagrams, and code blocks intact.
func ParsePlanDocument(content string) []PlanItem {
	norm := strings.ReplaceAll(strings.ReplaceAll(content, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(norm, "\n")
	var items []PlanItem
	inFence := false
	for idx, rawLine := range lines {
		if rePlanFence.MatchString(rawLine) {
			inFence = !inFence
			continue
		}
		if inFence {
			continue
		}
		m := rePlanTaskLine.FindStringSubmatch(rawLine)
		if len(m) != 3 {
			continue
		}
		status := normalizePlanStatus(m[1])
		body := strings.TrimSpace(m[2])
		parts := strings.Split(body, "|")
		title := cleanPlanTitleText(parts[0])
		if title == "" {
			continue
		}
		item := PlanItem{
			Title:     title,
			Status:    status,
			LineIndex: idx,
		}
		for _, segRaw := range parts[1:] {
			seg := strings.TrimSpace(segRaw)
			if seg == "" {
				continue
			}
			low := strings.ToLower(seg)
			switch {
			case strings.HasPrefix(low, "@time "):
				item.Time = strings.TrimSpace(seg[6:])
			case strings.HasPrefix(low, "@end "):
				item.EndTime = strings.TrimSpace(seg[5:])
			case strings.HasPrefix(low, "@repeat "):
				item.Repeat = strings.ToLower(strings.TrimSpace(seg[8:]))
			case strings.HasPrefix(low, "@priority "):
				item.Priority = strings.ToLower(strings.TrimSpace(seg[10:]))
			case strings.HasPrefix(low, "@tags "):
				for _, tg := range strings.Split(strings.TrimSpace(seg[6:]), ",") {
					tg = strings.TrimSpace(tg)
					if tg != "" {
						item.Tags = append(item.Tags, tg)
					}
				}
			case strings.HasPrefix(low, "@note "):
				item.Note = strings.TrimSpace(seg[6:])
			case strings.HasPrefix(low, "@sched "):
				item.SchedID = strings.TrimSpace(seg[7:])
			case strings.HasPrefix(low, "@id "):
				item.ID = strings.TrimSpace(seg[4:])
			}
		}
		if item.ID == "" {
			item.ID = stablePlanLineID(idx, item.Title)
		}
		items = append(items, item)
	}
	return items
}

// SerializePlanItemLine formats a PlanItem back into readable GFM + attribute line syntax.
func SerializePlanItemLine(it PlanItem) string {
	var b strings.Builder
	b.WriteString("- [")
	b.WriteString(statusMarkForPlan(it.Status))
	b.WriteString("] **")
	b.WriteString(strings.ReplaceAll(strings.TrimSpace(it.Title), "|", "/"))
	b.WriteString("**")
	if t := strings.TrimSpace(it.Time); t != "" {
		b.WriteString(" | @time ")
		b.WriteString(t)
	}
	if et := strings.TrimSpace(it.EndTime); et != "" {
		b.WriteString(" | @end ")
		b.WriteString(et)
	}
	if r := strings.TrimSpace(it.Repeat); r != "" && r != "once" {
		b.WriteString(" | @repeat ")
		b.WriteString(r)
	}
	if p := strings.TrimSpace(it.Priority); p != "" {
		b.WriteString(" | @priority ")
		b.WriteString(p)
	}
	if len(it.Tags) > 0 {
		b.WriteString(" | @tags ")
		b.WriteString(strings.Join(it.Tags, ","))
	}
	if n := strings.TrimSpace(it.Note); n != "" {
		cleanNote := strings.ReplaceAll(strings.ReplaceAll(n, "\n", " "), "|", "/")
		b.WriteString(" | @note ")
		b.WriteString(cleanNote)
	}
	if s := strings.TrimSpace(it.SchedID); s != "" {
		b.WriteString(" | @sched ")
		b.WriteString(s)
	}
	if id := strings.TrimSpace(it.ID); id != "" {
		b.WriteString(" | @id ")
		b.WriteString(id)
	}
	return b.String()
}

func UpsertPlanItemInDoc(docContent string, item PlanItem) (string, PlanItem) {
	norm := strings.ReplaceAll(strings.ReplaceAll(docContent, "\r\n", "\n"), "\r", "\n")
	if strings.TrimSpace(norm) == "" {
		norm = DefaultPlanDocTemplate("我的计划表")
	}
	existing := ParsePlanDocument(norm)
	lines := strings.Split(norm, "\n")

	if item.ID != "" {
		for _, ex := range existing {
			if ex.ID == item.ID && ex.LineIndex >= 0 && ex.LineIndex < len(lines) {
				if item.Title == "" {
					item.Title = ex.Title
				}
				if item.Status == "" {
					item.Status = ex.Status
				}
				lines[ex.LineIndex] = SerializePlanItemLine(item)
				item.LineIndex = ex.LineIndex
				return strings.Join(lines, "\n"), item
			}
		}
	}

	if item.Status == "" {
		item.Status = "todo"
	}
	if item.ID == "" {
		item.ID = stablePlanLineID(len(lines), item.Title)
	}
	newLine := SerializePlanItemLine(item)

	// Insert right after last existing task item if present, else append cleanly
	insertIdx := -1
	if len(existing) > 0 {
		insertIdx = existing[len(existing)-1].LineIndex + 1
	} else {
		for i, ln := range lines {
			if strings.Contains(ln, "## 日程") || strings.Contains(strings.ToLower(ln), "## schedule") {
				insertIdx = i + 1
				break
			}
		}
	}
	if insertIdx >= 0 && insertIdx <= len(lines) {
		head := append([]string{}, lines[:insertIdx]...)
		head = append(head, newLine)
		head = append(head, lines[insertIdx:]...)
		item.LineIndex = insertIdx
		return strings.Join(head, "\n"), item
	}
	if len(lines) > 0 && strings.TrimSpace(lines[len(lines)-1]) != "" {
		lines = append(lines, "")
	}
	item.LineIndex = len(lines)
	lines = append(lines, newLine)
	return strings.Join(lines, "\n"), item
}

func TogglePlanItemInDoc(docContent, itemID, nextStatus string) (string, bool) {
	items := ParsePlanDocument(docContent)
	norm := strings.ReplaceAll(strings.ReplaceAll(docContent, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(norm, "\n")
	for _, it := range items {
		if it.ID == itemID || strings.EqualFold(it.Title, strings.TrimSpace(itemID)) {
			it.Status = normalizePlanStatus(nextStatus)
			if it.LineIndex >= 0 && it.LineIndex < len(lines) {
				lines[it.LineIndex] = SerializePlanItemLine(it)
				return strings.Join(lines, "\n"), true
			}
		}
	}
	return docContent, false
}

func DeletePlanItemInDoc(docContent, itemID string) (string, bool) {
	items := ParsePlanDocument(docContent)
	norm := strings.ReplaceAll(strings.ReplaceAll(docContent, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(norm, "\n")
	for _, it := range items {
		if it.ID == itemID || strings.EqualFold(it.Title, strings.TrimSpace(itemID)) {
			if it.LineIndex >= 0 && it.LineIndex < len(lines) {
				out := append([]string{}, lines[:it.LineIndex]...)
				out = append(out, lines[it.LineIndex+1:]...)
				return strings.Join(out, "\n"), true
			}
		}
	}
	return docContent, false
}

func BindPlanItemSchedulerInDoc(docContent, itemID, schedID string) (string, *PlanItem, bool) {
	items := ParsePlanDocument(docContent)
	norm := strings.ReplaceAll(strings.ReplaceAll(docContent, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(norm, "\n")
	for _, it := range items {
		if it.ID == itemID || strings.EqualFold(it.Title, strings.TrimSpace(itemID)) {
			it.SchedID = strings.TrimSpace(schedID)
			if it.LineIndex >= 0 && it.LineIndex < len(lines) {
				lines[it.LineIndex] = SerializePlanItemLine(it)
				copyIt := it
				return strings.Join(lines, "\n"), &copyIt, true
			}
		}
	}
	return docContent, nil, false
}

func DefaultPlanDocTemplate(title string) string {
	ttl := strings.TrimSpace(title)
	if ttl == "" {
		ttl = "我的计划表"
	}
	return fmt.Sprintf(`# %s

> 计划表（.plan.md）支持与标准 Markdown 笔记、公式及科学图表自由混排；计划项可设定时间、优先级、备注，并直接绑定「定时任务」。

## 日程计划

- [ ] **规划本周学习与研发重点** | @priority high | @note 整理核心目标并在完成后复盘
`, ttl)
}
