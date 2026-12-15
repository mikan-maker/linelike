import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRunQueryPayload,
  decodeFirestoreFields,
  extractDocumentsFromRunQueryResponse,
  extractFirestoreDocId,
  extractTimestampMs,
  inferRoomTypeFromDocId,
} from './firestoreRestMapper.ts';

test('firestoreRestMapper decodes nested maps, arrays, integers, timestamps, and doc IDs', () => {
  assert.equal(
    extractFirestoreDocId(
      'projects/demo/databases/db/documents/rooms/grp_abc/messages/m_123'
    ),
    'm_123'
  );

  const decoded = decodeFirestoreFields({
    nickname: { stringValue: 'みかん' },
    isOwner: { booleanValue: false },
    ownerEpoch: { integerValue: '2' },
    tags: {
      arrayValue: {
        values: [{ stringValue: 'u_1' }, { stringValue: 'u_2' }],
      },
    },
    reactions: {
      mapValue: {
        fields: {
          u_1: { stringValue: '❤️' },
        },
      },
    },
    createdAt: { timestampValue: '2026-12-13T10:00:00Z' },
  });

  assert.equal(decoded.nickname, 'みかん');
  assert.equal(decoded.isOwner, false);
  assert.equal(decoded.ownerEpoch, 2);
  assert.deepEqual(decoded.tags, ['u_1', 'u_2']);
  assert.deepEqual(decoded.reactions, { u_1: '❤️' });
  assert.equal(decoded.createdAt, Date.parse('2026-12-13T10:00:00Z'));

  assert.equal(extractTimestampMs(decoded.createdAt), Date.parse('2026-12-13T10:00:00Z'));
  assert.equal(inferRoomTypeFromDocId('grp_mx9lyb8l', 'passphrase'), 'group');
  assert.equal(inferRoomTypeFromDocId('dm_123', 'passphrase'), 'dm');
  assert.equal(inferRoomTypeFromDocId('r_abc', 'passphrase'), 'passphrase');
});

test('buildRunQueryPayload and extractDocumentsFromRunQueryResponse follow firestore.rules constraints', () => {
  const payload = buildRunQueryPayload({
    collectionId: 'users',
    fieldPath: 'userId',
    op: 'GREATER_THAN_OR_EQUAL',
    value: '',
    limit: 300,
    orderByField: 'userId',
    startAfterString: 'u_100',
  });

  assert.deepEqual(payload, {
    structuredQuery: {
      from: [{ collectionId: 'users' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'userId' },
          op: 'GREATER_THAN_OR_EQUAL',
          value: { stringValue: '' },
        },
      },
      limit: 300,
      orderBy: [{ field: { fieldPath: 'userId' }, direction: 'ASCENDING' }],
      startAt: {
        values: [{ stringValue: 'u_100' }],
        before: false,
      },
    },
  });

  const docs = extractDocumentsFromRunQueryResponse([
    { readTime: '2026-12-15T00:00:00Z' },
    {
      document: {
        name: 'projects/p/databases/d/documents/users/u_1',
        fields: { userId: { stringValue: 'u_1' }, nickname: { stringValue: '太郎' } },
      },
      readTime: '2026-12-15T00:00:00Z',
    },
  ]);

  assert.equal(docs.length, 1);
  assert.equal(extractFirestoreDocId(docs[0]?.name), 'u_1');
});
