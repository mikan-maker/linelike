-- ============================================================================
-- トークルーム (LINE風Webチャット) - Supabase PostgreSQL & Realtime スキーマ
-- Supabase Dashboard > SQL Editor にそのまま貼り付けて「Run」してください
-- （何度実行しても安全・冪等な設計です）
-- ============================================================================

-- 1. ユーザープロフィール
CREATE TABLE IF NOT EXISTS public.users (
  user_id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT 'ゲスト',
  status_message TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  is_owner BOOLEAN NOT NULL DEFAULT false,
  is_vip BOOLEAN NOT NULL DEFAULT false,
  owner_style TEXT NOT NULL DEFAULT 'gold_crown',
  owner_title TEXT NOT NULL DEFAULT 'OWNER',
  owner_epoch INTEGER NOT NULL DEFAULT 2,
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_users_updated_at_ms ON public.users (updated_at_ms DESC);

-- 2. 友達リスト
CREATE TABLE IF NOT EXISTS public.friends (
  owner_id TEXT NOT NULL,
  friend_id TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '友達',
  status_message TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  is_owner BOOLEAN NOT NULL DEFAULT false,
  is_vip BOOLEAN NOT NULL DEFAULT false,
  owner_style TEXT NOT NULL DEFAULT 'gold_crown',
  owner_title TEXT NOT NULL DEFAULT 'OWNER',
  owner_epoch INTEGER NOT NULL DEFAULT 2,
  room_id TEXT NOT NULL DEFAULT '',
  added_at_ms BIGINT NOT NULL DEFAULT 0,
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, friend_id)
);
CREATE INDEX IF NOT EXISTS idx_friends_owner_added ON public.friends (owner_id, added_at_ms DESC);

-- 3. トークルームメタデータ
CREATE TABLE IF NOT EXISTS public.rooms (
  room_id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'passphrase',
  name TEXT NOT NULL DEFAULT 'トークルーム',
  member_ids TEXT[] NOT NULL DEFAULT '{}',
  last_message_text TEXT NOT NULL DEFAULT '',
  last_message_at_ms BIGINT NOT NULL DEFAULT 0,
  last_sender_id TEXT NOT NULL DEFAULT '',
  pinned_message_id TEXT NOT NULL DEFAULT '',
  pinned_preview TEXT NOT NULL DEFAULT '',
  pinned_sender_name TEXT NOT NULL DEFAULT '',
  is_locked BOOLEAN NOT NULL DEFAULT false,
  slow_mode_sec INTEGER NOT NULL DEFAULT 0,
  locked_by TEXT NOT NULL DEFAULT '',
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rooms_last_message ON public.rooms (last_message_at_ms DESC);

-- 4. ユーザー別トーク一覧インデックス（ピン留め・最新順）
CREATE TABLE IF NOT EXISTS public.user_rooms (
  owner_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'passphrase',
  name TEXT NOT NULL DEFAULT 'トークルーム',
  member_ids TEXT[] NOT NULL DEFAULT '{}',
  last_message_text TEXT NOT NULL DEFAULT '',
  last_message_at_ms BIGINT NOT NULL DEFAULT 0,
  last_sender_id TEXT NOT NULL DEFAULT '',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  updated_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, room_id)
);
CREATE INDEX IF NOT EXISTS idx_user_rooms_owner_sort
  ON public.user_rooms (owner_id, is_pinned DESC, last_message_at_ms DESC);

-- 5. チャットメッセージ（最新順高速取得用複合インデックス付き）
CREATE TABLE IF NOT EXISTS public.messages (
  id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL DEFAULT 'ゲスト',
  sender_avatar_url TEXT NOT NULL DEFAULT '',
  sender_is_owner BOOLEAN NOT NULL DEFAULT false,
  sender_is_vip BOOLEAN NOT NULL DEFAULT false,
  sender_owner_style TEXT NOT NULL DEFAULT 'gold_crown',
  sender_owner_title TEXT NOT NULL DEFAULT 'OWNER',
  sender_owner_epoch INTEGER NOT NULL DEFAULT 2,
  type TEXT NOT NULL DEFAULT 'text',
  text TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  sticker_id TEXT NOT NULL DEFAULT '',
  audio_url TEXT NOT NULL DEFAULT '',
  audio_duration_sec INTEGER NOT NULL DEFAULT 0,
  ttl_seconds INTEGER NOT NULL DEFAULT 0,
  expire_at_ms BIGINT NOT NULL DEFAULT 0,
  reply_to JSONB,
  reactions JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_by TEXT[] NOT NULL DEFAULT '{}',
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0,
  edited_at_ms BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, id)
);
CREATE INDEX IF NOT EXISTS idx_messages_room_created
  ON public.messages (room_id, created_at_ms DESC, id DESC);

-- 6. 予約送信メッセージ
CREATE TABLE IF NOT EXISTS public.scheduled_messages (
  schedule_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  room_name TEXT NOT NULL DEFAULT 'トークルーム',
  text TEXT NOT NULL DEFAULT '',
  ttl_seconds INTEGER NOT NULL DEFAULT 0,
  send_at_ms BIGINT NOT NULL DEFAULT 0,
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scheduled_owner_send
  ON public.scheduled_messages (owner_id, send_at_ms ASC);

-- 7. 入力中インジケーター
CREATE TABLE IF NOT EXISTS public.room_typing (
  room_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT 'ゲスト',
  is_typing BOOLEAN NOT NULL DEFAULT false,
  updated_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

-- 8. ルーム入室プレゼンス
CREATE TABLE IF NOT EXISTS public.room_presence (
  room_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT 'ゲスト',
  avatar_url TEXT NOT NULL DEFAULT '',
  is_owner BOOLEAN NOT NULL DEFAULT false,
  is_vip BOOLEAN NOT NULL DEFAULT false,
  owner_style TEXT NOT NULL DEFAULT 'gold_crown',
  owner_title TEXT NOT NULL DEFAULT 'OWNER',
  owner_epoch INTEGER NOT NULL DEFAULT 2,
  last_active_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_room_presence_active
  ON public.room_presence (room_id, last_active_at_ms DESC);

-- 9. ルーム内投票・アンケート
CREATE TABLE IF NOT EXISTS public.room_polls (
  poll_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  creator_id TEXT NOT NULL DEFAULT '',
  creator_name TEXT NOT NULL DEFAULT 'ゲスト',
  question TEXT NOT NULL DEFAULT '',
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  multi_select BOOLEAN NOT NULL DEFAULT false,
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  is_closed BOOLEAN NOT NULL DEFAULT false,
  votes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_room_polls_room
  ON public.room_polls (room_id, created_at_ms DESC);

-- 10. 共有ノート・チェックリスト
CREATE TABLE IF NOT EXISTS public.room_notes (
  note_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  author_id TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT 'ゲスト',
  title TEXT NOT NULL DEFAULT '無題のノート',
  body TEXT NOT NULL DEFAULT '',
  checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_room_notes_room
  ON public.room_notes (room_id, updated_at_ms DESC);

-- 11. Web Push 購読情報
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  sub_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web',
  updated_at_ms BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id, sub_id)
);
CREATE INDEX IF NOT EXISTS idx_push_subs_owner
  ON public.push_subscriptions (owner_id);

-- 12. オーナー権限BANリスト
CREATE TABLE IF NOT EXISTS public.bans (
  user_id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'global',
  banned_until_ms BIGINT NOT NULL DEFAULT 0,
  duration_label TEXT NOT NULL DEFAULT '一時制限',
  reason TEXT NOT NULL DEFAULT '',
  banned_by TEXT NOT NULL DEFAULT '',
  banned_by_name TEXT NOT NULL DEFAULT 'オーナー',
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_bans_updated
  ON public.bans (updated_at_ms DESC);

-- 13. 共有カスタムスタンプ
CREATE TABLE IF NOT EXISTS public.custom_stickers (
  sticker_id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'global',
  label TEXT NOT NULL DEFAULT 'スタンプ',
  keywords TEXT[] NOT NULL DEFAULT '{}',
  image_url TEXT NOT NULL,
  creator_id TEXT NOT NULL DEFAULT '',
  creator_name TEXT NOT NULL DEFAULT 'ゲスト',
  created_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_custom_stickers_created
  ON public.custom_stickers (created_at_ms DESC);

-- 14. 友達申請
CREATE TABLE IF NOT EXISTS public.friend_requests (
  request_id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'global',
  from_user_id TEXT NOT NULL,
  from_nickname TEXT NOT NULL DEFAULT 'ゲスト',
  from_status_message TEXT NOT NULL DEFAULT '',
  from_avatar_url TEXT NOT NULL DEFAULT '',
  from_is_owner BOOLEAN NOT NULL DEFAULT false,
  from_is_vip BOOLEAN NOT NULL DEFAULT false,
  from_owner_style TEXT,
  from_owner_title TEXT,
  to_user_id TEXT NOT NULL,
  to_nickname TEXT NOT NULL DEFAULT 'ゲスト',
  to_status_message TEXT NOT NULL DEFAULT '',
  to_avatar_url TEXT NOT NULL DEFAULT '',
  to_is_owner BOOLEAN NOT NULL DEFAULT false,
  to_is_vip BOOLEAN NOT NULL DEFAULT false,
  to_owner_style TEXT,
  to_owner_title TEXT,
  room_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_friend_requests_to
  ON public.friend_requests (to_user_id, created_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_friend_requests_from
  ON public.friend_requests (from_user_id, created_at_ms DESC);

-- 15. LINE VOOM 投稿・ストーリー・動画
CREATE TABLE IF NOT EXISTS public.voom_posts (
  post_id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'global',
  kind TEXT NOT NULL DEFAULT 'post',
  media_type TEXT NOT NULL DEFAULT 'none',
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT 'ゲスト',
  author_avatar_url TEXT NOT NULL DEFAULT '',
  author_is_owner BOOLEAN NOT NULL DEFAULT false,
  author_is_vip BOOLEAN NOT NULL DEFAULT false,
  author_owner_style TEXT NOT NULL DEFAULT 'gold_crown',
  author_owner_title TEXT NOT NULL DEFAULT 'OWNER',
  author_owner_epoch INTEGER NOT NULL DEFAULT 2,
  caption TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  media_duration_sec INTEGER NOT NULL DEFAULT 0,
  likes JSONB NOT NULL DEFAULT '{}'::jsonb,
  comment_count INTEGER NOT NULL DEFAULT 0,
  expires_at_ms BIGINT NOT NULL DEFAULT 0,
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_voom_posts_created
  ON public.voom_posts (created_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_voom_posts_author
  ON public.voom_posts (author_id);

-- 16. VOOM コメント
CREATE TABLE IF NOT EXISTS public.voom_comments (
  comment_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT 'ゲスト',
  author_avatar_url TEXT NOT NULL DEFAULT '',
  author_is_owner BOOLEAN NOT NULL DEFAULT false,
  author_is_vip BOOLEAN NOT NULL DEFAULT false,
  author_owner_style TEXT NOT NULL DEFAULT 'gold_crown',
  author_owner_title TEXT NOT NULL DEFAULT 'OWNER',
  author_owner_epoch INTEGER NOT NULL DEFAULT 2,
  text TEXT NOT NULL DEFAULT '',
  created_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_voom_comments_post
  ON public.voom_comments (post_id, created_at_ms ASC);

-- 17. WebRTC 音声/ビデオ通話シグナリング
CREATE TABLE IF NOT EXISTS public.calls (
  call_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  caller_id TEXT NOT NULL,
  caller_name TEXT NOT NULL DEFAULT '相手',
  callee_id TEXT NOT NULL DEFAULT '',
  call_type TEXT NOT NULL DEFAULT 'audio',
  status TEXT NOT NULL DEFAULT 'ringing',
  offer_sdp TEXT NOT NULL DEFAULT '',
  answer_sdp TEXT NOT NULL DEFAULT '',
  created_at_ms BIGINT NOT NULL DEFAULT 0,
  updated_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_calls_room
  ON public.calls (room_id, created_at_ms DESC);

-- 18. WebRTC ICE Candidates
CREATE TABLE IF NOT EXISTS public.call_candidates (
  id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL,
  role TEXT NOT NULL,
  candidate TEXT NOT NULL,
  sdp_mid TEXT NOT NULL DEFAULT '',
  sdp_m_line_index INTEGER NOT NULL DEFAULT 0,
  created_at_ms BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_call_candidates_call
  ON public.call_candidates (call_id, role, created_at_ms ASC);

-- ============================================================================
-- Realtime (REPLICA IDENTITY FULL + supabase_realtime publication) & RLS設定
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;

DO $$
DECLARE
  tbl TEXT;
  all_tables TEXT[] := ARRAY[
    'users',
    'friends',
    'rooms',
    'user_rooms',
    'messages',
    'scheduled_messages',
    'room_typing',
    'room_presence',
    'room_polls',
    'room_notes',
    'push_subscriptions',
    'bans',
    'custom_stickers',
    'friend_requests',
    'voom_posts',
    'voom_comments',
    'calls',
    'call_candidates'
  ];
  realtime_tables TEXT[] := ARRAY[
    'users',
    'friends',
    'rooms',
    'user_rooms',
    'messages',
    'scheduled_messages',
    'room_typing',
    'room_presence',
    'room_polls',
    'room_notes',
    'bans',
    'custom_stickers',
    'friend_requests',
    'voom_posts',
    'voom_comments',
    'calls',
    'call_candidates'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "allow_anon_client_all" ON public.%I', tbl);
    -- 本アプリはアカウント登録不要（端末発行の u_... ID方式）のため anon/authenticated からのCRUDを許可
    EXECUTE format(
      'CREATE POLICY "allow_anon_client_all" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)',
      tbl
    );
  END LOOP;

  FOREACH tbl IN ARRAY realtime_tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;
