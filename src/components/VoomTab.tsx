import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Film,
  Heart,
  ImagePlus,
  Link2,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  formatRelativeActiveTime,
  groupActiveVoomStoriesByAuthor,
  isEffectiveOwner,
  isVoomPostExpired,
  MAX_VOOM_CAPTION_LENGTH,
  MAX_VOOM_COMMENT_LENGTH,
  type ChatUserProfile,
  type RoomSummary,
  type VoomAuthorStoryGroup,
  type VoomComment,
  type VoomPost,
  type VoomPostKind,
} from '../utils/chatLogic';
import {
  addVoomComment,
  createVoomPost,
  deleteVoomPost,
  purgeExpiredVoomStories,
  subscribeToVoomComments,
  toggleVoomPostLike,
} from '../services/chatService';
import {
  inferMediaKindFromFileOrUrl,
  isValidExternalMediaInputUrl,
  MAX_KUKU_STORY_VIDEO_BYTES,
  MAX_KUKU_VIDEO_BYTES,
} from '../services/kukuMediaService';
import { Avatar } from './Avatar';
import { OwnerName } from './OwnerBadge';

interface VoomTabProps {
  profile: ChatUserProfile;
  posts: VoomPost[];
  rooms: RoomSummary[];
  viewerIsOwner?: boolean;
  onSharePostToRoom?: (room: RoomSummary, post: VoomPost) => Promise<void>;
  onToast?: (msg: string) => void;
}

type VoomFeedFilter = 'all' | 'landscape' | 'short' | 'story';

async function readLocalVideoDurationSec(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const done = (sec: number) => {
      URL.revokeObjectURL(objectUrl);
      resolve(sec);
    };
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
      done(dur);
    };
    video.onerror = () => done(0);
    video.src = objectUrl;
  });
}

export function VoomTab({
  profile,
  posts,
  rooms,
  viewerIsOwner = false,
  onSharePostToRoom,
  onToast,
}: VoomTabProps) {
  const [feedFilter, setFeedFilter] = useState<VoomFeedFilter>('all');
  const [composerKind, setComposerKind] = useState<VoomPostKind>('post');
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedVideoDurationSec, setSelectedVideoDurationSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewMediaType, setPreviewMediaType] = useState<'none' | 'image' | 'video'>('none');
  const [useExternalUrl, setUseExternalUrl] = useState(false);
  const [externalMediaUrl, setExternalMediaUrl] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [composeError, setComposeError] = useState('');

  const [viewerGroup, setViewerGroup] = useState<VoomAuthorStoryGroup | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [shortModalPost, setShortModalPost] = useState<VoomPost | null>(null);

  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<VoomComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [isCommenting, setIsCommenting] = useState(false);
  const [sharePost, setSharePost] = useState<VoomPost | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // Automatically purge 24h expired stories from Supabase when encountered
  useEffect(() => {
    if (posts.some((p) => isVoomPostExpired(p, nowMs))) {
      void purgeExpiredVoomStories(posts, nowMs);
    }
  }, [posts, nowMs]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl('');
      setPreviewMediaType('none');
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    const kind = inferMediaKindFromFileOrUrl(selectedFile.name, selectedFile.type);
    setPreviewMediaType(kind === 'video' ? 'video' : 'image');
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const storyGroups = useMemo(
    () => groupActiveVoomStoriesByAuthor(posts, nowMs),
    [nowMs, posts]
  );

  const timelinePosts = useMemo(() => {
    const nonStory = posts.filter((p) => p.kind !== 'story');
    if (feedFilter === 'landscape') {
      return nonStory
        .filter((p) => p.kind === 'landscape')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    if (feedFilter === 'short') {
      return nonStory
        .filter((p) => p.kind === 'short')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    return nonStory.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [feedFilter, posts]);

  const landscapeCount = useMemo(
    () => posts.filter((p) => p.kind === 'landscape').length,
    [posts]
  );
  const shortCount = useMemo(
    () => posts.filter((p) => p.kind === 'short').length,
    [posts]
  );

  useEffect(() => {
    if (!openCommentsPostId) {
      setComments([]);
      return;
    }
    return subscribeToVoomComments(openCommentsPostId, setComments);
  }, [openCommentsPostId]);

  const currentStory = viewerGroup ? viewerGroup.stories[viewerIndex] ?? null : null;
  const isCurrentStoryVideo = Boolean(currentStory?.videoUrl);

  // Auto-advance Image stories (Video stories advance onEnded or manual tap)
  useEffect(() => {
    if (!viewerGroup || !currentStory) {
      setStoryProgress(0);
      return;
    }
    setStoryProgress(0);
    if (isCurrentStoryVideo) return;

    const start = Date.now();
    const duration = 5500;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setStoryProgress(pct);
      if (elapsed >= duration) {
        if (viewerIndex + 1 < viewerGroup.stories.length) {
          setViewerIndex((i) => i + 1);
        } else {
          setViewerGroup(null);
        }
      }
    }, 60);
    return () => window.clearInterval(timer);
  }, [viewerGroup, viewerIndex, currentStory, isCurrentStoryVideo]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setComposeError('');
    const detected = inferMediaKindFromFileOrUrl(f.name, f.type);

    if ((composerKind === 'landscape' || composerKind === 'short') && detected !== 'video') {
      setComposeError('横動画・ショート枠には動画ファイル（mp4 / mov / webm等）を選択してください');
      return;
    }

    if (detected === 'video') {
      const maxLimit =
        composerKind === 'story' ? MAX_KUKU_STORY_VIDEO_BYTES : MAX_KUKU_VIDEO_BYTES;
      if (f.size > maxLimit) {
        const mb = Math.round(maxLimit / (1024 * 1024));
        setComposeError(
          composerKind === 'story'
            ? `ストーリー動画は ${mb}MB 以下にしてください`
            : `動画ファイルは ${mb}MB 以下にしてください`
        );
        return;
      }
      const dur = await readLocalVideoDurationSec(f);
      if (composerKind === 'story' && dur > 120) {
        setComposeError(`ストーリー動画は2分（120秒）以内にしてください（現在約${dur}秒）`);
        return;
      }
      setSelectedVideoDurationSec(dur);
    } else {
      setSelectedVideoDurationSec(0);
    }

    setUseExternalUrl(false);
    setExternalMediaUrl('');
    setSelectedFile(f);
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    setComposeError('');

    const extUrl = useExternalUrl ? externalMediaUrl.trim() : '';
    if (useExternalUrl) {
      if (!isValidExternalMediaInputUrl(extUrl)) {
        setComposeError('有効な https://d.kuku.lu/... または filenowsv.com URLを入力してください');
        return;
      }
    } else {
      if ((composerKind === 'landscape' || composerKind === 'short') && !selectedFile) {
        setComposeError('動画ファイルまたは d.kuku.lu リンクを指定してください');
        return;
      }
      if (composerKind === 'story' && !selectedFile) {
        setComposeError('24時間ストーリーには写真または動画（2分以内）を選択してください');
        return;
      }
      if (composerKind === 'post' && !selectedFile && !caption.trim()) {
        setComposeError('コメントまたは写真・動画を追加してください');
        return;
      }
    }

    setIsPublishing(true);
    setUploadProgress(0);
    try {
      await createVoomPost({
        authorProfile: profile,
        kind: composerKind,
        caption,
        file: useExternalUrl ? null : selectedFile,
        externalMediaUrl: extUrl || undefined,
        mediaDurationSec: selectedVideoDurationSec,
        onProgress: (pct) => setUploadProgress(pct),
      });
      setCaption('');
      setSelectedFile(null);
      setSelectedVideoDurationSec(0);
      setExternalMediaUrl('');
      setUseExternalUrl(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';

      const doneMsg =
        composerKind === 'story'
          ? '24時間ストーリーを公開しました！'
          : composerKind === 'landscape'
            ? '横動画をVOOMに公開しました！'
            : composerKind === 'short'
              ? 'ショート動画をVOOMに公開しました！'
              : 'VOOMタイムラインに投稿しました！';
      onToast?.(doneMsg);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : '投稿に失敗しました');
    } finally {
      setIsPublishing(false);
      setUploadProgress(0);
    }
  };

  const handleSendComment = async (e: FormEvent, postId: string) => {
    e.preventDefault();
    const clean = commentInput.trim();
    if (!clean || isCommenting) return;
    setIsCommenting(true);
    try {
      await addVoomComment(postId, profile, clean);
      setCommentInput('');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'コメント送信に失敗しました');
    } finally {
      setIsCommenting(false);
    }
  };

  const acceptAttr =
    composerKind === 'landscape' || composerKind === 'short'
      ? 'video/mp4,video/quicktime,video/webm,video/*'
      : 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,video/webm,video/*';

  const composerModes: Array<{
    id: VoomPostKind;
    label: string;
    icon: typeof Camera;
  }> = [
    { id: 'post', label: '通常投稿', icon: Sparkles },
    { id: 'landscape', label: '横動画', icon: Film },
    { id: 'short', label: 'ショート', icon: Smartphone },
    { id: 'story', label: '24hストーリー', icon: Clock },
  ];

  return (
    <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden">
      <header className="h-14 shrink-0 px-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
            VOOM
          </h1>
          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#059642] text-[10px] font-bold border border-emerald-200 shrink-0">
            動画・写真・24h
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
          投稿 {posts.filter((p) => p.kind !== 'story').length}件
        </span>
      </header>

      {/* Feed Filter Tabs */}
      <div
        role="tablist"
        aria-label="VOOM表示フィルター"
        className="shrink-0 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto chat-scroll"
      >
        {(
          [
            { id: 'all', label: 'すべて' },
            { id: 'landscape', label: `横動画 (${landscapeCount})` },
            { id: 'short', label: `ショート (${shortCount})` },
            { id: 'story', label: `24hストーリー (${storyGroups.length})` },
          ] as Array<{ id: VoomFeedFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={feedFilter === tab.id}
            data-testid={`voom-filter-${tab.id}`}
            onClick={() => setFeedFilter(tab.id)}
            className={`min-h-[30px] px-3 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
              feedFilter === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto chat-scroll pb-6">
        <div className="w-full max-w-2xl mx-auto space-y-3">
          {/* 24h Stories Strip */}
          <section className="bg-white border-b sm:border sm:rounded-b-2xl border-slate-200 px-3 py-3">
            <div className="flex items-center justify-between mb-2 px-1">
              <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <Camera className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                <span>ストーリー（写真 &amp; 動画2分以内・24時間自動消去）</span>
              </p>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {storyGroups.length}人が公開中
              </span>
            </div>

            <div className="flex items-start gap-3 overflow-x-auto chat-scroll pb-1">
              <button
                type="button"
                data-testid="voom-add-story-btn"
                onClick={() => {
                  setComposerKind('story');
                  fileInputRef.current?.click();
                }}
                className="flex flex-col items-center gap-1.5 w-16 shrink-0 cursor-pointer group"
              >
                <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-emerald-50 to-teal-100 border-2 border-dashed border-[#06C755] flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Avatar
                    name={profile.nickname}
                    userId={profile.userId}
                    avatarUrl={profile.avatarUrl}
                    size="md"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#06C755] text-white border-2 border-white flex items-center justify-center shadow-xs">
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
                <span className="text-[10px] font-bold text-slate-700 truncate w-full text-center">
                  追加
                </span>
              </button>

              {storyGroups.map((group) => (
                <button
                  key={group.authorId}
                  type="button"
                  data-testid={`voom-story-avatar-${group.authorId}`}
                  onClick={() => {
                    setViewerGroup(group);
                    setViewerIndex(0);
                  }}
                  className="flex flex-col items-center gap-1.5 w-16 shrink-0 cursor-pointer group"
                >
                  <div
                    className={`p-[2.5px] rounded-full transition-transform group-hover:scale-105 ${
                      group.authorIsOwner
                        ? 'bg-gradient-to-tr from-amber-500 via-yellow-300 to-amber-600 shadow-md'
                        : group.authorIsVip
                          ? 'bg-gradient-to-tr from-sky-500 via-cyan-400 to-indigo-500'
                          : 'bg-gradient-to-tr from-[#06C755] via-emerald-400 to-teal-500'
                    }`}
                  >
                    <div className="p-0.5 rounded-full bg-white">
                      <Avatar
                        name={group.authorName}
                        userId={group.authorId}
                        avatarUrl={group.authorAvatarUrl}
                        size="md"
                      />
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-700 truncate w-full text-center">
                    {group.authorName}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* VOOM Composer (d.kuku.lu Image & Video Hosted) */}
          <section className="px-3">
            <form
              onSubmit={(e) => void handlePublish(e)}
              className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="投稿タイプ選択"
                  className="inline-flex flex-wrap bg-slate-100 p-0.5 rounded-xl gap-0.5"
                >
                  {composerModes.map((mode) => {
                    const Icon = mode.icon;
                    const active = composerKind === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`voom-mode-${mode.id}`}
                        onClick={() => {
                          setComposerKind(mode.id);
                          setComposeError('');
                        }}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Icon className="w-3 h-3 text-[#06C755]" aria-hidden="true" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">
                  d.kuku.lu 自動アップロード
                </span>
              </div>

              <textarea
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={MAX_VOOM_CAPTION_LENGTH}
                data-testid="voom-caption-input"
                placeholder={
                  composerKind === 'story'
                    ? '24hストーリーの一言（動画は2分/35MB以内、期限切れで自動消去）...'
                    : composerKind === 'landscape'
                      ? '16:9 横動画の説明・タイトルを入力...'
                      : composerKind === 'short'
                        ? '9:16 ショート動画のタイトル・ハッシュタグ...'
                        : 'いまの気持ちや写真・動画をシェアしよう...'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#06C755] focus:bg-white focus:outline-none resize-none"
              />

              {useExternalUrl && (
                <div className="space-y-1.5 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <label className="block text-[10px] font-bold text-slate-600">
                    d.kuku.lu 共有URL（例: https://d.kuku.lu/xxxxx）を直接貼り付け
                  </label>
                  <input
                    type="url"
                    value={externalMediaUrl}
                    onChange={(e) => setExternalMediaUrl(e.target.value)}
                    placeholder="https://d.kuku.lu/..."
                    data-testid="voom-external-url-input"
                    className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
                  />
                </div>
              )}

              {previewUrl && !useExternalUrl && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 max-h-56 flex items-center justify-center">
                  {previewMediaType === 'video' ? (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      className="max-h-56 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt="投稿プレビュー"
                      className="max-h-56 w-full object-contain bg-slate-100"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setSelectedVideoDurationSec(0);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="メディアを削除"
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer hover:bg-black/85"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {isPublishing && (uploadProgress > 0 || (selectedFile && !useExternalUrl)) && (
                <div data-testid="voom-upload-progress" className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#059642]">
                    <span>d.kuku.lu へ自動アップロード中...</span>
                    <span className="tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full bg-[#06C755] transition-all duration-150"
                      style={{ width: `${Math.max(6, uploadProgress)}%` }}
                    />
                  </div>
                </div>
              )}

              {composeError && (
                <p
                  role="alert"
                  className="text-[11px] font-semibold text-red-600 bg-red-50 px-2.5 py-1.5 rounded-lg"
                >
                  {composeError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={acceptAttr}
                    onChange={(e) => void handleFileChange(e)}
                    className="sr-only"
                    aria-label="VOOMメディアを選択"
                    data-testid="voom-image-file-input"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {composerKind === 'landscape' || composerKind === 'short' ? (
                      <Video className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                    )}
                    <span>
                      {selectedFile
                        ? 'メディア変更'
                        : composerKind === 'landscape' || composerKind === 'short'
                          ? '動画を選ぶ'
                          : '写真・動画を選ぶ'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUseExternalUrl((prev) => !prev);
                      setComposeError('');
                    }}
                    className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer border transition-colors ${
                      useExternalUrl
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>URL貼付</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isPublishing}
                  data-testid="voom-publish-btn"
                  className="min-h-[36px] px-4 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                >
                  {isPublishing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isPublishing
                      ? 'アップロード中...'
                      : composerKind === 'story'
                        ? '24hストーリー公開'
                        : composerKind === 'landscape'
                          ? '横動画を投稿'
                          : composerKind === 'short'
                            ? 'ショートを投稿'
                            : '投稿する'}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* Dedicated 24h Stories Tab View when filter === 'story' */}
          {feedFilter === 'story' ? (
            <section className="px-3">
              {storyGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-700">
                    現在公開中の24時間ストーリーはありません
                  </p>
                  <p className="text-[11px] text-slate-500">
                    写真や短い動画（2分以内）を投稿すると24時間後に完全消去されます。
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {storyGroups.map((group) => {
                    const first = group.stories[0];
                    return (
                      <button
                        key={group.authorId}
                        type="button"
                        onClick={() => {
                          setViewerGroup(group);
                          setViewerIndex(0);
                        }}
                        className="relative aspect-[9/14] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-xs text-left cursor-pointer group"
                      >
                        {first.videoUrl ? (
                          <video
                            src={first.videoUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <img
                            src={first.imageUrl}
                            alt={first.caption || group.authorName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                          <Avatar
                            name={group.authorName}
                            userId={group.authorId}
                            avatarUrl={group.authorAvatarUrl}
                            size="sm"
                          />
                        </div>
                        <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                          <p className="text-xs font-bold truncate">{group.authorName}</p>
                          <p className="text-[10px] text-white/80">
                            {group.stories.length}件 ・ {formatRelativeActiveTime(group.latestAtMs, nowMs)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            /* Timeline Feed (All / Landscape / Short) */
            <section className="px-3 space-y-3">
              {timelinePosts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                  <Film className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-700">
                    {feedFilter === 'landscape'
                      ? 'まだ横動画はありません'
                      : feedFilter === 'short'
                        ? 'まだショート動画はありません'
                        : 'まだVOOM投稿がありません'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    写真や横動画・ショート動画を投稿して、linelikeのみんなとシェアしよう！
                  </p>
                </div>
              ) : (
                timelinePosts.map((post) => {
                  const likeCount = Object.keys(post.likes || {}).length;
                  const isLiked = Boolean(post.likes?.[profile.userId]);
                  const canDelete = post.authorId === profile.userId || viewerIsOwner;
                  const isCommentsOpen = openCommentsPostId === post.postId;
                  const authorOwner = isEffectiveOwner(post.authorIsOwner, post.authorOwnerEpoch);

                  return (
                    <article
                      key={post.postId}
                      data-testid={`voom-post-${post.postId}`}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
                    >
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            name={post.authorName}
                            userId={post.authorId}
                            avatarUrl={post.authorAvatarUrl}
                            size="md"
                            isOwner={authorOwner}
                            isVip={post.authorIsVip}
                            ownerStyle={post.authorOwnerStyle}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <OwnerName
                                name={post.authorName}
                                isOwner={authorOwner}
                                isVip={post.authorIsVip}
                                ownerStyle={post.authorOwnerStyle}
                                ownerTitle={post.authorOwnerTitle}
                                compactBadge
                                className="text-xs font-bold text-slate-900"
                              />
                              {post.kind === 'landscape' && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                  横動画 16:9
                                </span>
                              )}
                              {post.kind === 'short' && (
                                <span className="px-1.5 py-0.5 rounded bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200 text-[10px] font-bold">
                                  ショート 9:16
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400">
                              {formatRelativeActiveTime(post.createdAtMs, nowMs)}
                            </p>
                          </div>
                        </div>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              void deleteVoomPost(post.postId, post.imageUrl)
                                .then(() => onToast?.('投稿を削除しました'))
                                .catch((e) =>
                                  onToast?.(e instanceof Error ? e.message : '削除に失敗しました')
                                );
                            }}
                            aria-label="投稿を削除"
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {/* Video Playback (Landscape 16:9 / Short 9:16 / Post Video) */}
                      {post.videoUrl ? (
                        post.kind === 'short' ? (
                          <div className="bg-slate-950 border-y border-slate-100 py-3 px-4 flex flex-col items-center gap-2">
                            <div className="relative w-full max-w-[260px] aspect-[9/16] rounded-2xl overflow-hidden bg-black shadow-lg border border-white/10">
                              <video
                                src={post.videoUrl}
                                controls
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setShortModalPost(post)}
                              className="min-h-[30px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" aria-hidden="true" />
                              <span>全画面リールで再生</span>
                            </button>
                          </div>
                        ) : (
                          <div className="bg-black border-y border-slate-100 aspect-video w-full overflow-hidden">
                            <video
                              src={post.videoUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )
                      ) : (
                        post.imageUrl &&
                        !brokenImages[post.postId] && (
                          <div className="bg-slate-100 border-y border-slate-100 max-h-72 flex items-center justify-center overflow-hidden">
                            <img
                              src={post.imageUrl}
                              alt={post.caption || `${post.authorName}の投稿写真`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [post.postId]: true }))
                              }
                              className="w-full max-h-72 object-cover"
                            />
                          </div>
                        )
                      )}

                      {post.caption && (
                        <p className="px-3.5 pt-2.5 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                          {post.caption}
                        </p>
                      )}

                      <div className="px-3 py-2 flex items-center gap-1.5 border-t border-slate-100 mt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void toggleVoomPostLike(post.postId, post.likes, profile.userId)
                          }
                          aria-pressed={isLiked}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                            isLiked
                              ? 'bg-rose-50 text-rose-600'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              isLiked ? 'fill-rose-500 text-rose-500' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">{likeCount > 0 ? likeCount : 'いいね'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenCommentsPostId((prev) =>
                              prev === post.postId ? null : post.postId
                            )
                          }
                          className="min-h-[34px] px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="tabular-nums">
                            {post.commentCount > 0 ? `コメント (${post.commentCount})` : 'コメント'}
                          </span>
                        </button>

                        {onSharePostToRoom && rooms.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSharePost(post)}
                            className="ml-auto min-h-[34px] px-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-[#059642] hover:bg-emerald-50 flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>トークへ共有</span>
                          </button>
                        )}
                      </div>

                      {isCommentsOpen && (
                        <div className="bg-slate-50 border-t border-slate-100 px-3.5 py-2.5 space-y-2">
                          {comments.length === 0 ? (
                            <p className="text-[11px] text-slate-400">まだコメントはありません</p>
                          ) : (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto chat-scroll">
                              {comments.map((cmt) => (
                                <div
                                  key={cmt.commentId}
                                  className="bg-white rounded-xl border border-slate-200/70 px-2.5 py-1.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-slate-900 text-[11px]">
                                      {cmt.authorName}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {formatRelativeActiveTime(cmt.createdAtMs, nowMs)}
                                    </span>
                                  </div>
                                  <p className="text-slate-700 mt-0.5 break-words">{cmt.text}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          <form
                            onSubmit={(e) => void handleSendComment(e, post.postId)}
                            className="flex gap-1.5"
                          >
                            <input
                              type="text"
                              value={commentInput}
                              onChange={(e) => setCommentInput(e.target.value)}
                              maxLength={MAX_VOOM_COMMENT_LENGTH}
                              placeholder="コメントを入力..."
                              className="flex-1 min-w-0 min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={isCommenting || !commentInput.trim()}
                              className="min-h-[36px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-45 text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              送信
                            </button>
                          </form>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </section>
          )}
        </div>
      </div>

      {/* Fullscreen Short Reel Viewer Modal */}
      {shortModalPost && shortModalPost.videoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ショート動画ビューワー"
          onClick={() => setShortModalPost(null)}
          className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm h-[88dvh] max-h-[780px] rounded-3xl overflow-hidden bg-black border border-white/15 shadow-2xl flex flex-col"
          >
            <header className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2 min-w-0 bg-black/45 px-2.5 py-1 rounded-xl backdrop-blur-xs">
                <Avatar
                  name={shortModalPost.authorName}
                  userId={shortModalPost.authorId}
                  avatarUrl={shortModalPost.authorAvatarUrl}
                  size="sm"
                />
                <span className="text-xs font-bold truncate">{shortModalPost.authorName}</span>
              </div>
              <button
                type="button"
                onClick={() => setShortModalPost(null)}
                aria-label="閉じる"
                className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <video
              src={shortModalPost.videoUrl}
              controls
              autoPlay
              playsInline
              loop
              className="flex-1 w-full h-full object-contain bg-black"
            />

            {shortModalPost.caption && (
              <div className="bg-slate-950/90 border-t border-white/10 px-4 py-3 text-xs text-white/95">
                {shortModalPost.caption}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 24h Image & Video Story Viewer Modal */}
      {viewerGroup && currentStory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${viewerGroup.authorName}のストーリー`}
          onClick={() => setViewerGroup(null)}
          className="fixed inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md h-[84dvh] max-h-[760px] rounded-3xl overflow-hidden bg-slate-900 border border-white/15 shadow-2xl flex flex-col"
          >
            <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
              {viewerGroup.stories.map((st, idx) => (
                <div key={st.postId} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{
                      width:
                        idx < viewerIndex
                          ? '100%'
                          : idx === viewerIndex
                            ? `${isCurrentStoryVideo ? 100 : storyProgress}%`
                            : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="absolute top-6 left-3 right-3 z-20 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar
                  name={viewerGroup.authorName}
                  userId={viewerGroup.authorId}
                  avatarUrl={viewerGroup.authorAvatarUrl}
                  size="sm"
                  isOwner={viewerGroup.authorIsOwner}
                  isVip={viewerGroup.authorIsVip}
                  ownerStyle={viewerGroup.authorOwnerStyle}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-bold truncate">{viewerGroup.authorName}</p>
                    {viewerGroup.authorIsOwner && (
                      <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[10px] text-white/75 flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>{formatRelativeActiveTime(currentStory.createdAtMs, nowMs)}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(currentStory.authorId === profile.userId || viewerIsOwner) && (
                  <button
                    type="button"
                    onClick={() => {
                      void deleteVoomPost(currentStory.postId, currentStory.imageUrl).then(() => {
                        onToast?.('ストーリーを削除しました');
                        setViewerGroup(null);
                      });
                    }}
                    aria-label="このストーリーを削除"
                    className="w-8 h-8 rounded-full bg-black/45 hover:bg-red-600/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerGroup(null)}
                  aria-label="ストーリーを閉じる"
                  className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 relative flex items-center justify-center bg-black">
              {currentStory.videoUrl ? (
                <video
                  key={currentStory.postId}
                  src={currentStory.videoUrl}
                  autoPlay
                  controls
                  playsInline
                  onEnded={() => {
                    if (viewerIndex + 1 < viewerGroup.stories.length) {
                      setViewerIndex((i) => i + 1);
                    } else {
                      setViewerGroup(null);
                    }
                  }}
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={currentStory.imageUrl}
                  alt={currentStory.caption || 'ストーリー画像'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              )}

              {viewerIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setViewerIndex((i) => Math.max(0, i - 1))}
                  aria-label="前のストーリー"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
              {viewerIndex + 1 < viewerGroup.stories.length && (
                <button
                  type="button"
                  onClick={() => setViewerIndex((i) => i + 1)}
                  aria-label="次のストーリー"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="shrink-0 bg-slate-900/95 border-t border-white/10 px-4 py-3 flex items-center justify-between gap-3 text-white">
              <p className="text-xs text-white/90 line-clamp-2 flex-1">
                {currentStory.caption || (currentStory.videoUrl ? '24h動画ストーリー' : '24h画像ストーリー')}
              </p>
              <button
                type="button"
                onClick={() =>
                  void toggleVoomPostLike(currentStory.postId, currentStory.likes, profile.userId)
                }
                className={`min-h-[36px] px-3 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  currentStory.likes?.[profile.userId]
                    ? 'bg-rose-500 text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    currentStory.likes?.[profile.userId] ? 'fill-white' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {Object.keys(currentStory.likes || {}).length || 'いいね'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Post to Talk Room Modal */}
      {sharePost && onSharePostToRoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="VOOM投稿をトークへ共有"
          onClick={() => setSharePost(null)}
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <header className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">トークにシェアする相手を選択</h2>
              <button
                type="button"
                onClick={() => setSharePost(null)}
                aria-label="閉じる"
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>
            <div className="max-h-72 overflow-y-auto chat-scroll divide-y divide-slate-100">
              {rooms.map((room) => (
                <button
                  key={room.roomId}
                  type="button"
                  onClick={() => {
                    const target = sharePost;
                    setSharePost(null);
                    void onSharePostToRoom(room, target);
                  }}
                  className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-xs font-bold text-slate-900 truncate">{room.name}</span>
                  <span className="text-[11px] font-bold text-[#059642] shrink-0">送信</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
