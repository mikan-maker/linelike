import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  AI_SYSTEM_PROMPT,
  aggregateReactions,
  analyzeTextMetrics,
  APP_CHANGELOG,
  APP_VERSION,
  appendNotificationHistoryItem,
  buildInviteShareUrl,
  buildPuterChatMessages,
  buildRewriteDraftPrompt,
  buildRoomShareUrl,
  buildRoomSummaryPrompt,
  buildTranslatePrompt,
  calculateSplitBill,
  CHAT_WALLPAPERS,
  collectDiscoveredUsers,
  computeBanUntilMs,
  computeEventCountdown,
  computePollResults,
  computeRoomStats,
  computeServerLoadLevel,
  computeServerQuotaSummary,
  computeTotalUnreadCount,
  countUnreadMessagesInRoom,
  CURRENT_OWNER_EPOCH,
  DEFAULT_CHAT_PREFERENCES,
  deriveAuthPasswordNoteId,
  deriveDmRoomId,
  deriveFriendRequestId,
  deriveKeepMemoRoomId,
  deriveRoomDocId,
  evaluateImageSendRate,
  evaluateSlowModeRemainingSec,
  executeSlashCommand,
  EXTENDED_REACTION_EMOJIS,
  extractPuterResponseText,
  extractUrls,
  filterDirectoryUsers,
  filterRooms,
  filterRoomsByFolder,
  findFirstUnreadMessageId,
  findMatchingMessageIds,
  formatBanRemaining,
  formatBytesHuman,
  formatCallDuration,
  formatChecklistLine,
  formatDateSeparator,
  formatMessageTime,
  formatRelativeActiveTime,
  formatRemainingCountdown,
  formatRoomListTime,
  formatServerItemsAsClassicText,
  formatTranscriptText,
  getAvatarInfo,
  getInviteUserIdFromSearch,
  getMessagePreviewText,
  getOwnerStyleConfig,
  getReadCountForOwnMessage,
  getRoomNameFromSearch,
  getUnreadIncomingMessageIds,
  getWallpaperTheme,
  groupActiveVoomStoriesByAuthor,
  hashUserLoginPassword,
  isEffectiveOwner,
  isKeepMemoRoom,
  isLikelyTestUserName,
  isLikelyTestVoomCaption,
  isMessageBookmarked,
  isMessageEdited,
  isMessageExpired,
  isRoomUnread,
  isUserBanActive,
  isVoomPostExpired,
  isVoomStoryActive,
  loadBookmarkedMessages,
  loadChatPreferences,
  loadNotificationHistory,
  markAllNotificationsRead,
  OWNER_REACTION_EMOJIS,
  OWNER_STYLES,
  parseChecklistLine,
  parseCustomStickerKeywords,
  parseFormattedMessageSegments,
  parseLinkCardInfo,
  parseSmartReplySuggestions,
  parseVoteIndices,
  sanitizeCustomStickerLabel,
  saveChatPreferences,
  sha256Hex,
  shouldNotifyIncomingMessage,
  shouldTriggerInAppNotification,
  SLASH_COMMAND_HINTS,
  sortRoomsWithPinned,
  SPARK_QUOTA_BYTES,
  spinRouletteChoice,
  splitMembersIntoTeams,
  splitTextByHighlight,
  splitTextWithUrls,
  STATUS_MESSAGE_PRESETS,
  toggleBookmarkMessage,
  toggleChecklistLineAtIndex,
  togglePollVote,
  toggleReactionMap,
  toggleVoomLikeMap,
  validateNewLoginPassword,
  validateOutgoingText,
  verifyUserLoginPasswordHash,
  verifyOwnerPassword,
  verifyVipPassword,
  VIP_BADGE_LABEL,
  VIP_STYLE_CONFIG,
} from './chatLogic';
import {
  ATTACHED_IMAGE_STICKERS,
  getSuggestedStickers,
  ORIGINAL_SVG_STICKERS,
  searchStickers,
  SHARK_STICKERS,
  STICKERS,
  SUPERCHAT_STICKERS,
} from '../data/stickers';

test('deriveRoomDocId and deriveDmRoomId are deterministic and symmetric', () => {
  const id1 = deriveRoomDocId('秘密の合言葉');
  const id2 = deriveRoomDocId('  秘密の合言葉  ');
  assert.equal(id1, id2);
  assert.match(id1, /^[a-zA-Z0-9_-]{1,64}$/);

  const dmAB = deriveDmRoomId('u_alice', 'u_bob');
  const dmBA = deriveDmRoomId('u_bob', 'u_alice');
  assert.equal(dmAB, dmBA);
  assert.match(dmAB, /^dm_[a-zA-Z0-9_-]{1,60}$/);
});

test('room and invite URL helpers round-trip properly', () => {
  const url = buildRoomShareUrl('https://example.com', '/chat', '秘密の合言葉');
  const parsed = new URL(url);
  assert.equal(getRoomNameFromSearch(parsed.search), '秘密の合言葉');
  assert.equal(getRoomNameFromSearch(''), '秘密のトークルーム');

  const inviteUrl = buildInviteShareUrl('https://example.com', '/', 'u_taro_123');
  const parsedInvite = new URL(inviteUrl);
  assert.equal(getInviteUserIdFromSearch(parsedInvite.search), 'u_taro_123');
  assert.equal(getInviteUserIdFromSearch('?add=bad$id!'), null);
});

test('stealth mode suppresses read receipts until turned off', () => {
  const messages = [
    { id: 'm1', senderId: 'u_other', readBy: [] },
    { id: 'm2', senderId: 'u_me', readBy: [] },
    { id: 'm3', senderId: 'u_other', readBy: ['u_me'] },
    { id: 'm4', senderId: 'u_other2', readBy: ['u_someone'] },
  ];

  assert.deepEqual(getUnreadIncomingMessageIds(messages, 'u_me', true), []);
  assert.deepEqual(getUnreadIncomingMessageIds(messages, 'u_me', false), ['m1', 'm4']);
});

test('reactions toggle and aggregate cleanly', () => {
  let map: Record<string, string> = {};
  map = toggleReactionMap(map, 'u_1', '👍');
  map = toggleReactionMap(map, 'u_2', '👍');
  map = toggleReactionMap(map, 'u_3', '❤️');
  assert.deepEqual(aggregateReactions(map), [
    { emoji: '👍', count: 2, userIds: ['u_1', 'u_2'] },
    { emoji: '❤️', count: 1, userIds: ['u_3'] },
  ]);
  map = toggleReactionMap(map, 'u_1', '👍');
  assert.equal(map['u_1'], undefined);
});

test('getReadCountForOwnMessage and isRoomUnread handle read status accurately', () => {
  assert.equal(
    getReadCountForOwnMessage({ senderId: 'u_me', readBy: ['u_friend1', 'u_friend2'] }, 'u_me'),
    2
  );
  assert.equal(
    isRoomUnread({ lastMessageAtMs: 5000, lastSenderId: 'u_other' }, 'u_me', 4000),
    true
  );
  assert.equal(
    isRoomUnread({ lastMessageAtMs: 5000, lastSenderId: 'u_me' }, 'u_me', 4000),
    false
  );
  assert.equal(
    isRoomUnread({ lastMessageAtMs: 5000, lastSenderId: 'u_other' }, 'u_me', 5000),
    false
  );
});

test('validateOutgoingText and formatting helpers work accurately', () => {
  assert.equal(validateOutgoingText('   ').valid, false);
  assert.equal(validateOutgoingText('こんにちは').valid, true);
  assert.equal(validateOutgoingText('あ'.repeat(2001)).valid, false);

  assert.equal(formatCallDuration(65), '01:05');
  assert.equal(getMessagePreviewText({ type: 'sticker', text: '', stickerId: 'ok' }), 'スタンプを送信しました');
  assert.equal(getMessagePreviewText({ type: 'image', text: '', stickerId: '' }), '画像を送信しました');
  assert.equal(getMessagePreviewText({ type: 'voice', text: '', stickerId: '' }), '音声メッセージを送信しました');

  const now = new Date(2026, 10, 29, 14, 5, 0).getTime();
  assert.equal(formatMessageTime(now), '14:05');
  assert.equal(formatRoomListTime(now, now), '14:05');
  assert.equal(formatDateSeparator(now, now), '今日');

  const yesterday = new Date(2026, 10, 28, 9, 0, 0).getTime();
  assert.equal(formatDateSeparator(yesterday, now), '昨日');
  assert.equal(formatRoomListTime(yesterday, now), '昨日');

  const avatar = getAvatarInfo('たろう', 'u_123');
  assert.equal(avatar.initial, 'た');
});

test('URL extraction, splitting, and link card info handle Japanese punctuation safely', () => {
  const sample = 'これ見て！https://example.com/docs/getting-started（参考ページ）と https://openai.com です。';
  const urls = extractUrls(sample);
  assert.deepEqual(urls, [
    'https://example.com/docs/getting-started',
    'https://openai.com/',
  ]);

  const segments = splitTextWithUrls(sample);
  assert.equal(segments.some((s) => s.type === 'url' && s.value === 'https://example.com/docs/getting-started'), true);
  assert.equal(segments.some((s) => s.type === 'text' && s.value.includes('（参考ページ）')), true);

  const card = parseLinkCardInfo('https://www.example.com/blog/new-release-notes');
  assert.ok(card);
  assert.equal(card.hostname, 'example.com');
  assert.equal(card.titleHint, 'new release notes');
  assert.equal(parseLinkCardInfo('javascript:alert(1)'), null);
});

test('room pinning sort and unread filter work accurately', () => {
  const rooms = [
    { roomId: 'r1', name: 'Aさん', lastMessageText: 'hi', lastMessageAtMs: 300, lastSenderId: 'u_other', isPinned: false },
    { roomId: 'r2', name: 'Bさん', lastMessageText: 'yo', lastMessageAtMs: 100, lastSenderId: 'u_other', isPinned: true },
    { roomId: 'r3', name: 'Cさん', lastMessageText: 'me', lastMessageAtMs: 500, lastSenderId: 'u_me', isPinned: false },
  ];
  const sorted = sortRoomsWithPinned(rooms);
  assert.deepEqual(sorted.map((r) => r.roomId), ['r2', 'r3', 'r1']);

  const unreadOnly = filterRooms(rooms, '', true, 'u_me', { r1: 300, r2: 50 }, (r) => r.roomId);
  assert.deepEqual(unreadOnly.map((r) => r.roomId), ['r2']);
});

test('disappearing message countdown and expiration behave accurately', () => {
  assert.equal(formatRemainingCountdown(15000, 5000), '残り 10秒');
  assert.equal(formatRemainingCountdown(185000, 5000), '残り 3分');
  assert.equal(formatRemainingCountdown(4000, 5000), 'まもなく消去');

  assert.equal(isMessageExpired({ ttlSeconds: 0, expireAtMs: 0 }, 10000), false);
  assert.equal(isMessageExpired({ ttlSeconds: 10, expireAtMs: 0 }, 10000), false);
  assert.equal(isMessageExpired({ ttlSeconds: 10, expireAtMs: 12000 }, 10000), false);
  assert.equal(isMessageExpired({ ttlSeconds: 10, expireAtMs: 10000 }, 10000), true);
});

test('poll single-select and multi-select voting and result percentages work accurately', () => {
  assert.deepEqual(parseVoteIndices('0,2,9,1,1', 3), [0, 1, 2]);

  let votes: Record<string, string> = {};
  votes = togglePollVote(votes, 'u_1', 0, 3, false);
  assert.equal(votes['u_1'], '0');
  // Switching single vote
  votes = togglePollVote(votes, 'u_1', 2, 3, false);
  assert.equal(votes['u_1'], '2');
  // Toggling same option removes vote
  votes = togglePollVote(votes, 'u_1', 2, 3, false);
  assert.equal(votes['u_1'], undefined);

  // Multi-select
  votes = togglePollVote(votes, 'u_1', 0, 3, true);
  votes = togglePollVote(votes, 'u_1', 1, 3, true);
  votes = togglePollVote(votes, 'u_2', 1, 3, true);
  assert.equal(votes['u_1'], '0,1');

  const res = computePollResults({ options: ['ラーメン', '焼肉', '寿司'], votes });
  assert.equal(res.totalVoters, 2);
  assert.equal(res.totalVotes, 3);
  assert.deepEqual(res.counts, [1, 2, 0]);
  assert.deepEqual(res.percentages, [50, 100, 0]);
});

test('note checklist parsing and toggling preserve prefixes safely', () => {
  assert.deepEqual(parseChecklistLine('[ ] 牛乳を買う'), { checked: false, text: '牛乳を買う' });
  assert.deepEqual(parseChecklistLine('[x] 予約完了'), { checked: true, text: '予約完了' });
  assert.equal(formatChecklistLine(true, 'テスト'), '[x] テスト');

  const list = ['[ ] アイテム1', '[x] アイテム2'];
  const toggled = toggleChecklistLineAtIndex(list, 0);
  assert.deepEqual(toggled, ['[x] アイテム1', '[x] アイテム2']);
});

test('transcript export and wallpaper themes work accurately', () => {
  const now = new Date(2026, 10, 30, 10, 15, 0).getTime();
  const txt = formatTranscriptText('テスト部屋', [
    {
      id: 'm1',
      roomId: 'r1',
      senderId: 'u1',
      senderName: '太郎',
      senderAvatarUrl: '',
      type: 'text',
      text: 'おはよう',
      imageUrl: '',
      stickerId: '',
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: 0,
      expireAtMs: 0,
      replyTo: null,
      reactions: {},
      readBy: [],
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'm2',
      roomId: 'r1',
      senderId: 'u2',
      senderName: '花子',
      senderAvatarUrl: '',
      type: 'sticker',
      text: '',
      imageUrl: '',
      stickerId: 'ut_4228',
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: 0,
      expireAtMs: 0,
      replyTo: null,
      reactions: {},
      readBy: [],
      createdAtMs: now + 60000,
      updatedAtMs: now + 60000,
    },
  ]);

  assert.equal(txt.includes('=== テスト部屋 トーク履歴 ==='), true);
  assert.equal(txt.includes('[10:15] 太郎: おはよう'), true);
  assert.equal(txt.includes('[10:16] 花子: [スタンプ: ut_4228]'), true);

  assert.equal(CHAT_WALLPAPERS.length, 10);
  assert.equal(getWallpaperTheme('sakura_pink').id, 'sakura_pink');
  assert.equal(getWallpaperTheme('aurora_violet').id, 'aurora_violet');
  assert.equal(getWallpaperTheme('unknown').id, 'line_blue');
});

test('all 136 stickers (32 superchat, 40 shark, 40 char, 24 original) are registered and autosuggest works', () => {
  assert.equal(SUPERCHAT_STICKERS.length, 32);
  assert.equal(SHARK_STICKERS.length, 40);
  assert.equal(ATTACHED_IMAGE_STICKERS.length, 40);
  assert.equal(ORIGINAL_SVG_STICKERS.length, 24);
  assert.equal(STICKERS.length, 136);

  const ids = new Set(STICKERS.map((s) => s.id));
  assert.equal(ids.size, 136);

  const foundThanks = searchStickers('ありがとう');
  assert.equal(foundThanks.some((s) => s.id === 'ut_4228'), true);
  assert.equal(foundThanks.some((s) => s.id === 'shark_07'), true);
  assert.equal(searchStickers('サンズ', 'pack_ut').length >= 3, true);
  assert.equal(searchStickers('スパチャ', 'pack_sc').length, 32);
  assert.equal(searchStickers('サメ', 'pack_shark').length, 40);

  const suggestions = getSuggestedStickers('ありがとう');
  assert.equal(suggestions.length > 0, true);
  assert.equal(suggestions.some((s) => s.pack === 'pack_shark'), true);
  assert.equal(getSuggestedStickers('あ').length, 0);
});

test('Keep Memo ID derivation, search match/highlight, and chat preferences defaults work safely', () => {
  const keepId = deriveKeepMemoRoomId('u_taro_123');
  assert.match(keepId, /^keep_[a-zA-Z0-9_-]{1,59}$/);
  assert.equal(isKeepMemoRoom(keepId, 'u_taro_123'), true);
  assert.equal(isKeepMemoRoom(keepId, 'u_hanako'), false);

  const sampleMsgs = [
    { id: 'm1', type: 'text' as const, text: '今日はカフェで作業中', senderName: '太郎' },
    { id: 'm2', type: 'sticker' as const, text: '', senderName: '花子' },
    { id: 'm3', type: 'text' as const, text: 'カフェのケーキ美味しい', senderName: '花子' },
  ];
  assert.deepEqual(findMatchingMessageIds(sampleMsgs, 'カフェ'), ['m1', 'm3']);
  assert.deepEqual(findMatchingMessageIds(sampleMsgs, '花子'), ['m2', 'm3']);

  const parts = splitTextByHighlight('今日はカフェでCafe作業', 'cafe');
  assert.deepEqual(parts, [
    { text: '今日はカフェで', highlight: false },
    { text: 'Cafe', highlight: true },
    { text: '作業', highlight: false },
  ]);

  const prefs = loadChatPreferences();
  assert.deepEqual(prefs, DEFAULT_CHAT_PREFERENCES);
  assert.equal(prefs.desktopNotificationsEnabled, true);
});

test('shouldNotifyIncomingMessage filters by permission, sender, mute, KeepMemo, and visibility', () => {
  const base = {
    enabled: true,
    permission: 'granted' as const,
    roomId: 'room_1',
    activeRoomId: 'room_2',
    lastSenderId: 'u_friend',
    myUserId: 'u_me',
    lastMessageAtMs: 2000,
    previousSeenAtMs: 1000,
    isDocumentHidden: false,
    isMuted: false,
    isKeepMemo: false,
  };

  assert.equal(shouldNotifyIncomingMessage(base), true);
  assert.equal(shouldNotifyIncomingMessage({ ...base, enabled: false }), false);
  assert.equal(shouldNotifyIncomingMessage({ ...base, permission: 'default' }), false);
  assert.equal(shouldNotifyIncomingMessage({ ...base, permission: 'denied' }), false);
  assert.equal(shouldNotifyIncomingMessage({ ...base, lastSenderId: 'u_me' }), false);
  assert.equal(shouldNotifyIncomingMessage({ ...base, lastMessageAtMs: 1000 }), false);
  assert.equal(shouldNotifyIncomingMessage({ ...base, isMuted: true }), false);
  assert.equal(shouldNotifyIncomingMessage({ ...base, isKeepMemo: true }), false);
  // Same room & visible => no duplicate notification
  assert.equal(
    shouldNotifyIncomingMessage({ ...base, activeRoomId: 'room_1', isDocumentHidden: false }),
    false
  );
  // Same room & backgrounded => notify!
  assert.equal(
    shouldNotifyIncomingMessage({ ...base, activeRoomId: 'room_1', isDocumentHidden: true }),
    true
  );
});

test('unread message counting and first-unread detection accumulate exact counts instead of staying at 1', () => {
  const messages = [
    { id: 'm1', senderId: 'u_friend', createdAtMs: 1000 },
    { id: 'm2', senderId: 'u_me', createdAtMs: 1500 },
    { id: 'm3', senderId: 'u_friend', createdAtMs: 2000 },
    { id: 'm4', senderId: 'u_friend', createdAtMs: 3000 },
    { id: 'm5', senderId: 'u_friend', createdAtMs: 4000 },
  ];

  assert.equal(countUnreadMessagesInRoom(messages, 'u_me', 1000), 3);
  assert.equal(countUnreadMessagesInRoom(messages, 'u_me', 4000), 0);
  assert.equal(findFirstUnreadMessageId(messages, 'u_me', 1000), 'm3');
  assert.equal(findFirstUnreadMessageId(messages, 'u_me', 0), null);

  const rooms = [
    { roomId: 'r1', lastMessageAtMs: 4000, lastSenderId: 'u_friend' },
    { roomId: 'r2', lastMessageAtMs: 5000, lastSenderId: 'u_other' },
    { roomId: 'r3', lastMessageAtMs: 6000, lastSenderId: 'u_me' },
  ];
  const total = computeTotalUnreadCount(
    rooms,
    'u_me',
    { r1: 1000, r2: 4000, r3: 1000 },
    { r1: 3, r2: 2 }
  );
  assert.equal(total, 5);
});

test('Puter.js message builder, response extractor, and smart reply parser handle context & formats cleanly', () => {
  const built = buildPuterChatMessages(
    [
      { role: 'user', text: 'おはよう！' },
      { role: 'model', text: 'おはよう！今日もいい天気だね' },
      { role: 'user', text: 'カフェ行こうかな' },
    ],
    'カフェ行こうかな'
  );

  assert.equal(built[0].role, 'system');
  assert.equal(built[0].content, AI_SYSTEM_PROMPT);
  // Does not duplicate latest user message if already at the end of history
  assert.equal(built.length, 4);
  assert.equal(built[2].role, 'assistant');
  assert.equal(built[3].role, 'user');
  assert.equal(built[3].content, 'カフェ行こうかな');

  assert.equal(
    extractPuterResponseText({ message: { content: 'いいね！行っておいで〜' } }),
    'いいね！行っておいで〜'
  );
  assert.equal(
    extractPuterResponseText({ message: { content: [{ text: '前半 ' }, { text: '後半' }] } }),
    '前半 後半'
  );
  assert.equal(extractPuterResponseText('そのままの文字列'), 'そのままの文字列');

  assert.deepEqual(
    parseSmartReplySuggestions('```json\n["了解！", "いいね〜", "あとでね"]\n```'),
    ['了解！', 'いいね〜', 'あとでね']
  );
  assert.deepEqual(
    parseSmartReplySuggestions('1. お疲れさま！\n2. すごいね\n3. また話そう'),
    ['お疲れさま！', 'すごいね', 'また話そう']
  );
});

test('sha256Hex and verifyOwnerPassword validate owner authentication securely', () => {
  const sample = 'hello-owner-日本語-123';
  const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
  assert.equal(sha256Hex(sample), expected);

  assert.equal(verifyOwnerPassword('watano.1'), true);
  assert.equal(verifyOwnerPassword('  watano.1  '), true);
  assert.equal(verifyOwnerPassword('watano.2'), false);
  assert.equal(verifyOwnerPassword(''), false);
  assert.equal(verifyOwnerPassword('password'), false);
});

test('owner style configs and collectDiscoveredUsers expose u_... IDs cleanly', () => {
  assert.equal(OWNER_STYLES.length, 4);
  assert.equal(OWNER_REACTION_EMOJIS.includes('👑'), true);
  assert.equal(getOwnerStyleConfig('royal_aurora').id, 'royal_aurora');
  assert.equal(getOwnerStyleConfig(undefined).id, 'gold_crown');

  const list = collectDiscoveredUsers({
    selfProfile: {
      userId: 'u_owner_me',
      nickname: 'オーナー太郎',
      statusMessage: '',
      avatarUrl: '',
      isOwner: true,
      ownerStyle: 'gold_crown',
      ownerTitle: 'OWNER',
    },
    friends: [
      {
        ownerId: 'u_owner_me',
        friendId: 'u_friend_1',
        nickname: '友達A',
        statusMessage: '元気！',
        avatarUrl: '',
        roomId: 'dm_1',
        addedAtMs: 1000,
      },
    ],
    rooms: [
      {
        roomId: 'r_group',
        type: 'group',
        name: '雑談グループ',
        memberIds: ['u_owner_me', 'u_friend_1', 'u_stranger_99'],
        lastMessageText: 'hi',
        lastMessageAtMs: 5000,
        lastSenderId: 'u_stranger_99',
        pinnedMessageId: '',
        pinnedPreview: '',
        pinnedSenderName: '',
        isPinned: false,
      },
    ],
    recentAccounts: [],
    activeRoomMessages: [
      {
        id: 'm1',
        roomId: 'r_group',
        senderId: 'u_stranger_99',
        senderName: '見知らぬユーザー',
        senderAvatarUrl: '',
        type: 'text',
        text: 'hello',
        imageUrl: '',
        stickerId: '',
        audioUrl: '',
        audioDurationSec: 0,
        ttlSeconds: 0,
        expireAtMs: 0,
        replyTo: null,
        reactions: {},
        readBy: ['u_reader_55'],
        createdAtMs: 5000,
        updatedAtMs: 5500,
      },
    ],
  });

  const ids = list.map((u) => u.userId);
  assert.equal(ids[0], 'u_owner_me');
  assert.equal(ids.includes('u_friend_1'), true);
  assert.equal(ids.includes('u_stranger_99'), true);
  assert.equal(ids.includes('u_reader_55'), true);
  assert.equal(
    list.find((u) => u.userId === 'u_stranger_99')?.nickname,
    '見知らぬユーザー'
  );
});

test('shouldTriggerInAppNotification & shouldNotifyIncomingMessage respect activeTab, window focus, and first-message baseline', () => {
  // Even on activeRoomId, if user switched sidebar tab to settings or lost window focus, notify!
  assert.equal(
    shouldTriggerInAppNotification({
      roomId: 'r1',
      activeRoomId: 'r1',
      lastSenderId: 'u_friend',
      myUserId: 'u_me',
      lastMessageAtMs: 5000,
      previousSeenAtMs: 0,
      isMuted: false,
      isKeepMemo: false,
      activeTab: 'settings',
      hasWindowFocus: true,
      isDocumentHidden: false,
    }),
    true
  );

  assert.equal(
    shouldTriggerInAppNotification({
      roomId: 'r1',
      activeRoomId: 'r1',
      lastSenderId: 'u_friend',
      myUserId: 'u_me',
      lastMessageAtMs: 5000,
      previousSeenAtMs: 1000,
      isMuted: false,
      isKeepMemo: false,
      activeTab: 'talks',
      hasWindowFocus: false,
      isDocumentHidden: false,
    }),
    true
  );

  // Actively viewing same room on talks tab with window focused -> suppress duplicate in-app banner
  assert.equal(
    shouldTriggerInAppNotification({
      roomId: 'r1',
      activeRoomId: 'r1',
      lastSenderId: 'u_friend',
      myUserId: 'u_me',
      lastMessageAtMs: 5000,
      previousSeenAtMs: 1000,
      isMuted: false,
      isKeepMemo: false,
      activeTab: 'talks',
      hasWindowFocus: true,
      isDocumentHidden: false,
    }),
    false
  );

  assert.equal(
    shouldNotifyIncomingMessage({
      enabled: true,
      permission: 'granted',
      roomId: 'r1',
      activeRoomId: 'r1',
      lastSenderId: 'u_friend',
      myUserId: 'u_me',
      lastMessageAtMs: 5000,
      previousSeenAtMs: 0,
      isDocumentHidden: false,
      activeTab: 'friends',
      hasWindowFocus: true,
      isMuted: false,
      isKeepMemo: false,
    }),
    true
  );
});

test('filterRoomsByFolder filters by all/unread/dm/group/pinned and search query cleanly', () => {
  const sampleRooms = [
    {
      id: 'dm_1',
      type: 'dm' as const,
      name: '花子',
      lastMessageText: 'ランチ行こう',
      lastMessageAtMs: 5000,
      lastSenderId: 'u_hanako',
      isPinned: false,
    },
    {
      id: 'grp_1',
      type: 'group' as const,
      name: '旅行企画',
      lastMessageText: '宿予約したよ',
      lastMessageAtMs: 4000,
      lastSenderId: 'u_me',
      isPinned: true,
    },
    {
      id: 'pass_1',
      type: 'passphrase' as const,
      name: '秘密の部屋',
      lastMessageText: 'こんばんは',
      lastMessageAtMs: 3000,
      lastSenderId: 'u_other',
      isPinned: false,
    },
  ];
  const readMap = { dm_1: 1000, grp_1: 4000, pass_1: 5000 };

  assert.deepEqual(
    filterRoomsByFolder(sampleRooms, '', 'all', 'u_me', readMap, (r) => r.id).map((r) => r.id),
    ['grp_1', 'dm_1', 'pass_1']
  );
  assert.deepEqual(
    filterRoomsByFolder(sampleRooms, '', 'unread', 'u_me', readMap, (r) => r.id).map((r) => r.id),
    ['dm_1']
  );
  assert.deepEqual(
    filterRoomsByFolder(sampleRooms, '', 'dm', 'u_me', readMap, (r) => r.id).map((r) => r.id),
    ['dm_1']
  );
  assert.deepEqual(
    filterRoomsByFolder(sampleRooms, '', 'group', 'u_me', readMap, (r) => r.id).map((r) => r.id),
    ['grp_1', 'pass_1']
  );
  assert.deepEqual(
    filterRoomsByFolder(sampleRooms, '', 'pinned', 'u_me', readMap, (r) => r.id).map((r) => r.id),
    ['grp_1']
  );
  assert.deepEqual(
    filterRoomsByFolder(sampleRooms, '宿', 'all', 'u_me', readMap, (r) => r.id).map((r) => r.id),
    ['grp_1']
  );
});

test('isMessageEdited, bookmark storage, notification inbox helpers, and AI utility prompts work correctly', () => {
  assert.equal(isMessageEdited({ editedAtMs: 0 }), false);
  assert.equal(isMessageEdited({ editedAtMs: undefined }), false);
  assert.equal(isMessageEdited({ editedAtMs: 123456 }), true);

  const memoryStore = new Map<string, string>();
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => memoryStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memoryStore.set(k, v);
      },
    },
  };

  try {
    const added = toggleBookmarkMessage('u_test', {
      messageId: 'msg_1',
      roomId: 'room_1',
      roomName: '花子',
      roomType: 'dm',
      senderName: '花子',
      preview: '大切なメモ',
      createdAtMs: 1000,
    });
    assert.equal(added.length, 1);
    assert.equal(isMessageBookmarked(loadBookmarkedMessages('u_test'), 'msg_1'), true);

    const removed = toggleBookmarkMessage('u_test', {
      messageId: 'msg_1',
      roomId: 'room_1',
      roomName: '花子',
      roomType: 'dm',
      senderName: '花子',
      preview: '大切なメモ',
      createdAtMs: 1000,
    });
    assert.equal(removed.length, 0);
    assert.equal(isMessageBookmarked(removed, 'msg_1'), false);

    appendNotificationHistoryItem('u_test', {
      roomId: 'room_2',
      roomName: '旅行企画',
      roomType: 'group',
      senderName: '太郎',
      body: '集合時間変更です',
      createdAtMs: 2000,
    });
    const inbox = loadNotificationHistory('u_test');
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].read, false);

    const readInbox = markAllNotificationsRead('u_test');
    assert.equal(readInbox[0].read, true);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = originalWindow;
    }
  }

  const summaryPrompt = buildRoomSummaryPrompt('開発部屋', [
    { senderName: '太郎', type: 'text', text: '金曜日にリリースしよう' },
    { senderName: '花子', type: 'image', text: '' },
  ]);
  assert.equal(summaryPrompt.includes('開発部屋'), true);
  assert.equal(summaryPrompt.includes('太郎: 金曜日にリリースしよう'), true);
  assert.equal(summaryPrompt.includes('花子: [画像]'), true);

  assert.equal(buildTranslatePrompt('こんにちは', 'en').includes('英語に翻訳'), true);
  assert.equal(buildTranslatePrompt('草', 'explain').includes('解説'), true);
  assert.equal(buildRewriteDraftPrompt('明日むり', 'polite').includes('敬語'), true);
  assert.equal(buildRewriteDraftPrompt('明日むり', 'concise').includes('短く'), true);
});

import {
  areApplicationServerKeysEqual,
  classifyVapidResponse,
  mergeRoomParticipantIds,
  resolveNextSwBadgeCount,
  resolvePushApiUrl,
  shouldAutoResubscribePushStatus,
  urlBase64ToUint8Array,
} from './pushHelpers';
import {
  resolveCorsOriginHeader,
  resolvePushRouteAction,
  sanitizePushSubscription,
} from '../../shared/pushServer';
import { handler as netlifyPushHandler } from '../../netlify/functions/push';

test('pushHelpers detect VAPID key drift, merge passphrase room participants, and increment closed-app badges', () => {
  const sampleKeyRaw = new Uint8Array(65).fill(7);
  sampleKeyRaw[0] = 4;
  sampleKeyRaw[64] = 9;
  const sampleBase64Url = Buffer.from(sampleKeyRaw)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const decoded = urlBase64ToUint8Array(sampleBase64Url);
  assert.equal(decoded.length, 65);
  assert.equal(areApplicationServerKeysEqual(sampleKeyRaw.buffer, sampleBase64Url), true);

  const differentKey = new Uint8Array(65).fill(3);
  assert.equal(areApplicationServerKeysEqual(differentKey.buffer, sampleBase64Url), false);
  assert.equal(areApplicationServerKeysEqual(null, sampleBase64Url), false);

  const isValid = (id: string) => /^[a-zA-Z0-9_-]{1,64}$/.test(id);
  const firstJoin = mergeRoomParticipantIds([], ['u_alice', 'ai_friend_assistant'], isValid, [
    'ai_friend_assistant',
  ]);
  assert.deepEqual(firstJoin.nextMemberIds, ['u_alice']);
  assert.equal(firstJoin.changed, true);

  const secondJoin = mergeRoomParticipantIds(firstJoin.nextMemberIds, ['u_bob', 'u_alice'], isValid, [
    'ai_friend_assistant',
  ]);
  assert.deepEqual(secondJoin.nextMemberIds, ['u_alice', 'u_bob']);
  assert.equal(secondJoin.changed, true);

  const dupJoin = mergeRoomParticipantIds(secondJoin.nextMemberIds, ['u_bob'], isValid);
  assert.equal(dupJoin.changed, false);

  assert.equal(resolveNextSwBadgeCount(0, 'increment'), 1);
  assert.equal(resolveNextSwBadgeCount(1, 'increment'), 2);
  assert.equal(resolveNextSwBadgeCount(999, 'increment'), 999);
  assert.equal(resolveNextSwBadgeCount(5, 'set', 0), 0);
  assert.equal(resolveNextSwBadgeCount(1, 'set', 3), 3);

  assert.equal(shouldAutoResubscribePushStatus(403, false), true);
  assert.equal(shouldAutoResubscribePushStatus(410, false), true);
  assert.equal(shouldAutoResubscribePushStatus(200, true), true);
  assert.equal(shouldAutoResubscribePushStatus(500, false), false);
});

test('classifyVapidResponse, resolvePushApiUrl, shared pushServer, and Netlify Push handler handle Netlify hosting modes accurately', async () => {
  // Static SPA fallback returning index.html on 200 -> no_backend
  assert.deepEqual(
    classifyVapidResponse({
      ok: true,
      status: 200,
      contentType: 'text/html; charset=utf-8',
      data: null,
    }),
    { publicKey: null, status: 'no_backend' }
  );

  // Explicit 404 -> no_backend
  assert.deepEqual(
    classifyVapidResponse({
      ok: false,
      status: 404,
      contentType: 'application/json',
      data: null,
    }),
    { publicKey: null, status: 'no_backend' }
  );

  // Netlify Functions running without VAPID env vars -> not_configured
  assert.deepEqual(
    classifyVapidResponse({
      ok: false,
      status: 503,
      contentType: 'application/json',
      data: { code: 'VAPID_NOT_CONFIGURED' },
    }),
    { publicKey: null, status: 'not_configured' }
  );

  // Healthy response
  const fakePubKey = 'B'.repeat(80);
  assert.deepEqual(
    classifyVapidResponse({
      ok: true,
      status: 200,
      contentType: 'application/json',
      data: { publicKey: fakePubKey },
    }),
    { publicKey: fakePubKey, status: 'ok' }
  );

  // Base URL sanitization
  assert.equal(resolvePushApiUrl('/api/push/send', ''), '/api/push/send');
  assert.equal(
    resolvePushApiUrl('/api/push/send', 'https://push.example.com/'),
    'https://push.example.com/api/push/send'
  );
  assert.equal(resolvePushApiUrl('/api/push/send', 'javascript:alert(1)'), '/api/push/send');

  // Shared routing & SSRF & CORS checks
  assert.equal(resolvePushRouteAction('/.netlify/functions/push/vapid-public-key'), 'vapid-public-key');
  assert.equal(resolvePushRouteAction('/api/push/send/'), 'send');
  assert.equal(resolvePushRouteAction('/.netlify/functions/push', 'test'), 'test');
  assert.equal(
    sanitizePushSubscription({
      endpoint: 'https://127.0.0.1/push',
      keys: { p256dh: 'a'.repeat(32), auth: 'b'.repeat(16) },
    }),
    null
  );
  assert.equal(
    resolveCorsOriginHeader('https://my-app.netlify.app', 'https://other.app, https://my-app.netlify.app'),
    'https://my-app.netlify.app'
  );
  assert.equal(
    resolveCorsOriginHeader('https://evil.example', 'https://my-app.netlify.app'),
    null
  );

  // Netlify function returns clear 503 VAPID_NOT_CONFIGURED when env vars are missing
  const prevPub = process.env.VAPID_PUBLIC_KEY;
  const prevPriv = process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  try {
    const res = await netlifyPushHandler({
      httpMethod: 'GET',
      path: '/.netlify/functions/push/vapid-public-key',
      body: null,
    });
    assert.equal(res.statusCode, 503);
    const parsed = JSON.parse(res.body) as { code?: string };
    assert.equal(parsed.code, 'VAPID_NOT_CONFIGURED');

    const healthRes = await netlifyPushHandler({
      httpMethod: 'GET',
      path: '/.netlify/functions/push/health',
      body: null,
    });
    assert.equal(healthRes.statusCode, 200);
    const healthParsed = JSON.parse(healthRes.body) as { runtime?: string; vapidConfigured?: boolean };
    assert.equal(healthParsed.runtime, 'netlify-functions');
    assert.equal(healthParsed.vapidConfigured, false);
  } finally {
    if (prevPub !== undefined) process.env.VAPID_PUBLIC_KEY = prevPub;
    if (prevPriv !== undefined) process.env.VAPID_PRIVATE_KEY = prevPriv;
  }
});

test('VIP password AdminLike, Owner epoch wipe, Timed BAN, Slow Mode, Custom Stickers, and Image Rate Limiter work properly', () => {
  // VIP password check (AdminLike only)
  assert.equal(verifyVipPassword('AdminLike'), true);
  assert.equal(verifyVipPassword('  AdminLike  '), true);
  assert.equal(verifyVipPassword('watano.1'), false);
  assert.equal(verifyVipPassword('adminlike'), false);
  assert.equal(verifyVipPassword(''), false);

  // Owner epoch wipe: pre-epoch (missing or epoch 1) is NOT effective Owner
  assert.equal(isEffectiveOwner(true, undefined), false);
  assert.equal(isEffectiveOwner(true, 1), false);
  assert.equal(isEffectiveOwner(false, CURRENT_OWNER_EPOCH), false);
  assert.equal(isEffectiveOwner(true, CURRENT_OWNER_EPOCH), true);

  // collectDiscoveredUsers strips legacy pre-epoch Owner flags & merges live room presence
  const discovered = collectDiscoveredUsers({
    selfProfile: {
      userId: 'u_me',
      nickname: '自分',
      statusMessage: '',
      avatarUrl: '',
      isOwner: true,
      ownerEpoch: 1, // legacy epoch!
    },
    friends: [
      {
        friendId: 'u_friend',
        ownerId: 'u_me',
        nickname: '友達',
        statusMessage: '',
        avatarUrl: '',
        roomId: 'dm_1',
        addedAtMs: 1000,
        isOwner: true, // legacy without epoch
      },
    ],
    rooms: [],
    recentAccounts: [],
    roomPresence: [
      {
        userId: 'u_guest_in_room',
        roomId: 'r_test',
        nickname: '入室者A',
        avatarUrl: '',
        isOwner: false,
        lastActiveAtMs: 99_900,
      },
    ],
    nowMs: 100_000,
  });
  assert.equal(discovered.find((u) => u.userId === 'u_me')?.isOwner, false);
  assert.equal(discovered.find((u) => u.userId === 'u_friend')?.isOwner, false);
  const inRoomUser = discovered.find((u) => u.userId === 'u_guest_in_room');
  assert.ok(inRoomUser);
  assert.equal(inRoomUser?.isOnlineInRoom, true);
  assert.equal(inRoomUser?.nickname, '入室者A');

  // Timed BAN helpers
  const now = 1_000_000;
  const activeBan = { bannedUntilMs: computeBanUntilMs(5 * 60 * 1000, now) };
  assert.equal(isUserBanActive(activeBan, now + 60_000), true);
  assert.equal(isUserBanActive(activeBan, now + 5 * 60 * 1000 + 1), false);
  assert.equal(formatBanRemaining(activeBan, now + 60_000), '残り 4分');
  assert.equal(isUserBanActive({ bannedUntilMs: 0 }, now + 999_999_999), true);
  assert.equal(formatBanRemaining({ bannedUntilMs: 0 }, now), '無期限（永久）');

  // Slow mode countdown
  assert.equal(
    evaluateSlowModeRemainingSec({ slowModeSec: 15, isOwner: false, lastSentAtMs: now - 5_000, nowMs: now }),
    10
  );
  assert.equal(
    evaluateSlowModeRemainingSec({ slowModeSec: 15, isOwner: true, lastSentAtMs: now - 5_000, nowMs: now }),
    0
  );
  assert.equal(
    evaluateSlowModeRemainingSec({ slowModeSec: 15, isOwner: false, lastSentAtMs: now - 20_000, nowMs: now }),
    0
  );

  // Custom sticker sanitizers
  assert.equal(sanitizeCustomStickerLabel('  推しの笑顔  '), '推しの笑顔');
  assert.deepEqual(
    parseCustomStickerKeywords('最高、かわいい #推し 最高', '推しの笑顔'),
    ['推しの笑顔', '最高', 'かわいい', '推し']
  );

  // Image spam warning & cooldown rate evaluator
  assert.equal(evaluateImageSendRate([now - 1000, now - 500], now).status, 'ok');
  const warnEval = evaluateImageSendRate([now - 4000, now - 3000, now - 1000], now);
  assert.equal(warnEval.status, 'warning');
  assert.equal(warnEval.countLast60s, 3);
  const cooldownEval = evaluateImageSendRate(
    [now - 5000, now - 4000, now - 3000, now - 2000, now - 1000, now - 500],
    now
  );
  assert.equal(cooldownEval.status, 'cooldown');
  assert.ok(cooldownEval.cooldownRemainingSec >= 5);
});

test('global linelike directory, VIP immutability/filters, rich text, slash commands, roulette, and room stats work cleanly', () => {
  // VIP badge label is strictly immutable
  assert.equal(VIP_BADGE_LABEL, 'VIP');
  assert.equal(VIP_STYLE_CONFIG.label, 'VIP');
  assert.equal(STATUS_MESSAGE_PRESETS.length >= 6, true);
  assert.equal(EXTENDED_REACTION_EMOJIS.length, 24);
  assert.equal(SLASH_COMMAND_HINTS.length, 5);

  const now = 1_750_000_000_000;
  const discovered = collectDiscoveredUsers({
    selfProfile: {
      userId: 'u_me',
      nickname: '自分',
      statusMessage: '',
      avatarUrl: '',
      isOwner: false,
      isVip: false,
    },
    friends: [
      {
        friendId: 'u_friend_1',
        ownerId: 'u_me',
        nickname: '友達A',
        statusMessage: 'こんにちは',
        avatarUrl: '',
        roomId: 'dm_1',
        addedAtMs: 500_000,
      },
    ],
    rooms: [],
    recentAccounts: [],
    allUsers: [
      {
        userId: 'u_stranger_vip',
        nickname: 'VIPユーザー',
        statusMessage: '雑談OK',
        avatarUrl: '',
        isVip: true,
        isOwner: false,
        updatedAtMs: now - 3 * 60_000,
      },
      {
        userId: 'u_stranger_owner',
        nickname: 'オーナー',
        statusMessage: '管理者',
        avatarUrl: '',
        isOwner: true,
        ownerEpoch: CURRENT_OWNER_EPOCH,
        isVip: true,
        updatedAtMs: now - 30_000,
      },
      {
        userId: 'u_stranger_plain',
        nickname: '一般さん',
        statusMessage: '初めまして',
        avatarUrl: '',
        isOwner: false,
        isVip: false,
        updatedAtMs: now - 2 * 3600_000,
      },
    ],
    roomPresence: [
      {
        userId: 'u_stranger_owner',
        roomId: 'r_main',
        nickname: 'オーナー',
        avatarUrl: '',
        isOwner: true,
        ownerEpoch: CURRENT_OWNER_EPOCH,
        lastActiveAtMs: now - 10_000,
      },
    ],
    nowMs: now,
  });

  // Global /users collection exposes non-friend users in linelike
  assert.equal(discovered.some((u) => u.userId === 'u_stranger_vip' && u.isVip && u.source === 'directory'), true);
  assert.equal(discovered.some((u) => u.userId === 'u_stranger_plain'), true);

  const friendIds = new Set(['u_friend_1']);
  const directoryPool = discovered.filter((u) => u.userId !== 'u_me');
  assert.equal(
    filterDirectoryUsers({
      users: directoryPool,
      query: '',
      roleFilter: 'vip',
      friendIds,
      canViewUserIds: false,
    }).map((u) => u.userId).join(','),
    'u_stranger_vip'
  );
  assert.equal(
    filterDirectoryUsers({
      users: directoryPool,
      query: '',
      roleFilter: 'owner',
      friendIds,
      canViewUserIds: false,
    }).map((u) => u.userId).join(','),
    'u_stranger_owner'
  );
  assert.equal(
    filterDirectoryUsers({
      users: directoryPool,
      query: '',
      roleFilter: 'not_friend',
      friendIds,
      canViewUserIds: false,
    }).some((u) => u.userId === 'u_friend_1'),
    false
  );
  // Raw ID search only works when viewer has VIP/Owner permission
  assert.equal(
    filterDirectoryUsers({
      users: directoryPool,
      query: 'u_stranger_plain',
      roleFilter: 'all',
      friendIds,
      canViewUserIds: false,
    }).length,
    0
  );
  assert.equal(
    filterDirectoryUsers({
      users: directoryPool,
      query: 'u_stranger_plain',
      roleFilter: 'all',
      friendIds,
      canViewUserIds: true,
    }).length,
    1
  );

  // Relative active time formatter
  assert.equal(formatRelativeActiveTime(now - 20_000, now), 'オンライン');
  assert.equal(formatRelativeActiveTime(now - 5 * 60_000, now), '5分前');
  assert.equal(formatRelativeActiveTime(now - 3 * 3600_000, now), '3時間前');
  assert.equal(formatRelativeActiveTime(0, now), '登録済み');

  // Rich text parsing
  const segs = parseFormattedMessageSegments(
    '確認お願い **重要** `npm test` ~~古い~~ @太郎 https://example.com\n```ts\nconst x = 1;\n```'
  );
  assert.equal(segs.some((s) => s.kind === 'bold' && s.value === '重要'), true);
  assert.equal(segs.some((s) => s.kind === 'inlinecode' && s.value === 'npm test'), true);
  assert.equal(segs.some((s) => s.kind === 'strike' && s.value === '古い'), true);
  assert.equal(segs.some((s) => s.kind === 'mention' && s.value === '@太郎'), true);
  assert.equal(segs.some((s) => s.kind === 'url' && s.value === 'https://example.com'), true);
  assert.equal(segs.some((s) => s.kind === 'codeblock' && s.lang === 'ts' && s.code === 'const x = 1;'), true);

  // Slash commands & Roulette
  assert.equal(executeSlashCommand('/dice 20', () => 0.5).outputText, '🎲 サイコロ(1〜20): **11**');
  assert.equal(executeSlashCommand('/dice 9999').error !== undefined, true);
  assert.equal(executeSlashCommand('/coin', () => 0.1).outputText, '🪙 コイントス: **表**');
  assert.equal(executeSlashCommand('/coin', () => 0.9).outputText, '🪙 コイントス: **裏**');
  assert.equal(executeSlashCommand('/omikuji', () => 0).handled, true);
  assert.equal(executeSlashCommand('/shrug').outputText, '¯\\_(ツ)_/¯');
  assert.equal(executeSlashCommand('/roulette 寿司,焼肉', () => 0.9).outputText, '🎯 ルーレット抽選（2候補）→ **焼肉** が選ばれました！');
  assert.equal(executeSlashCommand('こんにちは').handled, false);
  assert.deepEqual(spinRouletteChoice(['A', 'B', 'C'], () => 0.4), { winner: 'B', index: 1, total: 3 });
  assert.equal(spinRouletteChoice(['単独']), null);

  // Room stats (including video)
  const stats = computeRoomStats([
    { senderId: 'u1', senderName: '太郎', type: 'text', reactions: { u2: '👍', u3: '❤️' } },
    { senderId: 'u1', senderName: '太郎', type: 'image', reactions: {} },
    { senderId: 'u2', senderName: '花子', type: 'video', reactions: {} },
    { senderId: 'u2', senderName: '花子', type: 'sticker', reactions: { u1: '🎉' } },
    { senderId: 'u2', senderName: '花子', type: 'voice', reactions: {} },
  ]);
  assert.equal(stats.totalMessages, 5);
  assert.equal(stats.textCount, 1);
  assert.equal(stats.imageCount, 1);
  assert.equal(stats.videoCount, 1);
  assert.equal(stats.stickerCount, 1);
  assert.equal(stats.voiceCount, 1);
  assert.equal(stats.reactionCount, 3);
  assert.equal(stats.activeSendersCount, 2);
  assert.equal(stats.topSpeakers[0].count, 3);
});

test('Friend requests, Image-Only VOOM, Owner Server Status + Classic Text Dump, Split Bill, and VOOM/Games notifications', () => {
  // Friend request ID derivation (directional)
  const reqAB = deriveFriendRequestId('u_alice', 'u_bob');
  const reqBA = deriveFriendRequestId('u_bob', 'u_alice');
  assert.notEqual(reqAB, reqBA);
  assert.match(reqAB, /^[a-zA-Z0-9_-]{1,128}$/);

  const longReq = deriveFriendRequestId('u_' + 'a'.repeat(80), 'u_' + 'b'.repeat(80));
  assert.equal(longReq.startsWith('freq_'), true);
  assert.equal(longReq.length <= 128, true);

  // VOOM image-only stories & TTL filtering
  const now = 1_700_000_000_000;
  assert.equal(isVoomStoryActive({ kind: 'post', expiresAtMs: 0, imageUrl: 'https://img/a.jpg' }, now), false);
  assert.equal(isVoomStoryActive({ kind: 'story', expiresAtMs: now + 10_000, imageUrl: '' }, now), false);
  assert.equal(isVoomStoryActive({ kind: 'story', expiresAtMs: now - 1, imageUrl: 'https://img/a.jpg' }, now), false);
  assert.equal(isVoomStoryActive({ kind: 'story', expiresAtMs: now + 60_000, imageUrl: 'https://img/a.jpg' }, now), true);

  const grouped = groupActiveVoomStoriesByAuthor(
    [
      {
        postId: 'st1',
        kind: 'story',
        authorId: 'u1',
        authorName: '花子',
        authorAvatarUrl: '',
        caption: 'おはよう',
        imageUrl: 'https://img/1.jpg',
        likes: {},
        commentCount: 0,
        expiresAtMs: now + 5000,
        createdAtMs: now - 2000,
        updatedAtMs: now - 2000,
      },
      {
        postId: 'st2',
        kind: 'story',
        authorId: 'u1',
        authorName: '花子',
        authorAvatarUrl: '',
        caption: 'ランチ',
        imageUrl: 'https://img/2.jpg',
        likes: {},
        commentCount: 0,
        expiresAtMs: now + 8000,
        createdAtMs: now - 500,
        updatedAtMs: now - 500,
      },
      {
        postId: 'st_expired',
        kind: 'story',
        authorId: 'u2',
        authorName: '期限切れ太郎',
        authorAvatarUrl: '',
        caption: '',
        imageUrl: 'https://img/3.jpg',
        likes: {},
        commentCount: 0,
        expiresAtMs: now - 10,
        createdAtMs: now - 90_000,
        updatedAtMs: now - 90_000,
      },
    ],
    now
  );
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].stories.length, 2);
  assert.equal(grouped[0].stories[0].postId, 'st1');

  const liked = toggleVoomLikeMap({}, 'u_me');
  assert.equal(liked['u_me'], '❤️');
  assert.deepEqual(toggleVoomLikeMap(liked, 'u_me'), {});

  // Server monitoring helpers + Classic Text View formatter
  assert.equal(formatBytesHuman(0), '0 B');
  assert.equal(formatBytesHuman(512), '512 B');
  assert.equal(formatBytesHuman(2048), '2.0 KB');
  assert.equal(formatBytesHuman(2 * 1024 * 1024), '2.00 MB');

  const counts = {
    users: 5,
    voomPosts: 2,
    customStickers: 1,
    friendRequests: 1,
    bans: 0,
    rooms: 2,
    sampledMessages: 10,
  };
  assert.equal(computeServerLoadLevel(counts, 50_000), 'healthy');
  assert.equal(computeServerLoadLevel(counts, 3 * 1024 * 1024), 'elevated');
  assert.equal(computeServerLoadLevel(counts, 9 * 1024 * 1024), 'heavy');

  const classicDump = formatServerItemsAsClassicText(
    [
      {
        id: 'voom_1',
        category: 'voom',
        collectionPath: 'voomPosts',
        title: '[VOOM投稿] 花子',
        subtitle: '写真テスト',
        sizeBytes: 4096,
        createdAtMs: now,
      },
    ],
    {
      sampledAtMs: now,
      elapsedMs: 142,
      counts,
      estimatedTotalBytes: 4096,
      remainingBytes: SPARK_QUOTA_BYTES - 4096,
      remainingPercent: 99.99,
      loadLevel: 'healthy',
    }
  );
  assert.equal(classicDump.includes('LINELIKE SERVER AUDIT (CLASSIC TEXT VIEW)'), true);
  assert.equal(classicDump.includes('voomPosts/voom_1'), true);
  assert.equal(classicDump.includes('STATUS: HEALTHY'), true);
  assert.equal(classicDump.includes('TIME: 142ms'), true);

  // Split bill calculator
  assert.deepEqual(calculateSplitBill({ totalYen: 10000, peopleCount: 3, rounding: 'ceil_100' }), {
    perPersonYen: 3400,
    totalCollectedYen: 10200,
    remainderYen: 200,
  });
  assert.deepEqual(calculateSplitBill({ totalYen: 1000, peopleCount: 3, rounding: 'exact' }), {
    perPersonYen: 334,
    totalCollectedYen: 1002,
    remainderYen: 2,
  });

  // Widened activeTab triggers notifications when browsing voom or games tabs
  assert.equal(
    shouldTriggerInAppNotification({
      roomId: 'r1',
      activeRoomId: 'r1',
      lastSenderId: 'u_friend',
      myUserId: 'u_me',
      lastMessageAtMs: 5000,
      previousSeenAtMs: 1000,
      isMuted: false,
      isKeepMemo: false,
      activeTab: 'voom',
      hasWindowFocus: true,
      isDocumentHidden: false,
    }),
    true
  );
  assert.equal(
    shouldTriggerInAppNotification({
      roomId: 'r1',
      activeRoomId: 'r1',
      lastSenderId: 'u_friend',
      myUserId: 'u_me',
      lastMessageAtMs: 5000,
      previousSeenAtMs: 1000,
      isMuted: false,
      isKeepMemo: false,
      activeTab: 'games',
      hasWindowFocus: true,
      isDocumentHidden: false,
    }),
    true
  );
});

test('V.5.1.0: Video preview, VOOM story expiry, Supabase 500MB quota, test-account detection, and utilities', () => {
  assert.equal(APP_VERSION, 'V.5.1.0');
  assert.ok(APP_CHANGELOG.length >= 6);
  assert.equal(APP_CHANGELOG[0].version, APP_VERSION);

  assert.equal(getMessagePreviewText({ type: 'video', text: '', stickerId: '' }), '動画を送信しました');

  const now = 1_750_000_000_000;
  assert.equal(
    isVoomStoryActive({ kind: 'story', expiresAtMs: now + 60_000, imageUrl: '', videoUrl: 'https://filenowsv.com/files/v.mp4' }, now),
    true
  );
  assert.equal(
    isVoomPostExpired({ kind: 'story', expiresAtMs: now - 1 }, now),
    true
  );
  assert.equal(
    isVoomPostExpired({ kind: 'landscape', expiresAtMs: 0 }, now),
    false
  );

  // Server Supabase Free 500 MiB quota calculation
  const quota = computeServerQuotaSummary(
    1024 * 1024,
    {
      users: 10,
      voomPosts: 5,
      customStickers: 2,
      friendRequests: 0,
      bans: 0,
      rooms: 3,
      sampledMessages: 20,
    },
    { users: 5, voomPosts: 5, customStickers: 2 }
  );
  assert.equal(quota.quotaBytes, SPARK_QUOTA_BYTES);
  assert.equal(quota.estimatedDatabaseBytes, 1024 * 1024 + 5 * 1200);
  assert.equal(quota.remainingBytes, SPARK_QUOTA_BYTES - quota.estimatedDatabaseBytes);
  assert.ok(quota.remainingPercent > 99 && quota.remainingPercent <= 100);

  // Test user / test VOOM detection
  assert.equal(isLikelyTestUserName('テスト'), true);
  assert.equal(isLikelyTestUserName('テスト太郎'), true);
  assert.equal(isLikelyTestUserName('Playwright検証'), true);
  assert.equal(isLikelyTestUserName('スタンプ検証'), true);
  assert.equal(isLikelyTestUserName('みかんテスト(ほぼほぼ使い捨て)'), true);
  assert.equal(isLikelyTestUserName('VerifyTemp5'), true);
  assert.equal(isLikelyTestUserName('みかん'), false);
  assert.equal(isLikelyTestUserName('普通のユーザー'), false);
  assert.equal(isLikelyTestVoomCaption('PlaywrightからテストVOOM投稿です！'), true);
  assert.equal(isLikelyTestVoomCaption('今日のごはん美味しい'), false);

  // Team splitter
  const teams = splitMembersIntoTeams(['A', 'B', 'C', 'D', 'E', 'A'], 2, () => 0.1);
  assert.equal(teams.length, 2);
  assert.equal(teams[0].members.length + teams[1].members.length, 5);

  // Event countdown
  const future = computeEventCountdown(now + (2 * 24 + 3) * 60 * 60 * 1000, now);
  assert.equal(future.isPast, false);
  assert.equal(future.days, 2);
  assert.equal(future.hours, 3);
  assert.equal(future.label, 'あと 2日 3時間');

  // Text metrics
  const metrics = analyzeTextMetrics('あいう\nABC');
  assert.equal(metrics.chars, 7);
  assert.equal(metrics.charsNoSpaces, 6);
  assert.equal(metrics.lines, 2);
  assert.equal(metrics.words, 2);
  assert.equal(metrics.utf8Bytes, 3 * 3 + 1 + 3);
});

test('u_ID optional password auth helpers, stickerBurstMode pref, and room+directory user discovery work accurately', () => {
  // Password validation: empty string allowed (passwordless / clear), 1-3 chars rejected, >=4 chars accepted
  assert.equal(validateNewLoginPassword(''), null);
  assert.equal(validateNewLoginPassword('   '), null);
  assert.ok(validateNewLoginPassword('123'));
  assert.equal(validateNewLoginPassword('1234'), null);
  assert.ok(validateNewLoginPassword('x'.repeat(65)));

  // Empty stored hash allows u_ID-only login with no password
  assert.equal(verifyUserLoginPasswordHash('u_alpha', '', ''), true);
  assert.equal(verifyUserLoginPasswordHash('u_alpha', 'anything', ''), true);

  // Configured hash requires exact salted password match
  const hashA = hashUserLoginPassword('u_alpha', 'secret123');
  assert.equal(hashA.length, 64);
  assert.equal(verifyUserLoginPasswordHash('u_alpha', 'secret123', hashA), true);
  assert.equal(verifyUserLoginPasswordHash('u_alpha', '', hashA), false);
  assert.equal(verifyUserLoginPasswordHash('u_alpha', 'wrong123', hashA), false);
  assert.equal(verifyUserLoginPasswordHash('u_beta', 'secret123', hashA), false);
  assert.equal(deriveAuthPasswordNoteId('u_alpha'), 'auth_pw_u_alpha');

  // stickerBurstMode defaults to false and persists via saveChatPreferences
  assert.equal(DEFAULT_CHAT_PREFERENCES.stickerBurstMode, false);
  const storageMap = new Map<string, string>();
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, v);
      },
      removeItem: (k: string) => {
        storageMap.delete(k);
      },
    },
  };
  try {
    assert.equal(loadChatPreferences().stickerBurstMode, false);
    saveChatPreferences({ ...DEFAULT_CHAT_PREFERENCES, stickerBurstMode: true });
    assert.equal(loadChatPreferences().stickerBurstMode, true);
  } finally {
    (globalThis as { window?: unknown }).window = prevWin;
  }

  // Room + directory merge discovers members even before they were added as friends
  const merged = collectDiscoveredUsers({
    selfProfile: { userId: 'u_me', nickname: '自分', statusMessage: '', avatarUrl: '' },
    friends: [],
    rooms: [
      {
        roomId: 'grp_1',
        name: '吹奏楽部',
        type: 'group',
        memberIds: ['u_me', 'u_recovered_sender'],
        lastMessageText: 'テスト',
        lastMessageAtMs: 5000,
        lastSenderId: 'u_recovered_sender',
        isPinned: false,
        pinnedMessageId: '',
        pinnedPreview: '',
        pinnedSenderName: '',
      },
    ],
    recentAccounts: [],
    allUsers: [
      {
        userId: 'u_recovered_sender',
        nickname: 'TNTSaku',
        statusMessage: '',
        avatarUrl: '',
        updatedAtMs: 4000,
      },
    ],
  });
  const found = merged.find((u) => u.userId === 'u_recovered_sender');
  assert.ok(found);
  assert.equal(found?.nickname, 'TNTSaku');
  assert.deepEqual(found?.roomIds, ['grp_1']);
});






