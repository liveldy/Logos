export interface Collection {
  id: string;
  slug: string;
  title: string;
  author: string;
  cover: string;
  description: string;
  tags: string[];
  sort_mode?: 'manual' | 'name' | 'date';
  book_count: number;
  doc_count: number;
  storage?: 'local' | 'cloud';
  source_share_id?: string;
  source_share_updated_at?: string;
  archived?: boolean;
  archived_at?: string;
  has_password?: boolean;
  locked?: boolean;
  unlocked_until?: number;
  created_at: string;
  updated_at: string;
}

export interface Book {
  id: string;
  slug: string;
  collection_id?: string;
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
  has_password?: boolean;
  collection_has_password?: boolean;
  locked?: boolean;
  unlocked_until?: number;
  created_at: string;
  updated_at: string;
}

export interface DocSummary {
  id: string;
  book_id: string;
  collection_id?: string;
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
  has_password?: boolean;
  book_has_password?: boolean;
  collection_has_password?: boolean;
  locked?: boolean;
  unlocked_until?: number;
}

export interface Document extends DocSummary {
  content: string;
  created_at: string;
}

export type ThinkingLevel = 'auto' | 'off' | 'low' | 'medium' | 'high';

export interface ModelLibraryProfile {
  id: string;
  name: string;
  provider: string;
  base_url: string;
  api_key?: string;
  api_key_set?: boolean;
  api_key_masked?: string;
  clear_api_key?: boolean;
  model: string;
  models?: LLMModelInfo[];
  thinking_level?: ThinkingLevel;
  is_default?: boolean;
}

export type FeatureModelKey =
  | 'assistant'
  | 'doc_context'
  | 'reading_study_time'
  | 'teaching'
  | 'collab'
  | 'quiz'
  | 'diagram_vision';

export interface FeatureModelRoute {
  profile_id?: string;
  model?: string;
  thinking_level?: ThinkingLevel;
}

export type FeatureModelRoutes = Partial<Record<FeatureModelKey, FeatureModelRoute>>;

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
  portable_latest_version?: string;
  server_version?: string;
  changelog: string;
  windows?: UpdateAssetInfo | null;
  android?: UpdateAssetInfo | null;
  portable?: UpdateAssetInfo | null;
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
  is_unlimited?: boolean;
}

export interface CloudUser {
  id: string;
  holos_sub?: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
  email: string;
  role?: string;
  is_admin?: boolean;
  is_top_admin?: boolean;
  quota_bytes: number;
  quota_unlimited?: boolean;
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
  cached_prompt_tokens?: number;
  cache_hit_rate?: number;
  completion_tokens: number;
  total_tokens: number;
  tokens_per_sec: number;
  cost: number;
  duration_ms: number;
  tool_calls_count: number;
  model?: string;
  created_at?: string;
}

export interface ModelBalanceInfo {
  supported: boolean;
  provider: string;
  available: boolean;
  currency?: string;
  total?: string;
  granted?: string;
  topped_up?: string;
  used?: string;
  message?: string;
  checked_at: string;
  infos?: Array<Record<string, unknown>>;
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

export interface AskUserPrompt {
  id: string;
  tool_call_id?: string;
  question: string;
  options: string[];
  allow_multiple?: boolean;
  answered?: boolean;
  selected_options?: string[];
  custom_text?: string;
  answer_summary?: string;
}

export interface LockDescriptor {
  target_type: 'collection' | 'doc' | 'book' | 'vault';
  target_id: string;
  scope?: 'uploads' | 'artifacts' | string;
  rel_path?: string;
  title?: string;
  storage?: 'cloud' | 'local';
}

export interface PasswordPrompt {
  id: string;
  tool_call_id?: string;
  mode: 'unlock' | 'set_password' | 'remove_password';
  target_type: 'collection' | 'doc' | 'book' | 'vault';
  target_id?: string;
  scope?: string;
  rel_path?: string;
  title?: string;
  storage?: 'cloud' | 'local';
  resolved?: boolean;
  success?: boolean;
  cancelled?: boolean;
  message?: string;
}

export interface ChatRunSnapshot {
  id: string;
  session_id: string;
  user_msg_id?: string;
  assistant_msg_id?: string;
  status: 'running' | 'waiting_user' | 'completed' | 'aborted' | 'error' | 'suspended';
  content?: string;
  reasoning?: string;
  tool_calls?: ToolCallRecord[];
  segments?: ChatSegment[];
  pending_ask?: AskUserPrompt;
  pending_password?: PasswordPrompt;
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
  type: 'thinking' | 'tool' | 'text' | 'ask_user' | 'password_prompt';
  content?: string;
  tool?: ToolCallRecord;
  ask?: AskUserPrompt;
  password_prompt?: PasswordPrompt;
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
  thinking_level?: string;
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
  thinking_level?: string;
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
  quota_unlimited?: boolean;
}

export interface CloudStorageBook {
  id: string;
  title: string;
  author: string;
  doc_count: number;
  total_bytes: number;
  has_password?: boolean;
  locked?: boolean;
  unlocked_until?: number;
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
  has_password?: boolean;
  book_has_password?: boolean;
  locked?: boolean;
  unlocked_until?: number;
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
  own_has_password?: boolean;
  has_password?: boolean;
  locked?: boolean;
  unlocked_until?: number;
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

export type ToolWorkbenchTab =
  | 'doc_convert'
  | 'meta_search'
  | 'diagram_render'
  | 'calculator'
  | 'planner'
  | 'scheduler'
  | 'infovault'
  | 'resume'
  | 'sage_quotes'
  | 'recorder'
  | 'quiz'
  | 'memory'
  | 'teaching'
  | 'collab'
  | 'toolbox'
  | 'history';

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

export type ShareKind = 'collection' | 'book' | 'doc' | 'image';
export type ShareStatus = 'pending' | 'approved' | 'rejected';

export interface ShareCollectionDoc {
  title: string;
  path?: string;
  content: string;
  tags?: string[];
  word_count?: number;
}

export interface ShareCollectionBook {
  title: string;
  author?: string;
  cover?: string;
  description?: string;
  tags?: string[];
  chapters: ShareChapter[];
}

export interface ShareCollectionMeta {
  cover?: string;
  author?: string;
  tags?: string[];
  books: ShareCollectionBook[];
  docs: ShareCollectionDoc[];
}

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
  publisher_name?: string;
  status: ShareStatus;
  review_note: string;
  reviewed_by: string;
  reviewed_at: string;
  size_bytes: number;
  mime_type: string;
  file_ext: string;
  book_count?: number;
  chapter_count: number;
  cover: string;
  source_collection_id?: string;
  source_book_id?: string;
  source_doc_id?: string;
  views?: number;
  downloads: number;
  shares?: number;
  likes?: number;
  liked_by_me?: boolean;
  created_at: string;
  updated_at: string;
  content?: string;
  book_meta?: ShareBookMeta;
  collection_meta?: ShareCollectionMeta;
  comment_count?: number;
}

export interface ShareComment {
  id: string;
  share_id: string;
  chapter_idx: number;
  author_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export type TranslateEngineMode = 'free' | 'ai';
export type FreeTranslateProvider = 'auto' | 'google' | 'mymemory';
export type LinguisticsDisplayMode = 'replace' | 'bilingual' | 'bubble';
export type PinyinToneStyle = 'symbol' | 'tone_num' | 'plain';
export type TTSEngineMode = 'system' | 'ai';

export interface UserLinguisticsPrefs {
  translate_mode: TranslateEngineMode;
  translate_free_provider: FreeTranslateProvider;
  translate_display: LinguisticsDisplayMode;
  translate_target_lang: string;
  phonetic_display: LinguisticsDisplayMode;
  phonetic_cn_style: PinyinToneStyle;
  phonetic_en_oov_ai: boolean;
  tts_engine: TTSEngineMode;
  tts_voice: string;
  tts_ai_voice: string;
  tts_rate: number;
  tts_pitch: number;
  tts_skip_code: boolean;
}

export interface WorkbenchToolsConfig {
  calculator: boolean;
  planner: boolean;
  scheduler: boolean;
  infovault: boolean;
  resume: boolean;
  sage_quotes: boolean;
  recorder: boolean;
  quiz: boolean;
  memory: boolean;
  teaching: boolean;
  collab: boolean;
}

export interface ToolboxCatalogItem {
  id: string;
  name: string;
  name_en: string;
  category: string;
  description: string;
  description_en: string;
  version: string;
  preset: boolean;
  uninstallable: boolean;
  requires_network?: boolean;
  dependencies?: string[];
  entry_file?: string;
  installed: boolean;
  size_bytes: number;
  sha256?: string;
  entry_url?: string;
  download_url?: string;
  package_available: boolean;
  doc_slug?: string;
  doc_title?: string;
}

export interface LocalToolboxPackageStatus {
  installed: boolean;
  version?: string;
  sha256?: string;
  size_bytes?: number;
}

export interface ArchivePolicy {
  allow_search: boolean;
  allow_reference: boolean;
  allow_read_edit: boolean;
  allow_tools: boolean;
}

export interface AssistantSkill {
  id: string;
  name: string;
  command: string;
  description: string;
  prompt: string;
  enabled: boolean;
  updated_at?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  assistant_done: boolean;
  friend_messages: boolean;
  background_run: boolean;
}

export type MetaSearchEngineKind = 'builtin' | 'searxng' | 'json_api' | 'rss' | 'html_generic';

export type MetaSearchEngineId = string;

export type MetaSearchPreset = string;

export interface MetaSearchEngineSpec {
  id: string;
  name: string;
  group?: string;
  kind: MetaSearchEngineKind;
  url_template?: string;
  enabled: boolean;
  builtin?: boolean;
  json_results_path?: string;
  json_title_field?: string;
  json_url_field?: string;
  json_snippet_field?: string;
}

export interface MetaSearchPresetSpec {
  id: string;
  name: string;
  engines: string[];
  limit?: number;
}

export interface MetaSearchPrefs {
  enabled_engines: MetaSearchEngineId[];
  default_preset: MetaSearchPreset;
  default_limit: number;
  searxng_url: string;
  custom_engines?: MetaSearchEngineSpec[];
  presets?: MetaSearchPresetSpec[];
}

export interface TranslatePair {
  source: string;
  target: string;
}

export interface TranslateResult {
  translated_text: string;
  pairs: TranslatePair[];
  detected_lang: string;
  target_lang: string;
  engine_used: string;
  mode: string;
}

export interface FriendUserProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string;
  membership_tier?: string;
}

export interface FriendDirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  sender_type: 'human' | 'ai_assistant' | string;
  sender_name: string;
  assistant_label?: string;
  content: string;
  metadata?: Record<string, any>;
  is_read: boolean;
  created_at: string;
}

export interface UserNotification {
  id: string;
  user_id: string;
  kind: 'assistant_done' | 'friend_message' | 'friend_request' | 'friend_accepted' | 'collab_update' | 'system' | string;
  title: string;
  body: string;
  payload?: Record<string, any>;
  is_read: boolean;
  created_at: string;
}

export interface FriendEntry {
  id: string;
  friend_id: string;
  username: string;
  display_name: string;
  avatar_url?: string;
  membership_tier?: string;
  remark?: string;
  unread_count?: number;
  last_message?: FriendDirectMessage;
  created_at: string;
}

export interface FriendRequestItem {
  id: string;
  from_user_id: string;
  to_user_id: string;
  message: string;
  status: string;
  created_at: string;
  updated_at: string;
  from_user?: FriendUserProfile;
  to_user?: FriendUserProfile;
}

export interface FriendsOverview {
  me: FriendUserProfile;
  friends: FriendEntry[];
  incoming_requests: FriendRequestItem[];
  outgoing_requests: FriendRequestItem[];
  pending_count: number;
  total_unread_messages?: number;
}

export interface TeachingQuizHistoryRecord {
  quiz_doc_id: string;
  quiz_title: string;
  lesson_id?: string;
  quiz_mode: string;
  earned_score: number;
  total_score: number;
  percent: number;
  correct_count: number;
  wrong_count: number;
  manual_count: number;
  total_questions: number;
  submitted_at: string;
}

export interface TeachingStudentPerformance {
  overall_mastery: number;
  understanding_level: 'beginner' | 'developing' | 'proficient' | 'mastered';
  pacing: 'slow_down' | 'steady' | 'accelerate';
  attendance_streak: number;
  strengths: string[];
  weaknesses: string[];
  next_focus: string;
  teacher_note: string;
  quiz_history?: TeachingQuizHistoryRecord[];
  updated_at?: string;
}

export interface TeachingQuizLaunch {
  course_id: string;
  lesson_id?: string;
  lesson_title?: string;
  quiz_doc_id?: string;
  title: string;
  markdown: string;
  mode: 'per_question' | 'full_page';
  summary?: string;
  auto_start?: boolean;
}

export interface TeachingLessonSwitch {
  course_id: string;
  from_lesson_id?: string;
  to_lesson_id: string;
  to_lesson_title: string;
  to_sort_order: number;
  handoff_note?: string;
}

export interface TeachingQuizCallbackItem {
  index: number;
  type: string;
  prompt: string;
  user_answer: string;
  expected_answer: string;
  is_correct?: boolean;
  earned_score: number;
  max_score: number;
  analysis?: string;
}

export interface TeachingQuizCallbackPayload {
  lesson_id?: string;
  quiz_doc_id?: string;
  quiz_title: string;
  quiz_mode: 'per_question' | 'full_page';
  earned_score: number;
  total_score: number;
  percent: number;
  correct_count: number;
  wrong_count: number;
  manual_count: number;
  total_questions: number;
  items: TeachingQuizCallbackItem[];
  summary_md: string;
}

export interface TeachingCourse {
  id: string;
  owner_id: string;
  peer_user_id: string;
  mode: 'ai_to_human' | 'human_to_human';
  role_owner: 'teacher' | 'student';
  title: string;
  subject: string;
  goal: string;
  level: string;
  status: string;
  syllabus_summary: string;
  lesson_plan_md: string;
  progress_pct: number;
  metadata?: {
    ai_controlled?: boolean;
    student_performance?: TeachingStudentPerformance;
    [key: string]: any;
  };
  peer_user?: FriendUserProfile;
  owner_user?: FriendUserProfile;
  lesson_count?: number;
  mastered_count?: number;
  created_at: string;
  updated_at: string;
}

export interface TeachingLesson {
  id: string;
  course_id: string;
  sort_order: number;
  title: string;
  objectives: string;
  outline_md: string;
  exercises_md: string;
  status: 'pending' | 'in_progress' | 'mastered';
  grasp_score: number;
  quiz_doc_id: string;
  quiz_score: number;
  updated_at: string;
  created_at: string;
}

export interface TeachingResource {
  id: string;
  course_id: string;
  uploader_id: string;
  kind: 'kb_doc' | 'kb_book' | 'vault_file' | 'share_item' | 'quiz' | 'diagram' | 'note';
  ref_id: string;
  title: string;
  summary: string;
  url: string;
  content_preview: string;
  created_at: string;
}

export interface TeachingCourseBook {
  id: string;
  course_id: string;
  section: 'syllabus' | 'lectures' | 'quizzes' | 'notes' | 'custom' | string;
  title: string;
  description: string;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TeachingCourseDoc {
  id: string;
  course_id: string;
  book_id: string;
  lesson_id: string;
  doc_kind: 'plan' | 'lecture' | 'exercise' | 'quiz' | 'note' | 'report' | string;
  title: string;
  content_md: string;
  summary: string;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TeachingSubAgentReport {
  id: string;
  lesson_id: string;
  lesson_title: string;
  status?: string;
  grasp_score?: number;
  summary: string;
  strengths?: string[];
  blockers?: string[];
  suggested_plan_adjust?: string;
  reported_by: string;
  created_at: string;
}

export interface TeachingMessage {
  id: string;
  course_id: string;
  lesson_id: string;
  thread_type?: 'coordinator' | 'lesson' | string;
  sender_id: string;
  sender_type: 'human' | 'ai';
  sender_name: string;
  role: 'teacher' | 'student' | 'ai_tutor' | 'system';
  content: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface TeachingCourseDetail {
  course: TeachingCourse;
  lessons: TeachingLesson[];
  books?: TeachingCourseBook[];
  docs?: TeachingCourseDoc[];
  resources: TeachingResource[];
  messages: TeachingMessage[];
}

export interface CollabProject {
  id: string;
  owner_id: string;
  target_kind: 'book' | 'doc';
  target_id: string;
  title: string;
  description: string;
  status: string;
  ai_policy: 'all_members' | 'editors_only' | 'owner_only';
  owner_user?: FriendUserProfile;
  my_role?: 'owner' | 'editor' | 'reviewer' | 'viewer';
  my_status?: 'active' | 'invited' | 'left';
  member_count?: number;
  created_at: string;
  updated_at: string;
}

export interface CollabMember {
  id: string;
  project_id: string;
  user_id: string;
  role: 'owner' | 'editor' | 'reviewer' | 'viewer';
  ai_enabled: boolean;
  ai_alias: string;
  status: 'active' | 'invited' | 'left';
  joined_at: string;
  user?: FriendUserProfile;
}

export interface CollabProposal {
  id: string;
  project_id: string;
  doc_id: string;
  doc_title: string;
  author_id: string;
  author_type: 'human' | 'ai';
  author_name: string;
  base_content: string;
  proposed_content: string;
  summary: string;
  status: 'pending' | 'merged' | 'rejected';
  reviewed_by: string;
  created_at: string;
  updated_at: string;
}

export interface CollabComment {
  id: string;
  project_id: string;
  doc_id: string;
  author_id: string;
  author_name: string;
  anchor_text: string;
  content: string;
  resolved: boolean;
  created_at: string;
}

export interface CollabMessage {
  id: string;
  project_id: string;
  sender_id: string;
  sender_type: 'human' | 'ai';
  sender_name: string;
  ai_model: string;
  content: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface CollabDocLock {
  project_id: string;
  doc_id: string;
  holder_id: string;
  holder_name: string;
  expires_at: string;
  updated_at: string;
}

export interface CollabProjectDetail {
  project: CollabProject;
  book?: Book;
  docs: Document[];
  members: CollabMember[];
  proposals: CollabProposal[];
  comments: CollabComment[];
  messages: CollabMessage[];
  locks: CollabDocLock[];
}

export interface ReadingPrefs {
  immersive_enabled: boolean;
  words_per_minute: number;
}

export interface ReadingInsightRecord {
  target_type: 'doc' | 'book';
  target_id: string;
  progress_pct: number;
  read_seconds: number;
  last_doc_id?: string;
  last_chapter_idx?: number;
  summary_words?: number;
  summary_est_minutes?: number;
  study_minutes?: number;
  study_note?: string;
  study_generated_at?: string;
  updated_at: string;
}

export interface DictionaryBilingualPair {
  en: string;
  cn?: string;
  source?: string;
}

export interface OxfordSense {
  number?: string;
  section?: string;
  cefr?: string;
  labels?: string;
  pattern?: string;
  def_en: string;
  def_cn?: string;
  synonyms?: string[];
  examples?: DictionaryBilingualPair[];
}

export interface OxfordIdiom {
  idiom: string;
  labels?: string;
  def_en: string;
  examples?: string[];
}

export interface OxfordPOSBlock {
  headword?: string;
  pos: string;
  cefr?: string;
  oxford_level?: string;
  uk_ipa?: string;
  us_ipa?: string;
  uk_audio?: string;
  us_audio?: string;
  inflections?: string[];
  senses: OxfordSense[];
  idioms?: OxfordIdiom[];
  phrasal_verbs?: string[];
  word_origin?: string;
}

export interface OxfordBilingualSense {
  pos: string;
  detail_pos?: string;
  mean: string;
  exam_tags?: string[];
  examples?: DictionaryBilingualPair[];
}

export interface CollinsSense {
  index: number;
  pos?: string;
  pos_tips?: string;
  register?: string;
  def_text: string;
  examples?: DictionaryBilingualPair[];
}

export interface CollinsEntryGroup {
  super_headword?: string;
  headword?: string;
  phonetic?: string;
  senses: CollinsSense[];
}

export interface CollinsSection {
  star_rating?: number;
  entries: CollinsEntryGroup[];
}

export interface DictionaryLookupResult {
  word: string;
  query: string;
  matched_candidates?: Array<{
    word: string;
    pos?: string;
    explain?: string;
    source?: string;
  }>;
  phonetic: {
    uk_ipa?: string;
    us_ipa?: string;
    uk_audio?: string;
    us_audio?: string;
  };
  summary_cn?: Array<{ pos: string; tran: string }>;
  exam_tags?: string[];
  inflections?: Array<{ name: string; value: string }>;
  oxford?: OxfordPOSBlock[];
  oxford_bilingual?: OxfordBilingualSense[];
  collins?: CollinsSection;
  phrases?: Array<{ phrase: string; mean: string }>;
  synonyms?: Array<{ pos?: string; tran?: string; words: string[] }>;
  discriminate?: Array<{ title?: string; usages: Array<{ word: string; usage: string }> }>;
  derivatives?: Array<{ pos?: string; words: Array<{ word: string; tran?: string }> }>;
  etymology?: Array<{ source?: string; value: string }>;
  bilingual_examples?: DictionaryBilingualPair[];
  wordnet_en?: Array<{
    pos?: string;
    senses: Array<{ def: string; examples?: string[]; similar?: string[] }>;
  }>;
  sources_used: string[];
  cached?: boolean;
}

export type SchedulerTriggerType = 'time' | 'event';
export type SchedulerScheduleMode = 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'interval' | 'cron';
export type SchedulerEventType = 'assistant_done' | 'doc_convert_done' | 'diagram_render_done' | 'planner_due';
export type SchedulerActionType = 'notify_only' | 'run_assistant' | 'process_doc';
export type SchedulerRingtone = 'chime' | 'bell' | 'pulse' | 'radar' | 'silent';

export interface SchedulerActionConfig {
  session_id?: string;
  session_mode?: 'new' | 'existing';
  prompt?: string;
  model_profile_id?: string;
  doc_target?: string;
  doc_operation?: 'summarize' | 'translate' | 'polish' | 'custom';
  save_back?: boolean;
}

export interface SchedulerTask {
  id: string;
  owner_id?: string;
  title: string;
  description: string;
  enabled: boolean;
  trigger_type: SchedulerTriggerType;
  schedule_mode: SchedulerScheduleMode;
  cron_expr: string;
  run_at: string;
  time_of_day: string;
  weekdays: number[];
  interval_minutes: number;
  timezone: string;
  event_type: SchedulerEventType | '';
  event_filter: string;
  action_type: SchedulerActionType;
  action_config: SchedulerActionConfig;
  notify_enabled: boolean;
  notify_title: string;
  notify_body: string;
  sound_enabled: boolean;
  ringtone: SchedulerRingtone;
  linked_plan_doc_id?: string;
  linked_plan_item_id?: string;
  next_run_at: string;
  last_run_at: string;
  last_status: string;
  run_count: number;
  created_at: string;
  updated_at: string;
}

export interface SchedulerLogEntry {
  id: string;
  task_id: string;
  owner_id?: string;
  task_title: string;
  trigger_source: string;
  occurrence_key?: string;
  status: string;
  summary: string;
  output_text: string;
  error_text: string;
  duration_ms: number;
  executed_by: string;
  triggered_at: string;
  finished_at: string;
}
