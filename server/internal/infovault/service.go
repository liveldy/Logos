package infovault

import (
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"logos-server/internal/db"
)

var (
	ErrLocked        = errors.New("信息匣已设置密码锁定，请先输入密码解锁")
	ErrWrongPassword = errors.New("信息匣密码不正确")
)

const cooldownDuration = time.Hour

type Service struct {
	store *db.Store
}

func NewService(store *db.Store) *Service {
	return &Service{store: store}
}

type Field struct {
	ID        string          `json:"id"`
	Label     string          `json:"label"`
	Value     string          `json:"value"`
	Values    []string        `json:"values,omitempty"`
	FieldType string          `json:"field_type,omitempty"`
	Sensitive bool            `json:"sensitive,omitempty"`
	LiveAPI   json.RawMessage `json:"live_api,omitempty"`
	ResumeKey string          `json:"resume_key,omitempty"`
}

// NormalizeFieldValues keeps Field.Value (primary/first non-empty value) and Field.Values
// synchronized for backward compatibility with single-value records and clients.
func NormalizeFieldValues(f *Field) {
	if f == nil {
		return
	}
	if len(f.Values) > 0 {
		primary := ""
		for _, v := range f.Values {
			if strings.TrimSpace(v) != "" {
				primary = v
				break
			}
		}
		if primary == "" {
			primary = f.Values[0]
		}
		f.Value = primary
		return
	}
	if f.Value != "" {
		f.Values = []string{f.Value}
	} else {
		f.Values = nil
	}
}

func normalizeDataFields(d *Data) {
	if d == nil {
		return
	}
	for si := range d.Sections {
		for ii := range d.Sections[si].Items {
			for fi := range d.Sections[si].Items[ii].Fields {
				NormalizeFieldValues(&d.Sections[si].Items[ii].Fields[fi])
			}
		}
	}
}

type PresetField struct {
	Label     string `json:"label"`
	FieldType string `json:"field_type,omitempty"`
	Sensitive bool   `json:"sensitive,omitempty"`
	ResumeKey string `json:"resume_key,omitempty"`
}

type Preset struct {
	ID          string        `json:"id"`
	Name        string        `json:"name"`
	Subtitle    string        `json:"subtitle,omitempty"`
	SectionKind string        `json:"section_kind,omitempty"`
	Tags        []string      `json:"tags"`
	Fields      []PresetField `json:"fields"`
}

type Attachment struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	URL  string `json:"url"`
	Kind string `json:"kind"` // image | file
}

type Item struct {
	ID          string       `json:"id"`
	Title       string       `json:"title"`
	Subtitle    string       `json:"subtitle,omitempty"`
	Tags        []string     `json:"tags"`
	Fields      []Field      `json:"fields"`
	Attachments []Attachment `json:"attachments"`
	Notes       string       `json:"notes,omitempty"`
	UpdatedAt   string       `json:"updated_at,omitempty"`
}

type Section struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Kind  string `json:"kind"` // personal | cards | certs | custom
	Icon  string `json:"icon,omitempty"`
	Items []Item `json:"items"`
}

type Data struct {
	Version     int       `json:"version"`
	Sections    []Section `json:"sections"`
	TagsLibrary []string  `json:"tags_library"`
	Presets     []Preset  `json:"presets,omitempty"`
	UpdatedAt   string    `json:"updated_at"`
}

type StatusView struct {
	HasPassword   bool   `json:"has_password"`
	Locked        bool   `json:"locked"`
	UnlockedUntil int64  `json:"unlocked_until,omitempty"`
	UpdatedAt     string `json:"updated_at,omitempty"`
	Data          *Data  `json:"data,omitempty"`
}

func DefaultData() Data {
	now := time.Now().UTC().Format(time.RFC3339)
	return Data{
		Version:     1,
		UpdatedAt:   now,
		TagsLibrary: []string{"常用", "身份", "银行", "学历", "技能", "竞赛", "求职"},
		Sections: []Section{
			{
				ID:    "sec_personal",
				Title: "个人信息",
				Kind:  "personal",
				Icon:  "user",
				Items: []Item{
					{
						ID:          "item_basic_profile",
						Title:       "基本资料",
						Subtitle:    "常用联系与教育背景",
						Tags:        []string{"常用", "求职"},
						Attachments: []Attachment{},
						UpdatedAt:   now,
						Fields: []Field{
							{ID: "f_name", Label: "姓名", ResumeKey: "name"},
							{ID: "f_gender", Label: "性别", ResumeKey: "gender"},
							{ID: "f_birth", Label: "出生日期", ResumeKey: "birthdate"},
							{ID: "f_phone", Label: "手机号", ResumeKey: "phone"},
							{ID: "f_email", Label: "电子邮箱", ResumeKey: "email"},
							{ID: "f_loc", Label: "所在城市 / 地址", ResumeKey: "location"},
							{ID: "f_school", Label: "毕业院校", ResumeKey: "school"},
							{ID: "f_degree", Label: "学历", ResumeKey: "degree"},
							{ID: "f_major", Label: "专业", ResumeKey: "major"},
							{ID: "f_target", Label: "求职意向 / 职称", ResumeKey: "title"},
							{ID: "f_skills", Label: "技能特长", ResumeKey: "skills"},
							{ID: "f_summary", Label: "个人简介 / 自我评价", ResumeKey: "summary"},
						},
					},
				},
			},
			{
				ID:    "sec_cards",
				Title: "卡片与证件",
				Kind:  "cards",
				Icon:  "card",
				Items: []Item{
					{
						ID:          "item_id_card_tpl",
						Title:       "身份证",
						Subtitle:    "可上传正反面图片并在下方分项快速复制",
						Tags:        []string{"身份", "常用"},
						Attachments: []Attachment{},
						UpdatedAt:   now,
						Fields: []Field{
							{ID: "fc_no", Label: "证件号码", Sensitive: true},
							{ID: "fc_org", Label: "签发机关"},
							{ID: "fc_valid", Label: "有效期限"},
							{ID: "fc_addr", Label: "户籍地址"},
						},
					},
				},
			},
			{
				ID:    "sec_certs",
				Title: "证书与奖项",
				Kind:  "certs",
				Icon:  "award",
				Items: []Item{},
			},
		},
	}
}

func hashPassword(pw string) string {
	sum := sha256.Sum256([]byte("logos-infovault-pw-v1:" + pw))
	return hex.EncodeToString(sum[:])
}

func (s *Service) checkUnlocked(ownerID string, hasPw bool) (bool, int64) {
	if !hasPw {
		return true, 0
	}
	var exp int64
	err := s.store.DB.QueryRow(`SELECT unlocked_until FROM unlock_cooldowns WHERE owner_id = ? AND target_kind = 'infovault' AND target_key = ?`, ownerID, ownerID).Scan(&exp)
	if err != nil {
		return false, 0
	}
	if time.Now().Unix() < exp {
		return true, exp
	}
	return false, 0
}

func (s *Service) grantCooldown(ownerID string) int64 {
	exp := time.Now().Add(cooldownDuration).Unix()
	_, _ = s.store.DB.Exec(`
		INSERT INTO unlock_cooldowns (owner_id, target_kind, target_key, unlocked_until)
		VALUES (?, 'infovault', ?, ?)
		ON CONFLICT(owner_id, target_kind, target_key) DO UPDATE SET unlocked_until = excluded.unlocked_until
	`, ownerID, ownerID, exp)
	return exp
}

func (s *Service) loadRow(ownerID string) (Data, string, string, error) {
	var raw, pwHash, updatedAt string
	err := s.store.DB.QueryRow(`SELECT data_json, password_hash, updated_at FROM user_infovaults WHERE owner_id = ?`, ownerID).Scan(&raw, &pwHash, &updatedAt)
	if err == sql.ErrNoRows {
		def := DefaultData()
		b, _ := json.Marshal(def)
		now := def.UpdatedAt
		_, _ = s.store.DB.Exec(`INSERT OR IGNORE INTO user_infovaults (owner_id, data_json, password_hash, updated_at) VALUES (?, ?, '', ?)`, ownerID, string(b), now)
		return def, "", now, nil
	}
	if err != nil {
		return DefaultData(), "", "", err
	}
	var d Data
	if err := json.Unmarshal([]byte(raw), &d); err != nil || len(d.Sections) == 0 {
		d = DefaultData()
	}
	if d.TagsLibrary == nil {
		d.TagsLibrary = []string{}
	}
	normalizeDataFields(&d)
	return d, pwHash, updatedAt, nil
}

func (s *Service) Get(ownerID string) (*StatusView, error) {
	d, pwHash, updatedAt, err := s.loadRow(ownerID)
	if err != nil {
		return nil, err
	}
	hasPw := strings.TrimSpace(pwHash) != ""
	unlocked, exp := s.checkUnlocked(ownerID, hasPw)
	if hasPw && !unlocked {
		return &StatusView{
			HasPassword: true,
			Locked:      true,
			UpdatedAt:   updatedAt,
		}, nil
	}
	return &StatusView{
		HasPassword:   hasPw,
		Locked:        false,
		UnlockedUntil: exp,
		UpdatedAt:     updatedAt,
		Data:          &d,
	}, nil
}

func (s *Service) Save(ownerID string, d Data) (*StatusView, error) {
	_, pwHash, _, err := s.loadRow(ownerID)
	if err != nil {
		return nil, err
	}
	hasPw := strings.TrimSpace(pwHash) != ""
	unlocked, exp := s.checkUnlocked(ownerID, hasPw)
	if hasPw && !unlocked {
		return nil, ErrLocked
	}
	if d.Version <= 0 {
		d.Version = 1
	}
	if len(d.Sections) == 0 {
		d.Sections = DefaultData().Sections
	}
	if d.TagsLibrary == nil {
		d.TagsLibrary = []string{}
	}
	normalizeDataFields(&d)
	now := time.Now().UTC().Format(time.RFC3339)
	d.UpdatedAt = now
	raw, err := json.Marshal(d)
	if err != nil {
		return nil, err
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO user_infovaults (owner_id, data_json, password_hash, updated_at)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(owner_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
	`, ownerID, string(raw), pwHash, now); err != nil {
		return nil, err
	}
	return &StatusView{
		HasPassword:   hasPw,
		Locked:        false,
		UnlockedUntil: exp,
		UpdatedAt:     now,
		Data:          &d,
	}, nil
}

func (s *Service) Unlock(ownerID, password string) (*StatusView, error) {
	d, pwHash, updatedAt, err := s.loadRow(ownerID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(pwHash) == "" {
		return &StatusView{HasPassword: false, Locked: false, UpdatedAt: updatedAt, Data: &d}, nil
	}
	cand := hashPassword(password)
	if subtle.ConstantTimeCompare([]byte(cand), []byte(pwHash)) != 1 {
		return nil, ErrWrongPassword
	}
	exp := s.grantCooldown(ownerID)
	return &StatusView{
		HasPassword:   true,
		Locked:        false,
		UnlockedUntil: exp,
		UpdatedAt:     updatedAt,
		Data:          &d,
	}, nil
}

func (s *Service) SetPassword(ownerID, oldPassword, newPassword string) (*StatusView, error) {
	d, pwHash, _, err := s.loadRow(ownerID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(pwHash) != "" {
		if unlocked, _ := s.checkUnlocked(ownerID, true); !unlocked {
			if subtle.ConstantTimeCompare([]byte(hashPassword(oldPassword)), []byte(pwHash)) != 1 {
				return nil, ErrWrongPassword
			}
		}
	}
	newPw := strings.TrimSpace(newPassword)
	if len(newPw) < 4 {
		return nil, fmt.Errorf("密码长度至少为 4 位")
	}
	nextHash := hashPassword(newPw)
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`UPDATE user_infovaults SET password_hash = ?, updated_at = ? WHERE owner_id = ?`, nextHash, now, ownerID); err != nil {
		return nil, err
	}
	exp := s.grantCooldown(ownerID)
	return &StatusView{
		HasPassword:   true,
		Locked:        false,
		UnlockedUntil: exp,
		UpdatedAt:     now,
		Data:          &d,
	}, nil
}

func (s *Service) RemovePassword(ownerID, password string) (*StatusView, error) {
	d, pwHash, _, err := s.loadRow(ownerID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(pwHash) != "" {
		if unlocked, _ := s.checkUnlocked(ownerID, true); !unlocked {
			if subtle.ConstantTimeCompare([]byte(hashPassword(password)), []byte(pwHash)) != 1 {
				return nil, ErrWrongPassword
			}
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = s.store.DB.Exec(`UPDATE user_infovaults SET password_hash = '', updated_at = ? WHERE owner_id = ?`, now, ownerID)
	_, _ = s.store.DB.Exec(`DELETE FROM unlock_cooldowns WHERE owner_id = ? AND target_kind = 'infovault' AND target_key = ?`, ownerID, ownerID)
	return &StatusView{
		HasPassword: false,
		Locked:      false,
		UpdatedAt:   now,
		Data:        &d,
	}, nil
}

func (s *Service) LockNow(ownerID string) error {
	_, _ = s.store.DB.Exec(`DELETE FROM unlock_cooldowns WHERE owner_id = ? AND target_kind = 'infovault' AND target_key = ?`, ownerID, ownerID)
	return nil
}
