package ai

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/infovault"
)

func (a *Assistant) SetInfoVaultService(svc *infovault.Service) {
	a.infoVaultSvc = svc
}

func infovaultToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "infovault_get",
				"description": "读取用户的「信息匣」全部栏目、个人资料字段、卡片与证件及证书与奖项（若已设置密码锁定，将提示用户先解锁，绝不泄露明文密码或锁定的隐私内容）。",
				"parameters": map[string]any{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "infovault_upsert_section",
				"description": "在用户的「信息匣」中新增或重命名栏目。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"title"},
					"properties": map[string]any{
						"id":    map[string]any{"type": "string", "description": "已有栏目 ID（留空则新建）"},
						"title": map[string]any{"type": "string", "description": "栏目标题"},
						"kind":  map[string]any{"type": "string", "description": "personal | cards | certs | custom"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "infovault_delete_section",
				"description": "删除用户「信息匣」中的指定栏目（及其下条目）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"section_id"},
					"properties": map[string]any{
						"section_id": map[string]any{"type": "string", "description": "要删除的栏目 ID"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "infovault_upsert_item",
				"description": "在「信息匣」指定栏目中新增或更新一条信息卡片（如个人资料、身份证/银行卡、证书奖项），支持标签与分项字段（可填 resume_key 以便简历工具自动填充）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"section_id", "title"},
					"properties": map[string]any{
						"section_id": map[string]any{"type": "string"},
						"id":         map[string]any{"type": "string", "description": "已有条目 ID（留空新建）"},
						"title":      map[string]any{"type": "string"},
						"subtitle":   map[string]any{"type": "string"},
						"tags":       map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"notes":      map[string]any{"type": "string"},
						"fields": map[string]any{
							"type": "array",
							"items": map[string]any{
								"type": "object",
								"properties": map[string]any{
									"id":         map[string]any{"type": "string"},
									"label":      map[string]any{"type": "string"},
									"value":      map[string]any{"type": "string", "description": "单个值（若同时传入 values 则自动以首个非空值为准）"},
									"values":     map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "可选：支持同一字段保存多个值（如多个电话、多个邮箱或卡号）"},
									"field_type": map[string]any{"type": "string", "description": "可选：text/date/number/currency/phone/email/url/multiline/live_api"},
									"sensitive":  map[string]any{"type": "boolean"},
									"resume_key": map[string]any{"type": "string", "description": "可选：name/gender/birthdate/phone/email/location/school/degree/major/title/skills/summary"},
								},
							},
						},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "infovault_delete_item",
				"description": "删除用户「信息匣」指定栏目中的某一条信息卡片。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"section_id", "item_id"},
					"properties": map[string]any{
						"section_id": map[string]any{"type": "string"},
						"item_id":    map[string]any{"type": "string"},
					},
				},
			},
		},
	}
}

func isInfoVaultToolName(name string) bool {
	return strings.HasPrefix(name, "infovault_")
}

func (a *Assistant) handleInfoVaultToolCall(ownerID, name, rawArgs string) (string, error) {
	if a.infoVaultSvc == nil {
		return "", fmt.Errorf("信息匣服务未初始化")
	}
	view, err := a.infoVaultSvc.Get(ownerID)
	if err != nil {
		return "", err
	}
	if view.Locked || view.Data == nil {
		b, _ := json.Marshal(map[string]any{
			"ok":     false,
			"locked": true,
			"error":  "信息匣已设置密码锁定，请提醒用户先在「工作台 → 信息匣」输入密码解锁（解锁后 1 小时冷却期内可直接访问）。",
		})
		return string(b), nil
	}
	data := *view.Data
	now := time.Now().UTC().Format(time.RFC3339)

	switch name {
	case "infovault_get":
		b, _ := json.Marshal(map[string]any{
			"ok":             true,
			"has_password":   view.HasPassword,
			"unlocked_until": view.UnlockedUntil,
			"data":           data,
		})
		return string(b), nil

	case "infovault_upsert_section":
		var args struct {
			ID    string `json:"id"`
			Title string `json:"title"`
			Kind  string `json:"kind"`
		}
		if err := json.Unmarshal([]byte(rawArgs), &args); err != nil {
			return "", err
		}
		title := strings.TrimSpace(args.Title)
		if title == "" {
			return "", fmt.Errorf("栏目标题不能为空")
		}
		kind := strings.TrimSpace(args.Kind)
		if kind == "" {
			kind = "custom"
		}
		updated := false
		if sid := strings.TrimSpace(args.ID); sid != "" {
			for i := range data.Sections {
				if data.Sections[i].ID == sid {
					data.Sections[i].Title = title
					if args.Kind != "" {
						data.Sections[i].Kind = kind
					}
					updated = true
					break
				}
			}
		}
		var newID string
		if !updated {
			newID = "sec_" + uuid.NewString()[:8]
			data.Sections = append(data.Sections, infovault.Section{
				ID:    newID,
				Title: title,
				Kind:  kind,
				Items: []infovault.Item{},
			})
		} else {
			newID = strings.TrimSpace(args.ID)
		}
		saved, err := a.infoVaultSvc.Save(ownerID, data)
		if err != nil {
			return "", err
		}
		if a.eventHook != nil {
			a.eventHook(ownerID, "infovault_updated", map[string]any{"updated_at": saved.UpdatedAt})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "section_id": newID, "updated": updated})
		return string(b), nil

	case "infovault_delete_section":
		var args struct {
			SectionID string `json:"section_id"`
		}
		if err := json.Unmarshal([]byte(rawArgs), &args); err != nil {
			return "", err
		}
		next := make([]infovault.Section, 0, len(data.Sections))
		removed := false
		for _, sec := range data.Sections {
			if sec.ID == strings.TrimSpace(args.SectionID) {
				removed = true
				continue
			}
			next = append(next, sec)
		}
		if !removed {
			return "", fmt.Errorf("未找到栏目 %s", args.SectionID)
		}
		data.Sections = next
		saved, err := a.infoVaultSvc.Save(ownerID, data)
		if err != nil {
			return "", err
		}
		if a.eventHook != nil {
			a.eventHook(ownerID, "infovault_updated", map[string]any{"updated_at": saved.UpdatedAt})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "deleted": args.SectionID})
		return string(b), nil

	case "infovault_upsert_item":
		var args struct {
			SectionID string            `json:"section_id"`
			ID        string            `json:"id"`
			Title     string            `json:"title"`
			Subtitle  string            `json:"subtitle"`
			Tags      []string          `json:"tags"`
			Notes     string            `json:"notes"`
			Fields    []infovault.Field `json:"fields"`
		}
		if err := json.Unmarshal([]byte(rawArgs), &args); err != nil {
			return "", err
		}
		secIdx := -1
		for i := range data.Sections {
			if data.Sections[i].ID == strings.TrimSpace(args.SectionID) {
				secIdx = i
				break
			}
		}
		if secIdx < 0 {
			return "", fmt.Errorf("未找到栏目 %s", args.SectionID)
		}
		itemID := strings.TrimSpace(args.ID)
		if itemID == "" {
			itemID = "item_" + uuid.NewString()[:8]
		}
		cleanFields := make([]infovault.Field, 0, len(args.Fields))
		for _, f := range args.Fields {
			fid := strings.TrimSpace(f.ID)
			if fid == "" {
				fid = "f_" + uuid.NewString()[:6]
			}
			cf := infovault.Field{
				ID:        fid,
				Label:     strings.TrimSpace(f.Label),
				Value:     f.Value,
				Values:    f.Values,
				FieldType: strings.TrimSpace(f.FieldType),
				Sensitive: f.Sensitive,
				ResumeKey: strings.TrimSpace(f.ResumeKey),
			}
			infovault.NormalizeFieldValues(&cf)
			cleanFields = append(cleanFields, cf)
		}
		cleanTags := make([]string, 0, len(args.Tags))
		tagSet := map[string]bool{}
		for _, tg := range data.TagsLibrary {
			tagSet[tg] = true
		}
		for _, tg := range args.Tags {
			tg = strings.TrimSpace(tg)
			if tg != "" {
				cleanTags = append(cleanTags, tg)
				if !tagSet[tg] {
					tagSet[tg] = true
					data.TagsLibrary = append(data.TagsLibrary, tg)
				}
			}
		}
		item := infovault.Item{
			ID:          itemID,
			Title:       strings.TrimSpace(args.Title),
			Subtitle:    strings.TrimSpace(args.Subtitle),
			Tags:        cleanTags,
			Fields:      cleanFields,
			Attachments: []infovault.Attachment{},
			Notes:       args.Notes,
			UpdatedAt:   now,
		}
		replaced := false
		for j := range data.Sections[secIdx].Items {
			if data.Sections[secIdx].Items[j].ID == itemID {
				item.Attachments = data.Sections[secIdx].Items[j].Attachments
				data.Sections[secIdx].Items[j] = item
				replaced = true
				break
			}
		}
		if !replaced {
			data.Sections[secIdx].Items = append(data.Sections[secIdx].Items, item)
		}
		saved, err := a.infoVaultSvc.Save(ownerID, data)
		if err != nil {
			return "", err
		}
		if a.eventHook != nil {
			a.eventHook(ownerID, "infovault_updated", map[string]any{"updated_at": saved.UpdatedAt})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "item_id": itemID, "updated": replaced})
		return string(b), nil

	case "infovault_delete_item":
		var args struct {
			SectionID string `json:"section_id"`
			ItemID    string `json:"item_id"`
		}
		if err := json.Unmarshal([]byte(rawArgs), &args); err != nil {
			return "", err
		}
		secIdx := -1
		for i := range data.Sections {
			if data.Sections[i].ID == strings.TrimSpace(args.SectionID) {
				secIdx = i
				break
			}
		}
		if secIdx < 0 {
			return "", fmt.Errorf("未找到栏目 %s", args.SectionID)
		}
		nextItems := make([]infovault.Item, 0, len(data.Sections[secIdx].Items))
		removed := false
		for _, it := range data.Sections[secIdx].Items {
			if it.ID == strings.TrimSpace(args.ItemID) {
				removed = true
				continue
			}
			nextItems = append(nextItems, it)
		}
		if !removed {
			return "", fmt.Errorf("未找到条目 %s", args.ItemID)
		}
		data.Sections[secIdx].Items = nextItems
		saved, err := a.infoVaultSvc.Save(ownerID, data)
		if err != nil {
			return "", err
		}
		if a.eventHook != nil {
			a.eventHook(ownerID, "infovault_updated", map[string]any{"updated_at": saved.UpdatedAt})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "deleted": args.ItemID})
		return string(b), nil
	}
	return "", fmt.Errorf("未知的信息匣工具: %s", name)
}
