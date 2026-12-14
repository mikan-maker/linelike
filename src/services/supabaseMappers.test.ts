import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mapCallSessionRow,
  mapCustomStickerRow,
  mapFriendRequestRow,
  mapFriendRow,
  mapMessageRow,
  mapRoomNoteRow,
  mapRoomPollRow,
  mapRoomPresenceRow,
  mapRoomRow,
  mapScheduledMessageRow,
  mapUserBanRow,
  mapUserProfileRow,
  mapVoomCommentRow,
  mapVoomPostRow,
  sortMessagesChronologically,
} from './supabaseMappers';
import { CURRENT_OWNER_EPOCH } from '../utils/chatLogic';

test('Supabase row mappers preserve latest timestamps, reactions, replyTo, and role metadata', () => {
  const msgOlder = mapMessageRow({
    id: 'm_1',
    room_id: 'room_abc',
    sender_id: 'u_alice',
    sender_name: 'Alice',
    sender_is_owner: true,
    sender_owner_epoch: CURRENT_OWNER_EPOCH,
    sender_is_vip: true,
    type: 'text',
    text: '前のメッセージ',
    created_at_ms: 1000,
    updated_at_ms: 1000,
    reactions: { u_bob: '👍' },
    read_by: ['u_bob'],
  });

  const msgNewer = mapMessageRow({
    id: 'm_2',
    room_id: 'room_abc',
    sender_id: 'u_bob',
    sender_name: 'Bob',
    type: 'video',
    video_url: 'https://d.kuku.lu/sample.mp4',
    reply_to: { messageId: 'm_1', senderName: 'Alice', preview: '前のメッセージ' },
    created_at_ms: 5000,
    updated_at_ms: 5000,
    reactions: {},
    read_by: [],
  });

  // Simulated DESC query result ([msgNewer, msgOlder]) + duplicate edited version
  const msgOlderEdited = { ...msgOlder, text: '編集済み', updatedAtMs: 6000 };
  const sorted = sortMessagesChronologically([msgNewer, msgOlder, msgOlderEdited]);

  assert.equal(sorted.length, 2);
  assert.equal(sorted[0].id, 'm_1');
  assert.equal(sorted[0].text, '編集済み');
  assert.equal(sorted[0].senderIsOwner, true);
  assert.equal(sorted[1].id, 'm_2');
  assert.equal(sorted[1].videoUrl, 'https://d.kuku.lu/sample.mp4');
  assert.equal(sorted[1].replyTo?.messageId, 'm_1');

  const user = mapUserProfileRow({
    user_id: 'u_1',
    nickname: 'テスト太郎',
    is_owner: true,
    owner_epoch: 1, // legacy epoch must NOT grant owner
    is_vip: true,
    updated_at_ms: 2000,
  });
  assert.equal(user.isOwner, false);
  assert.equal(user.isVip, true);
  assert.equal(user.updatedAtMs, 2000);

  const room = mapRoomRow({
    room_id: 'dm_1',
    type: 'dm',
    name: 'Bob',
    member_ids: ['u_1', 'u_2'],
    last_message_text: '最新メッセージ',
    last_message_at_ms: 9999,
    last_sender_id: 'u_2',
    is_pinned: true,
    is_locked: false,
    slow_mode_sec: 15,
  });
  assert.equal(room.isPinned, true);
  assert.equal(room.lastMessageAtMs, 9999);
  assert.equal(room.slowModeSec, 15);

  const friend = mapFriendRow({ friend_id: 'u_2', owner_id: 'u_1', room_id: 'dm_1', added_at_ms: 500 });
  assert.equal(friend.friendId, 'u_2');

  const scheduled = mapScheduledMessageRow({
    schedule_id: 'sch_1',
    owner_id: 'u_1',
    room_id: 'r1',
    text: 'おはよう',
    send_at_ms: 8888,
  });
  assert.equal(scheduled.id, 'sch_1');
  assert.equal(scheduled.sendAtMs, 8888);

  const presence = mapRoomPresenceRow({ user_id: 'u_1', room_id: 'r1', last_active_at_ms: 4000 });
  assert.equal(presence.lastActiveAtMs, 4000);

  const poll = mapRoomPollRow({
    poll_id: 'p1',
    room_id: 'r1',
    question: 'ランチどこ？',
    options: ['寿司', 'ラーメン'],
    votes: { u_1: '0' },
  });
  assert.deepEqual(poll.options, ['寿司', 'ラーメン']);

  const note = mapRoomNoteRow({ note_id: 'n1', room_id: 'r1', title: '持物', checklist: ['[ ] 鍵'] });
  assert.deepEqual(note.checklist, ['[ ] 鍵']);

  const ban = mapUserBanRow({ user_id: 'u_9', banned_until_ms: 123456, reason: '連投' });
  assert.equal(ban.bannedUntilMs, 123456);

  const sticker = mapCustomStickerRow({
    sticker_id: 'cstk_1',
    label: '笑顔',
    keywords: ['笑顔'],
    image_url: 'https://d.kuku.lu/stk.webp',
  });
  assert.equal(sticker?.stickerId, 'cstk_1');
  assert.equal(mapCustomStickerRow({ sticker_id: 'empty', image_url: '' }), null);

  const freq = mapFriendRequestRow({ request_id: 'req1', from_user_id: 'u1', to_user_id: 'u2', status: 'pending' });
  assert.equal(freq.status, 'pending');

  const voom = mapVoomPostRow({
    post_id: 'v1',
    kind: 'short',
    video_url: 'https://d.kuku.lu/v.mp4',
    likes: { u1: '❤️' },
  });
  assert.equal(voom.mediaType, 'video');
  assert.equal(voom.likes.u1, '❤️');

  const comment = mapVoomCommentRow({ comment_id: 'c1', post_id: 'v1', text: 'すごい！' });
  assert.equal(comment.text, 'すごい！');

  const call = mapCallSessionRow({ call_id: 'call1', room_id: 'r1', call_type: 'video', status: 'ringing' });
  assert.equal(call.callType, 'video');
  assert.equal(call.status, 'ringing');
});
