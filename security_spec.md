# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Unenumerable Rooms**: `/rooms` forbids `list` queries so attackers cannot scrape active room passphrases or room IDs; access requires knowing the deterministic `roomId` derived from `?room=<passphrase>`.
2. **Parent Existence (Master Gate)**: A message under `/rooms/{roomId}/messages/{messageId}` cannot be created unless `/rooms/{roomId}` exists (`exists(...)`) and `incoming().roomId == roomId`.
3. **Strict Schema & No Ghost Fields**: Every document in `/rooms` and `/rooms/{roomId}/messages` enforces `keys().hasAll(...)` and `keys().hasOnly(...)` matching `firebase-blueprint.json`.
4. **Controlled Message Updates**: After creation, `id`, `roomId`, `senderId`, `senderName`, `type`, `imageUrl`, `videoUrl`, `stickerId`, `audioUrl`, and `createdAt` are immutable; updates may ONLY (a) append to `readBy` / set `expireAtMs`, (b) update `reactions`, or (c) edit `text` + `editedAtMs` on `type == 'text'` messages.
5. **Temporal Integrity & Bounded Payloads**: `createdAt` and `updatedAt` must equal `request.time`. All IDs match `^[a-zA-Z0-9_-]+$` (max 64 chars), `text` <= 2000 chars, `imageUrl` <= 350,000 chars, `videoUrl` <= 2,048 chars (`https://`).
6. **Web Push Subscriptions & SSRF Guard**: `/users/{userId}/pushSubscriptions/{subId}` enforces strict `https://` endpoint syntax; backend `/api/push/*` rejects loopback/private IP/HTTP endpoints before invoking `web-push`, and `/api/media/*` strictly restricts outbound resolution to `https://d.kuku.lu/<hash>` and `https://*.filenowsv.com/files/*`.
7. **Server-Saved Custom Stickers & Moderation**: `/customStickers/{stickerId}` enforces strict schema, bounded `https://` or `data:image/` URLs (<= 350KB), and `scope == 'global'` bounded list queries; `/bans/{userId}` and `/rooms/{roomId}/presence/{presenceUserId}` enforce `isValidId` and temporal integrity.
8. **Role Isolation, Owner Epoch & Public Directory**: Owner privileges (`isOwner` + `ownerEpoch === 2`) and VIP (`AdminLike` salted SHA-256 hash; immutable `"VIP"` badge + `u_...` visibility only) are strictly decoupled; pre-epoch Owner flags are automatically ignored and cleared. `/users/{userId}` holds only public profile fields (no email/PII) and supports query-safe bounded `list` queries (`where('userId', '>=', '')`).
9. **Friend Requests & VOOM Video/Photo Hosting**: `/friendRequests/{requestId}` enforces deterministic IDs, `fromUserId != toUserId`, parent existence in `/users`, strict state transitions (`pending` / `accepted` / `declined`), and scoped queries; `/voomPosts/{postId}` and `/voomPosts/{postId}/comments/{commentId}` support `story`, `post`, `landscape`, and `short` kinds with `https://` external video URLs (`d.kuku.lu`/`filenowsv.com`) or bounded images, auto-expiring 24h stories, bounded `likes` (<= 100), and Master Gate existence on comments.

## 2. Dirty Dozen Payloads (Must All Be Denied)
1. **Room Enumeration**: `list /rooms` (scraping rooms).
2. **Invalid Room ID Poisoning**: `create /rooms/bad$id!` with invalid characters.
3. **Room Ghost Field Injection**: `create /rooms/r_abc` with extra field `isAdmin: true`.
4. **Client Timestamp Forgery on Room**: `create /rooms/r_abc` with backdated `createdAt`.
5. **Orphan Message Create**: `create /rooms/nonexistent_room/messages/m_1` without parent room.
6. **Message Room Mismatch**: `create /rooms/r_abc/messages/m_1` with `roomId: "r_other"`.
7. **Message Ghost Field Injection**: `create /rooms/r_abc/messages/m_1` with extra `verified: true`.
8. **Pre-populated readBy Spoofing**: `create /rooms/r_abc/messages/m_1` with `readBy: ["user_2"]`.
9. **Oversized Text Denial-of-Wallet**: `create /rooms/r_abc/messages/m_1` with `text` length 2001.
10. **Empty Text Message**: `create /rooms/r_abc/messages/m_1` with `type: "text"`, `text: ""`.
11. **Content Tampering on Update**: `update /rooms/r_abc/messages/m_1` modifying `text` or `senderId`.
12. **Unbounded readBy Array**: `update /rooms/r_abc/messages/m_1` with 51 entries in `readBy`.
