package social

import (
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/db"
)

type UserProfile struct {
	ID             string `json:"id"`
	Username       string `json:"username"`
	DisplayName    string `json:"display_name"`
	AvatarURL      string `json:"avatar_url,omitempty"`
	MembershipTier string `json:"membership_tier,omitempty"`
}

type FriendEntry struct {
	ID             string         `json:"id"`
	FriendID       string         `json:"friend_id"`
	Username       string         `json:"username"`
	DisplayName    string         `json:"display_name"`
	AvatarURL      string         `json:"avatar_url,omitempty"`
	MembershipTier string         `json:"membership_tier,omitempty"`
	Remark         string         `json:"remark,omitempty"`
	UnreadCount    int            `json:"unread_count,omitempty"`
	LastMessage    *DirectMessage `json:"last_message,omitempty"`
	CreatedAt      string         `json:"created_at"`
}

type FriendRequest struct {
	ID         string       `json:"id"`
	FromUserID string       `json:"from_user_id"`
	ToUserID   string       `json:"to_user_id"`
	Message    string       `json:"message"`
	Status     string       `json:"status"`
	CreatedAt  string       `json:"created_at"`
	UpdatedAt  string       `json:"updated_at"`
	FromUser   *UserProfile `json:"from_user,omitempty"`
	ToUser     *UserProfile `json:"to_user,omitempty"`
}

type Overview struct {
	Me                  *UserProfile    `json:"me"`
	Friends             []FriendEntry   `json:"friends"`
	IncomingRequests    []FriendRequest `json:"incoming_requests"`
	OutgoingRequests    []FriendRequest `json:"outgoing_requests"`
	PendingCount        int             `json:"pending_count"`
	TotalUnreadMessages int             `json:"total_unread_messages"`
}

type Service struct {
	store  *db.Store
	notify func(evt string, users []string, data map[string]any)
}

func NewService(store *db.Store, notify func(evt string, users []string, data map[string]any)) *Service {
	return &Service{store: store, notify: notify}
}

func (s *Service) emit(users []string, action string) {
	if s.notify == nil || len(users) == 0 {
		return
	}
	s.notify("friends_updated", users, map[string]any{"action": action})
}

func isValidAccount(uid string) bool {
	uid = strings.TrimSpace(uid)
	return uid != "" && !strings.HasPrefix(uid, "client_")
}

func (s *Service) GetUserProfiles(ids []string) map[string]UserProfile {
	res := make(map[string]UserProfile)
	if s == nil || s.store == nil || len(ids) == 0 {
		return res
	}
	seen := map[string]bool{}
	clean := make([]string, 0, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id != "" && !seen[id] {
			seen[id] = true
			clean = append(clean, id)
		}
	}
	if len(clean) == 0 {
		return res
	}
	placeholders := make([]string, len(clean))
	args := make([]any, len(clean))
	for i, id := range clean {
		placeholders[i] = "?"
		args[i] = id
	}
	q := `SELECT id, COALESCE(username, ''), COALESCE(display_name, ''), COALESCE(avatar_url, ''), COALESCE(membership_tier, 'arche')
	      FROM users WHERE id IN (` + strings.Join(placeholders, ",") + `)`
	rows, err := s.store.DB.Query(q, args...)
	if err != nil {
		return res
	}
	defer rows.Close()
	for rows.Next() {
		var u UserProfile
		if rows.Scan(&u.ID, &u.Username, &u.DisplayName, &u.AvatarURL, &u.MembershipTier) == nil {
			if u.DisplayName == "" {
				u.DisplayName = u.Username
			}
			if u.DisplayName == "" {
				u.DisplayName = u.ID
			}
			res[u.ID] = u
		}
	}
	return res
}

func (s *Service) LookupUser(actorUID, query string) (*UserProfile, []UserProfile, error) {
	if !isValidAccount(actorUID) {
		return nil, nil, fmt.Errorf("请先登录云端账号后再使用好友系统")
	}
	q := strings.TrimSpace(query)
	if q == "" {
		return nil, nil, fmt.Errorf("请输入要查找的用户 ID 或昵称")
	}
	// Exact ID lookup first
	var exact UserProfile
	err := s.store.DB.QueryRow(`
		SELECT id, COALESCE(username, ''), COALESCE(display_name, ''), COALESCE(avatar_url, ''), COALESCE(membership_tier, 'arche')
		FROM users WHERE id = ? LIMIT 1
	`, q).Scan(&exact.ID, &exact.Username, &exact.DisplayName, &exact.AvatarURL, &exact.MembershipTier)
	if err == nil {
		if exact.DisplayName == "" {
			exact.DisplayName = exact.Username
		}
		if exact.DisplayName == "" {
			exact.DisplayName = exact.ID
		}
		return &exact, []UserProfile{exact}, nil
	}
	if len([]rune(q)) < 2 {
		return nil, nil, fmt.Errorf("未找到精确匹配的用户 ID：%s", q)
	}
	like := "%" + q + "%"
	rows, err := s.store.DB.Query(`
		SELECT id, COALESCE(username, ''), COALESCE(display_name, ''), COALESCE(avatar_url, ''), COALESCE(membership_tier, 'arche')
		FROM users
		WHERE id != ? AND (LOWER(username) = LOWER(?) OR display_name LIKE ? OR username LIKE ?)
		ORDER BY CASE WHEN LOWER(username) = LOWER(?) THEN 0 ELSE 1 END, updated_at DESC
		LIMIT 12
	`, actorUID, q, like, like, q)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	var list []UserProfile
	for rows.Next() {
		var u UserProfile
		if rows.Scan(&u.ID, &u.Username, &u.DisplayName, &u.AvatarURL, &u.MembershipTier) == nil {
			if u.DisplayName == "" {
				u.DisplayName = u.Username
			}
			if u.DisplayName == "" {
				u.DisplayName = u.ID
			}
			list = append(list, u)
		}
	}
	if len(list) == 0 {
		return nil, []UserProfile{}, fmt.Errorf("未找到匹配的用户：%s", q)
	}
	first := list[0]
	return &first, list, nil
}

func (s *Service) AreFriends(uidA, uidB string) bool {
	if !isValidAccount(uidA) || !isValidAccount(uidB) || uidA == uidB {
		return false
	}
	var cnt int
	_ = s.store.DB.QueryRow(`SELECT COUNT(*) FROM friendships WHERE user_id = ? AND friend_id = ?`, uidA, uidB).Scan(&cnt)
	return cnt > 0
}

func (s *Service) GetOverview(uid string) (*Overview, error) {
	if !isValidAccount(uid) {
		return nil, fmt.Errorf("请先登录 Holos 云端账号")
	}
	profMap := s.GetUserProfiles([]string{uid})
	me, ok := profMap[uid]
	if !ok {
		return nil, fmt.Errorf("当前用户信息不存在")
	}

	out := &Overview{
		Me:               &me,
		Friends:          []FriendEntry{},
		IncomingRequests: []FriendRequest{},
		OutgoingRequests: []FriendRequest{},
	}

	rows, err := s.store.DB.Query(`
		SELECT f.id, f.friend_id, COALESCE(f.remark, ''), f.created_at,
		       COALESCE(u.username, ''), COALESCE(u.display_name, ''), COALESCE(u.avatar_url, ''), COALESCE(u.membership_tier, 'arche')
		FROM friendships f
		JOIN users u ON u.id = f.friend_id
		WHERE f.user_id = ?
		ORDER BY f.created_at DESC
	`, uid)
	if err == nil {
		for rows.Next() {
			var fe FriendEntry
			if rows.Scan(&fe.ID, &fe.FriendID, &fe.Remark, &fe.CreatedAt, &fe.Username, &fe.DisplayName, &fe.AvatarURL, &fe.MembershipTier) == nil {
				if fe.DisplayName == "" {
					fe.DisplayName = fe.Username
				}
				if fe.DisplayName == "" {
					fe.DisplayName = fe.FriendID
				}
				out.Friends = append(out.Friends, fe)
			}
		}
		_ = rows.Close()
	}

	// Hydrate unread counts and latest message preview sequentially (single SQLite connection safe)
	unreadBySender, totalUnread := s.unreadCountsMap(uid)
	out.TotalUnreadMessages = totalUnread
	for i := range out.Friends {
		fid := out.Friends[i].FriendID
		out.Friends[i].UnreadCount = unreadBySender[fid]
		if last := s.latestMessageWith(uid, fid); last != nil {
			out.Friends[i].LastMessage = last
		}
	}

	reqRows, rErr := s.store.DB.Query(`
		SELECT id, from_user_id, to_user_id, message, status, created_at, updated_at
		FROM friend_requests
		WHERE (to_user_id = ? OR from_user_id = ?) AND status = 'pending'
		ORDER BY created_at DESC
	`, uid, uid)
	var peerIDs []string
	var rawReqs []FriendRequest
	if rErr == nil {
		for reqRows.Next() {
			var r FriendRequest
			if reqRows.Scan(&r.ID, &r.FromUserID, &r.ToUserID, &r.Message, &r.Status, &r.CreatedAt, &r.UpdatedAt) == nil {
				rawReqs = append(rawReqs, r)
				peerIDs = append(peerIDs, r.FromUserID, r.ToUserID)
			}
		}
		_ = reqRows.Close()
	}
	peers := s.GetUserProfiles(peerIDs)
	for _, r := range rawReqs {
		if fu, ok := peers[r.FromUserID]; ok {
			cp := fu
			r.FromUser = &cp
		}
		if tu, ok := peers[r.ToUserID]; ok {
			cp := tu
			r.ToUser = &cp
		}
		if r.ToUserID == uid {
			out.IncomingRequests = append(out.IncomingRequests, r)
		} else {
			out.OutgoingRequests = append(out.OutgoingRequests, r)
		}
	}
	out.PendingCount = len(out.IncomingRequests)
	return out, nil
}

func (s *Service) SendRequest(fromUID, toUID, message string) (*FriendRequest, error) {
	if !isValidAccount(fromUID) {
		return nil, fmt.Errorf("请先登录后再添加好友")
	}
	toUID = strings.TrimSpace(toUID)
	if toUID == "" {
		return nil, fmt.Errorf("目标用户 ID 不能为空")
	}
	if fromUID == toUID {
		return nil, fmt.Errorf("不能添加自己为好友")
	}
	peers := s.GetUserProfiles([]string{fromUID, toUID})
	if _, ok := peers[toUID]; !ok {
		return nil, fmt.Errorf("用户 ID 不存在：%s", toUID)
	}
	if s.AreFriends(fromUID, toUID) {
		return nil, fmt.Errorf("你们已经是好友了")
	}

	now := time.Now().UTC().Format(time.RFC3339)

	// If recipient already sent us a pending request, accept cleanly!
	var revID string
	if err := s.store.DB.QueryRow(`
		SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ? AND status = 'pending' LIMIT 1
	`, toUID, fromUID).Scan(&revID); err == nil && revID != "" {
		if err := s.RespondRequest(fromUID, revID, "accept"); err != nil {
			return nil, err
		}
		fu := peers[fromUID]
		tu := peers[toUID]
		return &FriendRequest{
			ID:         revID,
			FromUserID: toUID,
			ToUserID:   fromUID,
			Message:    strings.TrimSpace(message),
			Status:     "accepted",
			CreatedAt:  now,
			UpdatedAt:  now,
			FromUser:   &tu,
			ToUser:     &fu,
		}, nil
	}

	var existingID string
	err := s.store.DB.QueryRow(`
		SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ? AND status = 'pending' LIMIT 1
	`, fromUID, toUID).Scan(&existingID)
	msg := strings.TrimSpace(message)
	if len([]rune(msg)) > 160 {
		msg = string([]rune(msg)[:160])
	}
	if err == nil && existingID != "" {
		_, _ = s.store.DB.Exec(`UPDATE friend_requests SET message = ?, updated_at = ? WHERE id = ?`, msg, now, existingID)
		s.emit([]string{fromUID, toUID}, "request_updated")
		fu := peers[fromUID]
		tu := peers[toUID]
		return &FriendRequest{
			ID:         existingID,
			FromUserID: fromUID,
			ToUserID:   toUID,
			Message:    msg,
			Status:     "pending",
			CreatedAt:  now,
			UpdatedAt:  now,
			FromUser:   &fu,
			ToUser:     &tu,
		}, nil
	}

	req := &FriendRequest{
		ID:         uuid.NewString(),
		FromUserID: fromUID,
		ToUserID:   toUID,
		Message:    msg,
		Status:     "pending",
		CreatedAt:  now,
		UpdatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO friend_requests (id, from_user_id, to_user_id, message, status, created_at, updated_at)
		VALUES (?, ?, ?, ?, 'pending', ?, ?)
	`, req.ID, req.FromUserID, req.ToUserID, req.Message, now, now); err != nil {
		return nil, err
	}
	if fu, ok := peers[fromUID]; ok {
		req.FromUser = &fu
	}
	if tu, ok := peers[toUID]; ok {
		req.ToUser = &tu
	}
	s.emit([]string{fromUID, toUID}, "request_sent")
	senderName := fromUID
	if fu, ok := peers[fromUID]; ok && fu.DisplayName != "" {
		senderName = fu.DisplayName
	}
	_, _ = s.CreateNotification(toUID, "friend_request", "新的好友申请", fmt.Sprintf("%s 请求添加你为 Logos 好友：%s", senderName, firstNonEmptyStr(msg, "希望与你连接")), map[string]any{
		"request_id":   req.ID,
		"from_user_id": fromUID,
		"from_name":    senderName,
	})
	return req, nil
}

func (s *Service) RespondRequest(uid, reqID, action string) error {
	if !isValidAccount(uid) {
		return fmt.Errorf("未登录")
	}
	action = strings.ToLower(strings.TrimSpace(action))
	if action != "accept" && action != "reject" {
		return fmt.Errorf("无效操作，仅支持 accept 或 reject")
	}
	var fromUID, toUID, status string
	err := s.store.DB.QueryRow(`SELECT from_user_id, to_user_id, status FROM friend_requests WHERE id = ?`, reqID).Scan(&fromUID, &toUID, &status)
	if err == sql.ErrNoRows {
		return fmt.Errorf("好友申请不存在")
	}
	if err != nil {
		return err
	}
	if toUID != uid {
		return fmt.Errorf("无权处理该好友申请")
	}
	if status != "pending" {
		return fmt.Errorf("该申请已处理")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	nextStatus := "rejected"
	if action == "accept" {
		nextStatus = "accepted"
	}

	tx, err := s.store.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`UPDATE friend_requests SET status = ?, updated_at = ? WHERE id = ?`, nextStatus, now, reqID); err != nil {
		return err
	}
	if action == "accept" {
		if _, err := tx.Exec(`
			INSERT INTO friendships (id, user_id, friend_id, remark, created_at)
			VALUES (?, ?, ?, '', ?)
			ON CONFLICT(user_id, friend_id) DO NOTHING
		`, uuid.NewString(), fromUID, toUID, now); err != nil {
			return err
		}
		if _, err := tx.Exec(`
			INSERT INTO friendships (id, user_id, friend_id, remark, created_at)
			VALUES (?, ?, ?, '', ?)
			ON CONFLICT(user_id, friend_id) DO NOTHING
		`, uuid.NewString(), toUID, fromUID, now); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	s.emit([]string{fromUID, toUID}, "request_"+nextStatus)
	if action == "accept" {
		profs := s.GetUserProfiles([]string{toUID})
		accepterName := toUID
		if tu, ok := profs[toUID]; ok && tu.DisplayName != "" {
			accepterName = tu.DisplayName
		}
		_, _ = s.CreateNotification(fromUID, "friend_accepted", "好友申请已通过", fmt.Sprintf("%s 已通过你的好友申请，现在可以开始聊天与协作", accepterName), map[string]any{
			"friend_id":   toUID,
			"friend_name": accepterName,
		})
	}
	return nil
}

func (s *Service) CancelRequest(uid, reqID string) error {
	if !isValidAccount(uid) {
		return fmt.Errorf("未登录")
	}
	var fromUID, toUID, status string
	err := s.store.DB.QueryRow(`SELECT from_user_id, to_user_id, status FROM friend_requests WHERE id = ?`, reqID).Scan(&fromUID, &toUID, &status)
	if err == sql.ErrNoRows {
		return fmt.Errorf("好友申请不存在")
	}
	if err != nil {
		return err
	}
	if fromUID != uid {
		return fmt.Errorf("只能撤回自己发送的申请")
	}
	if status != "pending" {
		return nil
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`UPDATE friend_requests SET status = 'cancelled', updated_at = ? WHERE id = ?`, now, reqID); err != nil {
		return err
	}
	s.emit([]string{fromUID, toUID}, "request_cancelled")
	return nil
}

func (s *Service) UpdateRemark(uid, friendID, remark string) error {
	if !isValidAccount(uid) {
		return fmt.Errorf("未登录")
	}
	remark = strings.TrimSpace(remark)
	if len([]rune(remark)) > 60 {
		remark = string([]rune(remark)[:60])
	}
	res, err := s.store.DB.Exec(`UPDATE friendships SET remark = ? WHERE user_id = ? AND friend_id = ?`, remark, uid, friendID)
	if err != nil {
		return err
	}
	if aff, _ := res.RowsAffected(); aff == 0 {
		return fmt.Errorf("对方还不是你的好友")
	}
	s.emit([]string{uid}, "remark_updated")
	return nil
}

func (s *Service) RemoveFriend(uid, friendID string) error {
	if !isValidAccount(uid) {
		return fmt.Errorf("未登录")
	}
	tx, err := s.store.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	_, _ = tx.Exec(`DELETE FROM friendships WHERE user_id = ? AND friend_id = ?`, uid, friendID)
	_, _ = tx.Exec(`DELETE FROM friendships WHERE user_id = ? AND friend_id = ?`, friendID, uid)
	if err := tx.Commit(); err != nil {
		return err
	}
	s.emit([]string{uid, friendID}, "friend_removed")
	return nil
}
