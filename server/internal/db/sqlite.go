package db

import (
	"database/sql"
	"fmt"
	"path/filepath"

	_ "modernc.org/sqlite"
)

type Store struct {
	DB *sql.DB
}

func Open(dataDir string) (*Store, error) {
	dbPath := filepath.Join(dataDir, "logos.db")
	dsn := fmt.Sprintf("file:%s?_pragma=journal_mode(WAL)&_pragma=busy_timeout(8000)&_pragma=synchronous(NORMAL)&_pragma=foreign_keys(ON)", dbPath)
	sqlDB, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// Serialize SQLite writes safely under high concurrent HTTP traffic while allowing WAL reads
	sqlDB.SetMaxOpenConns(1)

	if err := migrate(sqlDB); err != nil {
		_ = sqlDB.Close()
		return nil, err
	}
	return &Store{DB: sqlDB}, nil
}

func (s *Store) Close() error {
	if s != nil && s.DB != nil {
		return s.DB.Close()
	}
	return nil
}

func migrate(db *sql.DB) error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE,
			email TEXT UNIQUE,
			password_hash TEXT NOT NULL,
			quota_bytes INTEGER NOT NULL DEFAULT 67108864,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS user_settings (
			user_id TEXT PRIMARY KEY,
			llm_provider TEXT NOT NULL DEFAULT '',
			llm_base_url TEXT NOT NULL DEFAULT '',
			llm_api_key_enc TEXT NOT NULL DEFAULT '',
			llm_model TEXT NOT NULL DEFAULT '',
			temperature REAL NOT NULL DEFAULT 0.3,
			default_policy TEXT NOT NULL DEFAULT '',
			theme TEXT NOT NULL DEFAULT '',
			prefs_json TEXT NOT NULL DEFAULT '{}',
			updated_at DATETIME NOT NULL,
			FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
		);`,
		`CREATE TABLE IF NOT EXISTS email_codes (
			id TEXT PRIMARY KEY,
			email TEXT NOT NULL,
			code TEXT NOT NULL,
			purpose TEXT NOT NULL DEFAULT 'register',
			expires_at DATETIME NOT NULL,
			used INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS books (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			slug TEXT NOT NULL,
			title TEXT NOT NULL,
			author TEXT NOT NULL DEFAULT '',
			cover TEXT NOT NULL DEFAULT 'obsidian-gold',
			description TEXT NOT NULL DEFAULT '',
			tags_json TEXT NOT NULL DEFAULT '[]',
			sort_mode TEXT NOT NULL DEFAULT 'manual',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			UNIQUE(owner_id, slug)
		);`,
		`CREATE TABLE IF NOT EXISTS documents (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			book_id TEXT NOT NULL DEFAULT '',
			group_name TEXT NOT NULL DEFAULT '',
			sort_order INTEGER NOT NULL DEFAULT 0,
			path TEXT NOT NULL,
			title TEXT NOT NULL,
			content TEXT NOT NULL,
			tags_json TEXT NOT NULL DEFAULT '[]',
			word_count INTEGER NOT NULL DEFAULT 0,
			updated_by TEXT NOT NULL DEFAULT 'user',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			UNIQUE(owner_id, path)
		);`,
		`CREATE VIRTUAL TABLE IF NOT EXISTS docs_fts USING fts5(
			id UNINDEXED,
			path,
			title,
			content,
			tokenize='unicode61'
		);`,
		`CREATE TABLE IF NOT EXISTS document_versions (
			id TEXT PRIMARY KEY,
			doc_id TEXT NOT NULL,
			content TEXT NOT NULL,
			author TEXT NOT NULL,
			summary TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			FOREIGN KEY(doc_id) REFERENCES documents(id) ON DELETE CASCADE
		);`,
		`CREATE TABLE IF NOT EXISTS chat_sessions (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			title TEXT NOT NULL,
			permission_policy TEXT NOT NULL DEFAULT 'ask_always',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS chat_messages (
			id TEXT PRIMARY KEY,
			session_id TEXT NOT NULL,
			role TEXT NOT NULL,
			content TEXT NOT NULL,
			reasoning TEXT NOT NULL DEFAULT '',
			tool_calls_json TEXT NOT NULL DEFAULT '[]',
			tool_call_id TEXT NOT NULL DEFAULT '',
			metadata_json TEXT NOT NULL DEFAULT '{}',
			created_at DATETIME NOT NULL,
			FOREIGN KEY(session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
		);`,
		`CREATE TABLE IF NOT EXISTS kb_proposals (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			session_id TEXT NOT NULL DEFAULT '',
			message_id TEXT NOT NULL DEFAULT '',
			action TEXT NOT NULL,
			doc_id TEXT NOT NULL DEFAULT '',
			path TEXT NOT NULL,
			title TEXT NOT NULL,
			reason TEXT NOT NULL DEFAULT '',
			group_name TEXT NOT NULL DEFAULT '',
			old_content TEXT NOT NULL DEFAULT '',
			new_content TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending',
			reviewer_note TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			resolved_at DATETIME
		);`,
		`CREATE TABLE IF NOT EXISTS tool_executions (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			caller TEXT NOT NULL,
			session_id TEXT NOT NULL DEFAULT '',
			tool_id TEXT NOT NULL,
			input_json TEXT NOT NULL,
			output_json TEXT NOT NULL,
			status TEXT NOT NULL,
			duration_ms INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS meta (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL DEFAULT ''
		);`,
		`CREATE TABLE IF NOT EXISTS session_attachments (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			session_id TEXT NOT NULL DEFAULT '',
			filename TEXT NOT NULL,
			file_path TEXT NOT NULL,
			size_bytes INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS share_items (
			id TEXT PRIMARY KEY,
			kind TEXT NOT NULL,
			author_id TEXT NOT NULL,
			author_name TEXT NOT NULL DEFAULT '',
			author_avatar TEXT NOT NULL DEFAULT '',
			title TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			cover TEXT NOT NULL DEFAULT '',
			tags_json TEXT NOT NULL DEFAULT '[]',
			size_bytes INTEGER NOT NULL DEFAULT 0,
			mime_type TEXT NOT NULL DEFAULT '',
			file_name TEXT NOT NULL DEFAULT '',
			file_ext TEXT NOT NULL DEFAULT '',
			chapter_count INTEGER NOT NULL DEFAULT 0,
			source_book_id TEXT NOT NULL DEFAULT '',
			source_doc_id TEXT NOT NULL DEFAULT '',
			storage_rel TEXT NOT NULL DEFAULT '',
			payload_json TEXT NOT NULL DEFAULT '{}',
			status TEXT NOT NULL DEFAULT 'pending',
			reject_reason TEXT NOT NULL DEFAULT '',
			reviewer_id TEXT NOT NULL DEFAULT '',
			reviewer_name TEXT NOT NULL DEFAULT '',
			view_count INTEGER NOT NULL DEFAULT 0,
			download_count INTEGER NOT NULL DEFAULT 0,
			import_count INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			reviewed_at TEXT NOT NULL DEFAULT ''
		);`,
		`CREATE TABLE IF NOT EXISTS cloud_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			created_at DATETIME NOT NULL,
			level TEXT NOT NULL DEFAULT 'info',
			category TEXT NOT NULL DEFAULT 'system',
			user_id TEXT NOT NULL DEFAULT '',
			user_label TEXT NOT NULL DEFAULT '',
			client_type TEXT NOT NULL DEFAULT '',
			action TEXT NOT NULL,
			summary TEXT NOT NULL DEFAULT '',
			detail TEXT NOT NULL DEFAULT '',
			remote_ip TEXT NOT NULL DEFAULT ''
		);`,
		`CREATE TABLE IF NOT EXISTS ai_runs (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			session_id TEXT NOT NULL,
			user_msg_id TEXT NOT NULL DEFAULT '',
			assistant_msg_id TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'running',
			content TEXT NOT NULL DEFAULT '',
			reasoning TEXT NOT NULL DEFAULT '',
			tool_calls_json TEXT NOT NULL DEFAULT '[]',
			segments_json TEXT NOT NULL DEFAULT '[]',
			error_msg TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			finished_at TEXT NOT NULL DEFAULT ''
		);`,
		`CREATE TABLE IF NOT EXISTS tool_jobs (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			tool_id TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'running',
			filename TEXT NOT NULL DEFAULT '',
			mode TEXT NOT NULL DEFAULT '',
			total_pages INTEGER NOT NULL DEFAULT 0,
			processed_pages INTEGER NOT NULL DEFAULT 0,
			progress INTEGER NOT NULL DEFAULT 0,
			stage TEXT NOT NULL DEFAULT '',
			input_json TEXT NOT NULL DEFAULT '{}',
			result_json TEXT NOT NULL DEFAULT '',
			error_msg TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			finished_at TEXT NOT NULL DEFAULT ''
		);`,
		`CREATE TABLE IF NOT EXISTS managed_tools (
			id TEXT PRIMARY KEY,
			kind TEXT NOT NULL DEFAULT 'http',
			name TEXT NOT NULL DEFAULT '',
			zh_name TEXT NOT NULL DEFAULT '',
			category TEXT NOT NULL DEFAULT 'custom',
			description TEXT NOT NULL DEFAULT '',
			parameters_schema_json TEXT NOT NULL DEFAULT '{"type":"object","properties":{}}',
			config_json TEXT NOT NULL DEFAULT '{}',
			enabled INTEGER NOT NULL DEFAULT 1,
			max_concurrency INTEGER NOT NULL DEFAULT 8,
			timeout_sec INTEGER NOT NULL DEFAULT 60,
			is_builtin INTEGER NOT NULL DEFAULT 0,
			updated_by TEXT NOT NULL DEFAULT '',
			updated_at DATETIME NOT NULL,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS user_login_days (
			user_id TEXT NOT NULL,
			day_date TEXT NOT NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY (user_id, day_date)
		);`,
		`CREATE TABLE IF NOT EXISTS user_share_contributions (
			user_id TEXT NOT NULL,
			share_id TEXT NOT NULL,
			kind TEXT NOT NULL DEFAULT '',
			chars_count INTEGER NOT NULL DEFAULT 0,
			recorded_at DATETIME NOT NULL,
			PRIMARY KEY (user_id, share_id)
		);`,
		`CREATE TABLE IF NOT EXISTS user_daily_tool_usage (
			user_id TEXT NOT NULL,
			day_date TEXT NOT NULL,
			calls_count INTEGER NOT NULL DEFAULT 0,
			PRIMARY KEY (user_id, day_date)
		);`,
		`CREATE TABLE IF NOT EXISTS managed_engines (
			id TEXT PRIMARY KEY,
			scope TEXT NOT NULL DEFAULT 'server',
			category TEXT NOT NULL DEFAULT 'document',
			name TEXT NOT NULL DEFAULT '',
			zh_name TEXT NOT NULL DEFAULT '',
			description TEXT NOT NULL DEFAULT '',
			enabled INTEGER NOT NULL DEFAULT 1,
			timeout_sec INTEGER NOT NULL DEFAULT 60,
			config_json TEXT NOT NULL DEFAULT '{}',
			updated_by TEXT NOT NULL DEFAULT '',
			updated_at DATETIME NOT NULL,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS chat_usage_events (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			session_id TEXT NOT NULL DEFAULT '',
			message_id TEXT NOT NULL DEFAULT '',
			run_id TEXT NOT NULL DEFAULT '',
			model TEXT NOT NULL DEFAULT '',
			prompt_tokens INTEGER NOT NULL DEFAULT 0,
			completion_tokens INTEGER NOT NULL DEFAULT 0,
			tokens_per_sec REAL NOT NULL DEFAULT 0,
			cost REAL NOT NULL DEFAULT 0,
			duration_ms INTEGER NOT NULL DEFAULT 0,
			tool_calls_count INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS friend_requests (
			id TEXT PRIMARY KEY,
			from_user_id TEXT NOT NULL,
			to_user_id TEXT NOT NULL,
			message TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS friendships (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			friend_id TEXT NOT NULL,
			remark TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			UNIQUE(user_id, friend_id)
		);`,
		`CREATE TABLE IF NOT EXISTS teaching_courses (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL,
			peer_user_id TEXT NOT NULL DEFAULT '',
			mode TEXT NOT NULL DEFAULT 'ai_to_human',
			role_owner TEXT NOT NULL DEFAULT 'student',
			title TEXT NOT NULL,
			subject TEXT NOT NULL DEFAULT '',
			goal TEXT NOT NULL DEFAULT '',
			level TEXT NOT NULL DEFAULT 'beginner',
			status TEXT NOT NULL DEFAULT 'active',
			syllabus_summary TEXT NOT NULL DEFAULT '',
			lesson_plan_md TEXT NOT NULL DEFAULT '',
			progress_pct REAL NOT NULL DEFAULT 0,
			metadata_json TEXT NOT NULL DEFAULT '{}',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS teaching_lessons (
			id TEXT PRIMARY KEY,
			course_id TEXT NOT NULL,
			sort_order INTEGER NOT NULL DEFAULT 0,
			title TEXT NOT NULL,
			objectives TEXT NOT NULL DEFAULT '',
			outline_md TEXT NOT NULL DEFAULT '',
			exercises_md TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending',
			grasp_score REAL NOT NULL DEFAULT 0,
			quiz_doc_id TEXT NOT NULL DEFAULT '',
			quiz_score REAL NOT NULL DEFAULT 0,
			updated_at DATETIME NOT NULL,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS teaching_resources (
			id TEXT PRIMARY KEY,
			course_id TEXT NOT NULL,
			uploader_id TEXT NOT NULL,
			kind TEXT NOT NULL DEFAULT 'note',
			ref_id TEXT NOT NULL DEFAULT '',
			title TEXT NOT NULL,
			summary TEXT NOT NULL DEFAULT '',
			url TEXT NOT NULL DEFAULT '',
			content_preview TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS teaching_messages (
			id TEXT PRIMARY KEY,
			course_id TEXT NOT NULL,
			lesson_id TEXT NOT NULL DEFAULT '',
			sender_id TEXT NOT NULL DEFAULT '',
			sender_type TEXT NOT NULL DEFAULT 'human',
			sender_name TEXT NOT NULL DEFAULT '',
			role TEXT NOT NULL DEFAULT 'student',
			content TEXT NOT NULL,
			metadata_json TEXT NOT NULL DEFAULT '{}',
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS collab_projects (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL,
			target_kind TEXT NOT NULL DEFAULT 'book',
			target_id TEXT NOT NULL,
			title TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'active',
			ai_policy TEXT NOT NULL DEFAULT 'all_members',
			metadata_json TEXT NOT NULL DEFAULT '{}',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS collab_members (
			id TEXT PRIMARY KEY,
			project_id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			role TEXT NOT NULL DEFAULT 'editor',
			ai_enabled INTEGER NOT NULL DEFAULT 1,
			ai_alias TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'active',
			joined_at DATETIME NOT NULL,
			UNIQUE(project_id, user_id)
		);`,
		`CREATE TABLE IF NOT EXISTS collab_proposals (
			id TEXT PRIMARY KEY,
			project_id TEXT NOT NULL,
			doc_id TEXT NOT NULL,
			doc_title TEXT NOT NULL DEFAULT '',
			author_id TEXT NOT NULL,
			author_type TEXT NOT NULL DEFAULT 'human',
			author_name TEXT NOT NULL DEFAULT '',
			base_content TEXT NOT NULL DEFAULT '',
			proposed_content TEXT NOT NULL DEFAULT '',
			summary TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending',
			reviewed_by TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS collab_comments (
			id TEXT PRIMARY KEY,
			project_id TEXT NOT NULL,
			doc_id TEXT NOT NULL DEFAULT '',
			author_id TEXT NOT NULL,
			author_name TEXT NOT NULL DEFAULT '',
			anchor_text TEXT NOT NULL DEFAULT '',
			content TEXT NOT NULL,
			resolved INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS collab_messages (
			id TEXT PRIMARY KEY,
			project_id TEXT NOT NULL,
			sender_id TEXT NOT NULL DEFAULT '',
			sender_type TEXT NOT NULL DEFAULT 'human',
			sender_name TEXT NOT NULL DEFAULT '',
			ai_model TEXT NOT NULL DEFAULT '',
			content TEXT NOT NULL,
			metadata_json TEXT NOT NULL DEFAULT '{}',
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS collab_locks (
			project_id TEXT NOT NULL,
			doc_id TEXT NOT NULL,
			holder_id TEXT NOT NULL,
			holder_name TEXT NOT NULL DEFAULT '',
			expires_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY (project_id, doc_id)
		);`,
		`CREATE TABLE IF NOT EXISTS friend_messages (
			id TEXT PRIMARY KEY,
			sender_id TEXT NOT NULL,
			recipient_id TEXT NOT NULL,
			sender_type TEXT NOT NULL DEFAULT 'human',
			sender_name TEXT NOT NULL DEFAULT '',
			assistant_label TEXT NOT NULL DEFAULT '',
			content TEXT NOT NULL,
			metadata_json TEXT NOT NULL DEFAULT '{}',
			is_read INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS user_notifications (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			kind TEXT NOT NULL,
			title TEXT NOT NULL,
			body TEXT NOT NULL DEFAULT '',
			payload_json TEXT NOT NULL DEFAULT '{}',
			is_read INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_friend_msgs_pair ON friend_messages(sender_id, recipient_id, created_at ASC);`,
		`CREATE INDEX IF NOT EXISTS idx_friend_msgs_unread ON friend_messages(recipient_id, is_read, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_user_notifs_user ON user_notifications(user_id, is_read, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_friend_req_to ON friend_requests(to_user_id, status, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_friend_req_from ON friend_requests(from_user_id, status, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_friendships_user ON friendships(user_id, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_courses_owner ON teaching_courses(owner_id, updated_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_courses_peer ON teaching_courses(peer_user_id, updated_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_lessons_course ON teaching_lessons(course_id, sort_order ASC);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_msgs_course ON teaching_messages(course_id, created_at ASC);`,
		`CREATE INDEX IF NOT EXISTS idx_collab_members_user ON collab_members(user_id, status);`,
		`CREATE INDEX IF NOT EXISTS idx_collab_props_proj ON collab_proposals(project_id, status, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_collab_msgs_proj ON collab_messages(project_id, created_at ASC);`,
		`CREATE INDEX IF NOT EXISTS idx_versions_doc ON document_versions(doc_id, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_messages_session ON chat_messages(session_id, created_at ASC);`,
		`CREATE INDEX IF NOT EXISTS idx_proposals_status ON kb_proposals(status, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_tools_history ON tool_executions(created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_email_codes ON email_codes(email, purpose, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_session_att ON session_attachments(session_id, owner_id);`,
		`CREATE INDEX IF NOT EXISTS idx_share_status_created ON share_items(status, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_share_author_created ON share_items(author_id, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_cloud_logs_created ON cloud_logs(created_at DESC, id DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_cloud_logs_user ON cloud_logs(user_id, created_at DESC, id DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_cloud_logs_cat_lvl ON cloud_logs(category, level, created_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_ai_runs_session ON ai_runs(session_id, updated_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_ai_runs_owner_status ON ai_runs(owner_id, status, updated_at DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_tool_jobs_owner ON tool_jobs(owner_id, updated_at DESC);`,
	}
	for _, stmt := range stmts {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migration failed: %w", err)
		}
	}
	// Backfill missing columns on pre-existing local databases safely
	for _, alt := range []string{
		`ALTER TABLE documents ADD COLUMN book_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN group_name TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE books ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE books ADD COLUMN sort_mode TEXT NOT NULL DEFAULT 'manual'`,
		`ALTER TABLE documents ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE chat_sessions ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE kb_proposals ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE kb_proposals ADD COLUMN group_name TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE tool_executions ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE share_items ADD COLUMN file_ext TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE share_items ADD COLUMN chapter_count INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE share_items ADD COLUMN source_book_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE share_items ADD COLUMN source_doc_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE books ADD COLUMN source_share_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE books ADD COLUMN source_share_updated_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN source_share_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN source_share_updated_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE books ADD COLUMN archived INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE books ADD COLUMN archived_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN archived INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE documents ADD COLUMN archived_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN holos_sub TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN holos_access_token TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN holos_refresh_token TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN holos_expires_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE session_attachments ADD COLUMN file_kind TEXT NOT NULL DEFAULT 'upload'`,
		`ALTER TABLE session_attachments ADD COLUMN download_url TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN membership_tier TEXT NOT NULL DEFAULT 'arche'`,
		`ALTER TABLE users ADD COLUMN edited_chars_total INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE users ADD COLUMN shared_books_total INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE users ADD COLUMN shared_docs_total INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE users ADD COLUMN shared_chars_total INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE chat_sessions ADD COLUMN archived INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE chat_sessions ADD COLUMN archived_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE books ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN holos_role TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE users ADD COLUMN holos_is_admin INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE users ADD COLUMN holos_is_top_admin INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE share_items ADD COLUMN share_count INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE share_items ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0`,
	} {
		_, _ = db.Exec(alt)
	}
	for _, lockStmt := range []string{
		`CREATE TABLE IF NOT EXISTS resource_locks (
			owner_id TEXT NOT NULL,
			scope TEXT NOT NULL,
			rel_path TEXT NOT NULL,
			password_hash TEXT NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY (owner_id, scope, rel_path)
		);`,
		`CREATE TABLE IF NOT EXISTS unlock_cooldowns (
			owner_id TEXT NOT NULL,
			target_kind TEXT NOT NULL,
			target_key TEXT NOT NULL,
			unlocked_until INTEGER NOT NULL,
			PRIMARY KEY (owner_id, target_kind, target_key)
		);`,
		`CREATE INDEX IF NOT EXISTS idx_unlock_cooldowns_exp ON unlock_cooldowns(owner_id, unlocked_until);`,
		`CREATE TABLE IF NOT EXISTS share_likes (
			share_id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY (share_id, user_id)
		);`,
		`CREATE INDEX IF NOT EXISTS idx_share_likes_user ON share_likes(user_id, share_id);`,
		`CREATE TABLE IF NOT EXISTS user_infovaults (
			owner_id TEXT PRIMARY KEY,
			data_json TEXT NOT NULL,
			password_hash TEXT NOT NULL DEFAULT '',
			updated_at DATETIME NOT NULL
		);`,
		`CREATE TABLE IF NOT EXISTS official_ai_daily_usage (
			user_id TEXT NOT NULL,
			day_date TEXT NOT NULL,
			tokens_used INTEGER NOT NULL DEFAULT 0,
			requests_count INTEGER NOT NULL DEFAULT 0,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY (user_id, day_date)
		);`,
		`CREATE TABLE IF NOT EXISTS scheduler_tasks (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL,
			title TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			enabled INTEGER NOT NULL DEFAULT 1,
			trigger_type TEXT NOT NULL DEFAULT 'time',
			schedule_mode TEXT NOT NULL DEFAULT 'daily',
			cron_expr TEXT NOT NULL DEFAULT '',
			run_at TEXT NOT NULL DEFAULT '',
			time_of_day TEXT NOT NULL DEFAULT '09:00',
			weekdays_json TEXT NOT NULL DEFAULT '[]',
			interval_minutes INTEGER NOT NULL DEFAULT 60,
			timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
			event_type TEXT NOT NULL DEFAULT '',
			event_filter TEXT NOT NULL DEFAULT '',
			action_type TEXT NOT NULL DEFAULT 'notify_only',
			action_config_json TEXT NOT NULL DEFAULT '{}',
			notify_enabled INTEGER NOT NULL DEFAULT 1,
			notify_title TEXT NOT NULL DEFAULT '',
			notify_body TEXT NOT NULL DEFAULT '',
			sound_enabled INTEGER NOT NULL DEFAULT 1,
			ringtone TEXT NOT NULL DEFAULT 'chime',
			linked_plan_doc_id TEXT NOT NULL DEFAULT '',
			linked_plan_item_id TEXT NOT NULL DEFAULT '',
			next_run_at TEXT NOT NULL DEFAULT '',
			last_run_at TEXT NOT NULL DEFAULT '',
			last_status TEXT NOT NULL DEFAULT '',
			run_count INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_scheduler_tasks_owner ON scheduler_tasks(owner_id, enabled, next_run_at);`,
		`CREATE TABLE IF NOT EXISTS scheduler_logs (
			id TEXT PRIMARY KEY,
			task_id TEXT NOT NULL,
			owner_id TEXT NOT NULL,
			task_title TEXT NOT NULL DEFAULT '',
			trigger_source TEXT NOT NULL DEFAULT 'time',
			occurrence_key TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'success',
			summary TEXT NOT NULL DEFAULT '',
			output_text TEXT NOT NULL DEFAULT '',
			error_text TEXT NOT NULL DEFAULT '',
			duration_ms INTEGER NOT NULL DEFAULT 0,
			executed_by TEXT NOT NULL DEFAULT 'server',
			triggered_at DATETIME NOT NULL,
			finished_at DATETIME NOT NULL DEFAULT ''
		);`,
		`CREATE INDEX IF NOT EXISTS idx_scheduler_logs_owner ON scheduler_logs(owner_id, triggered_at DESC);`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduler_occ ON scheduler_logs(owner_id, occurrence_key) WHERE occurrence_key <> '';`,
	} {
		if _, err := db.Exec(lockStmt); err != nil {
			return fmt.Errorf("migration lock table failed: %w", err)
		}
	}
	_, _ = db.Exec(`
		UPDATE users
		SET edited_chars_total = COALESCE((SELECT SUM(word_count) FROM documents WHERE documents.owner_id = users.id), 0)
		WHERE edited_chars_total = 0
	`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_user_share_contrib ON user_share_contributions(user_id, kind)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_user_daily_tool ON user_daily_tool_usage(day_date, user_id)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_chat_sessions_owner_arch ON chat_sessions(owner_id, archived, updated_at DESC)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_chat_usage_owner ON chat_usage_events(owner_id, created_at DESC)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_chat_usage_session ON chat_usage_events(session_id, created_at DESC)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_session_att_owner_file ON session_attachments(owner_id, file_path)`)
	_, _ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_holos_sub ON users(holos_sub) WHERE holos_sub <> ''`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_books_owner ON books(owner_id, updated_at DESC)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_docs_owner ON documents(owner_id, updated_at DESC)`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_books_source_share ON books(owner_id, source_share_id) WHERE source_share_id <> ''`)
	_, _ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_docs_source_share ON documents(owner_id, source_share_id) WHERE source_share_id <> ''`)
	for _, commentStmt := range []string{
		`CREATE TABLE IF NOT EXISTS share_comments (
			id TEXT PRIMARY KEY,
			share_id TEXT NOT NULL,
			chapter_idx INTEGER NOT NULL DEFAULT -1,
			author_id TEXT NOT NULL,
			author_name TEXT NOT NULL DEFAULT '',
			content TEXT NOT NULL,
			created_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_share_comments_item ON share_comments(share_id, created_at ASC);`,
		`CREATE TRIGGER IF NOT EXISTS trg_share_items_delete_comments
			AFTER DELETE ON share_items
			BEGIN
				DELETE FROM share_comments WHERE share_id = OLD.id;
			END;`,
	} {
		if _, err := db.Exec(commentStmt); err != nil {
			return fmt.Errorf("migration share_comments failed: %w", err)
		}
	}
	for _, stmt := range []string{
		`CREATE TABLE IF NOT EXISTS memory_decks (
			id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			title TEXT NOT NULL DEFAULT '',
			deck_json TEXT NOT NULL,
			updated_at TEXT NOT NULL,
			deleted INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL,
			PRIMARY KEY (user_id, id)
		);`,
		`CREATE INDEX IF NOT EXISTS idx_memory_decks_user ON memory_decks(user_id, deleted, updated_at DESC);`,
		`CREATE TABLE IF NOT EXISTS reading_insights (
			user_id TEXT NOT NULL,
			target_type TEXT NOT NULL,
			target_id TEXT NOT NULL,
			progress_pct REAL NOT NULL DEFAULT 0,
			read_seconds INTEGER NOT NULL DEFAULT 0,
			last_doc_id TEXT NOT NULL DEFAULT '',
			last_chapter_idx INTEGER NOT NULL DEFAULT 0,
			ai_summary TEXT NOT NULL DEFAULT '',
			summary_words INTEGER NOT NULL DEFAULT 0,
			summary_est_minutes INTEGER NOT NULL DEFAULT 0,
			summary_generated_at TEXT NOT NULL DEFAULT '',
			study_minutes INTEGER NOT NULL DEFAULT 0,
			study_note TEXT NOT NULL DEFAULT '',
			study_generated_at TEXT NOT NULL DEFAULT '',
			updated_at TEXT NOT NULL,
			PRIMARY KEY (user_id, target_type, target_id)
		);`,
		`CREATE INDEX IF NOT EXISTS idx_reading_insights_user ON reading_insights(user_id, updated_at DESC);`,
	} {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migration v1.8.0 failed: %w", err)
		}
	}
	for _, alt := range []string{
		`ALTER TABLE reading_insights ADD COLUMN study_minutes INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE reading_insights ADD COLUMN study_note TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE reading_insights ADD COLUMN study_generated_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE teaching_messages ADD COLUMN thread_type TEXT NOT NULL DEFAULT 'lesson'`,
		`ALTER TABLE chat_usage_events ADD COLUMN cached_prompt_tokens INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE chat_usage_events ADD COLUMN cache_hit_rate REAL NOT NULL DEFAULT -1`,
	} {
		_, _ = db.Exec(alt)
	}
	for _, stmt := range []string{
		`CREATE TABLE IF NOT EXISTS teaching_books (
			id TEXT PRIMARY KEY,
			course_id TEXT NOT NULL,
			section TEXT NOT NULL DEFAULT 'notes',
			title TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			sort_order INTEGER NOT NULL DEFAULT 0,
			created_by TEXT NOT NULL DEFAULT 'ai',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_books_course ON teaching_books(course_id, sort_order ASC, created_at ASC);`,
		`CREATE TABLE IF NOT EXISTS teaching_docs (
			id TEXT PRIMARY KEY,
			course_id TEXT NOT NULL,
			book_id TEXT NOT NULL,
			lesson_id TEXT NOT NULL DEFAULT '',
			doc_kind TEXT NOT NULL DEFAULT 'note',
			title TEXT NOT NULL,
			content_md TEXT NOT NULL DEFAULT '',
			summary TEXT NOT NULL DEFAULT '',
			sort_order INTEGER NOT NULL DEFAULT 0,
			created_by TEXT NOT NULL DEFAULT 'ai',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_docs_course ON teaching_docs(course_id, book_id, sort_order ASC, created_at ASC);`,
		`CREATE INDEX IF NOT EXISTS idx_teach_msgs_thread ON teaching_messages(course_id, thread_type, lesson_id, created_at ASC);`,
		`UPDATE teaching_messages SET thread_type = 'coordinator' WHERE lesson_id = '' AND thread_type <> 'coordinator'`,
		`CREATE TABLE IF NOT EXISTS toolbox_installs (
			user_id TEXT NOT NULL,
			tool_id TEXT NOT NULL,
			version TEXT NOT NULL DEFAULT '2.0.0',
			enabled INTEGER NOT NULL DEFAULT 1,
			installed_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY (user_id, tool_id)
		);`,
		`CREATE INDEX IF NOT EXISTS idx_toolbox_user ON toolbox_installs(user_id);`,
		`CREATE TABLE IF NOT EXISTS collections (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL DEFAULT '',
			slug TEXT NOT NULL,
			title TEXT NOT NULL,
			author TEXT NOT NULL DEFAULT '',
			cover TEXT NOT NULL DEFAULT '',
			description TEXT NOT NULL DEFAULT '',
			tags_json TEXT NOT NULL DEFAULT '[]',
			sort_mode TEXT NOT NULL DEFAULT 'manual',
			source_share_id TEXT NOT NULL DEFAULT '',
			source_share_updated_at TEXT NOT NULL DEFAULT '',
			archived INTEGER NOT NULL DEFAULT 0,
			archived_at TEXT NOT NULL DEFAULT '',
			password_hash TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_collections_owner ON collections(owner_id, archived, updated_at DESC);`,
		`CREATE TABLE IF NOT EXISTS recorder_items (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL,
			title TEXT NOT NULL,
			audio_rel TEXT NOT NULL DEFAULT '',
			mime_type TEXT NOT NULL DEFAULT 'audio/webm',
			size_bytes INTEGER NOT NULL DEFAULT 0,
			duration_sec REAL NOT NULL DEFAULT 0,
			language TEXT NOT NULL DEFAULT 'auto',
			transcript TEXT NOT NULL DEFAULT '',
			segments_json TEXT NOT NULL DEFAULT '[]',
			notes TEXT NOT NULL DEFAULT '',
			summary TEXT NOT NULL DEFAULT '',
			tags_json TEXT NOT NULL DEFAULT '[]',
			stt_engine TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);`,
		`CREATE INDEX IF NOT EXISTS idx_recorder_owner ON recorder_items(owner_id, updated_at DESC);`,
	} {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migration v1.9.0 teaching failed: %w", err)
		}
	}
	for _, alt := range []string{
		`ALTER TABLE books ADD COLUMN collection_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE documents ADD COLUMN collection_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE share_items ADD COLUMN source_collection_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE share_items ADD COLUMN book_count INTEGER NOT NULL DEFAULT 0`,
	} {
		_, _ = db.Exec(alt)
	}
	return nil
}
