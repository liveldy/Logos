export interface Book {
  id: string;
  slug: string;
  title: string;
  author: string;
  cover: string;
  description: string;
  tags: string[];
  sort_mode?: 'manual' | 'name' | 'date';
  doc_count: number;
  storage?: 'local' | 'cloud';
  source_share_id?: string;
  source_share_updated_at?: string;
  archived?: boolean;
  archived_at?: string;
  created_at: string;
  updated_at: string;
}

export interface DocSummary {
  id: string;
  book_id: string;
  group_name?: string;
  sort_order?: number;
  path: string;
  title: string;
  tags: string[];
  word_count: number;
  snippet?: string;
  updated_by: string;
  updated_at: string;
  storage?: 'local' | 'cloud';
  source_share_id?: string;
  source_share_updated_at?: string;
  archived?: boolean;
  archived_at?: string;
}

export interface Document extends DocSummary {
  content: string;
  created_at: string;
}

export interface LLMModelInfo {
  id: string;
  owned_by?: string;
  capabilities: ('文字处理' | '推理' | '理科' | string)[];
}

export interface UpdateAssetInfo {
  version: string;
  filename: string;
  url: string;
  size_bytes: number;
  updated_at: string;
}

export interface UpdateManifest {
  ok: boolean;
  latest_version: string;
  server_version?: string;
  changelog: string;
  windows?: UpdateAssetInfo | null;
  android?: UpdateAssetInfo | null;
  github_releases_url: string;
}

export interface MembershipTierDef {
  id: 'arche' | 'paideia' | 'dianoia' | 'noesis' | 'ergon' | string;
  level: number;
  name_zh: string;
  name_en: string;
  full_name: string;
  storage_bytes: number;
  daily_tool_limit: number; // -1 means unlimited
  unlock_rule: string;
}

export interface MembershipTierInfo extends MembershipTierDef {
  unlocked: boolean;
  current: boolean;
}

export interface MembershipStats {
  login_days: number;
  edited_chars_total: number;
  shared_books_total: number;
  shared_docs_total: number;
  shared_chars_total: number;
  today_tool_calls: number;
}

export interface MembershipStatus {
  current_tier: MembershipTierDef;
  stats: MembershipStats;
  tiers: MembershipTierInfo[];
}

export interface CloudUser {
  id: string;
  holos_sub?: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
  email: string;
  quota_bytes: number;
  used_bytes: number;
  membership?: MembershipStatus;
  created_at: string;
}

export interface HolosPublicConfig {
  enabled: boolean;
  holos_base_url: string;
  client_id: string;
  scopes: string;
}

export interface QuizMatchItem {
  key: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  index: number;
  type: 'single' | 'multiple' | 'judge' | 'blank' | 'essay' | 'matching' | 'm_choose_n' | 'ordering';
  type_label: string;
  prompt: string;
  options?: { key: string; text: string }[];
  left_items?: QuizMatchItem[];
  right_items?: QuizMatchItem[];
  slot_count?: number;
  slots?: string[];
  judge_true_label?: string;
  judge_false_label?: string;
  answer: string;
  explanation: string;
  points: number;
}

export interface QuizGradeItem {
  id: string;
  index: number;
  type: string;
  user_answer: string;
  ref_answer: string;
  explanation: string;
  score: number;
  max_score: number;
  verdict: 'correct' | 'partial' | 'wrong';
  ai_feedback?: string;
}

export interface DocVersion {
  id: string;
  doc_id: string;
  content: string;
  author: string;
  summary: string;
  created_at: string;
}

export interface Proposal {
  id: string;
  session_id: string;
  message_id: string;
  action: 'create' | 'update' | 'move' | 'batch_move' | 'delete' | 'book_create' | 'book_update' | 'book_delete' | 'archive' | 'book_archive';
  doc_id: string;
  path: string;
  title: string;
  reason: string;
  old_content: string;
  new_content: string;
  diff_preview: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewer_note: string;
  created_at: string;
  resolved_at?: string;
}

export interface Artifact {
  type: 'svg' | 'markdown' | 'png' | 'url';
  title?: string;
  url?: string;
  mime_type?: string;
  content?: string;
}

export interface ToolResult {
  ok: boolean;
  tool_id: string;
  summary: string;
  markdown_snippet?: string;
  artifacts?: Artifact[];
  data?: Record<string, any>;
  duration_ms: number;
}

export interface ToolExecutionRecord {
  id: string;
  caller: 'user' | 'assistant';
  session_id: string;
  tool_id: string;
  input: Record<string, any>;
  output: ToolResult;
  status: string;
  duration_ms: number;
  created_at: string;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  arguments: string;
  result?: ToolResult;
  error?: string;
  extra?: Record<string, any>;
  progress?: number;
  stage?: string;
  processed?: number;
  total?: number;
}

export interface ShareRefItem {
  id: string;
  kind: ShareKind;
  title: string;
  author_name?: string;
  chapter_idx?: number;
  chapter_title?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  permission_policy: 'ask_always' | 'ask_modify' | 'session_auto';
  active_run_id?: string;
  archived?: boolean;
  archived_at?: string;
  created_at: string;
  updated_at: string;
}

export interface TurnMetrics {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  tokens_per_sec: number;
  cost: number;
  duration_ms: number;
  tool_calls_count: number;
  model?: string;
  created_at?: string;
}

export interface ChatSessionStats extends ChatSession {
  turn_count: number;
  message_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  avg_tokens_per_sec: number;
  total_cost: number;
  total_duration_ms: number;
  tool_calls_count: number;
}

export interface ChatSessionsStatsOverview {
  total_sessions: number;
  active_sessions: number;
  archived_sessions: number;
  turn_count: number;
  message_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  avg_tokens_per_sec: number;
  total_cost: number;
  total_duration_ms: number;
  tool_calls_count: number;
}

export interface ManagedEngine {
  id: string;
  scope: string;
  category: string;
  name: string;
  zh_name: string;
  description: string;
  enabled: boolean;
  timeout_sec: number;
  config_json: string;
}

export interface ServerMaintenanceStatus {
  state: 'normal' | 'draining' | 'updating';
  message?: string;
  started_at?: string;
  estimated_sec?: number;
  active_ai_runs?: number;
  active_tool_jobs?: number;
  server_version?: string;
}

export interface ChatRunSnapshot {
  id: string;
  session_id: string;
  user_msg_id?: string;
  assistant_msg_id?: string;
  status: 'running' | 'completed' | 'aborted' | 'error' | 'suspended';
  content?: string;
  reasoning?: string;
  tool_calls?: ToolCallRecord[];
  segments?: ChatSegment[];
  last_seq: number;
  error?: string;
  created_at: string;
  updated_at: string;
  finished_at?: string;
}

export interface ToolJob {
  id: string;
  tool_id: string;
  status: 'running' | 'completed' | 'error' | 'canceled';
  filename: string;
  mode: string;
  total_pages: number;
  processed_pages: number;
  progress: number;
  stage: string;
  result?: ToolResult;
  error?: string;
  created_at: string;
  updated_at: string;
  finished_at?: string;
}

export interface ChatSegment {
  type: 'thinking' | 'tool' | 'text';
  content?: string;
  tool?: ToolCallRecord;
  done?: boolean;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  reasoning?: string;
  tool_calls?: ToolCallRecord[];
  segments?: ChatSegment[];
  tool_call_id?: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface SystemConfig {
  host: string;
  port: number;
  searxng_url: string;
  default_policy: string;
  llm_provider: string;
  llm_base_url: string;
  llm_api_key_set: boolean;
  llm_api_key_masked: string;
  llm_model: string;
  temperature: number;
  has_python_worker: boolean;
  has_typst: boolean;
  has_latex: boolean;
  lan_urls: string[];
  max_concurrent_ocr: number;
  max_concurrent_search: number;
  max_concurrent_ai: number;
  cloud_mode?: boolean;
  user_synced?: boolean;
  theme?: 'dark' | 'light';
  prefs?: Record<string, any>;
}

export interface CloudUserSettings {
  user_id: string;
  llm_provider: string;
  llm_base_url: string;
  llm_api_key_set: boolean;
  llm_api_key_masked: string;
  llm_model: string;
  temperature: number;
  default_policy: string;
  theme: 'dark' | 'light' | '';
  prefs?: Record<string, any>;
  updated_at?: string;
}

export interface SystemStatus {
  ok: boolean;
  app: string;
  version: string;
  cloud_mode?: boolean;
  smtp_configured?: boolean;
  goroutines: number;
  python_worker_up: boolean;
  doc_count: number;
  book_count: number;
  pending_proposals: number;
  vault_dir?: string;
  capabilities: {
    d2: boolean;
    sfg: boolean;
    block: boolean;
    mechanics: boolean;
    circuit?: boolean;
    geometry?: boolean;
    plot3d?: boolean;
    vectorfield?: boolean;
    quiz?: boolean;
    ocr: boolean;
    metasearch: boolean;
  };
  lan_urls: string[];
  port: number;
}

export interface CloudQuotaBreakdown {
  docs_bytes: number;
  doc_count: number;
  versions_bytes: number;
  version_count: number;
  books_bytes: number;
  book_count: number;
  uploads_bytes: number;
  upload_count: number;
  artifacts_bytes: number;
  artifact_count: number;
  total_bytes: number;
  quota_bytes: number;
}

export interface CloudStorageBook {
  id: string;
  title: string;
  author: string;
  doc_count: number;
  total_bytes: number;
  updated_at: string;
}

export interface CloudStorageDoc {
  id: string;
  book_id: string;
  group_name: string;
  title: string;
  path: string;
  word_count: number;
  size_bytes: number;
  version_count: number;
  versions_bytes: number;
  updated_at: string;
}

export interface CloudStorageFile {
  scope: 'uploads' | 'artifacts';
  rel_path: string;
  name: string;
  dir: string;
  is_dir: boolean;
  size_bytes: number;
  modified_at: string;
  download_url?: string;
}

export interface CloudStorageOverview {
  user: CloudUser;
  breakdown: CloudQuotaBreakdown;
  books: CloudStorageBook[];
  docs: CloudStorageDoc[];
  files: CloudStorageFile[];
}

export interface ToolMeta {
  id: string;
  name: string;
  zh_name: string;
  description: string;
  category: string;
  kind?: string;
  enabled?: boolean;
  schema?: Record<string, any>;
}

export type ToolWorkbenchTab = 'doc_convert' | 'meta_search' | 'diagram_render' | 'quiz' | 'custom' | 'history';

export interface DiagramEditTarget {
  engine?: string;
  code?: string;
  occurrenceIndex?: number;
  imageSrc?: string;
  rawImageSrc?: string;
  imgOccurrenceIndex?: number;
  sourceContent?: string;
}

export interface DiagramReplaceSource {
  docId: string;
  docTitle: string;
  storage: 'local' | 'cloud';
  kind: 'diagram' | 'image';
  origLang?: string;
  origCode?: string;
  occurrenceIndex?: number;
  origRawImageSrc?: string;
  imgOccurrenceIndex?: number;
}

export type ShareKind = 'book' | 'doc' | 'image';
export type ShareStatus = 'pending' | 'approved' | 'rejected';

export interface ShareChapter {
  title: string;
  group_name?: string;
  path?: string;
  content: string;
  tags?: string[];
  word_count?: number;
}

export interface ShareBookMeta {
  cover?: string;
  author?: string;
  tags?: string[];
  chapters: ShareChapter[];
}

export interface ShareItem {
  id: string;
  kind: ShareKind;
  title: string;
  description: string;
  tags: string[];
  author_id: string;
  author_name: string;
  status: ShareStatus;
  review_note: string;
  reviewed_by: string;
  reviewed_at: string;
  size_bytes: number;
  mime_type: string;
  file_ext: string;
  chapter_count: number;
  cover: string;
  source_book_id?: string;
  source_doc_id?: string;
  downloads: number;
  created_at: string;
  updated_at: string;
  content?: string;
  book_meta?: ShareBookMeta;
}
