import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import appletFirebaseConfig from '../firebase-applet-config.json';

// ============================================================================
// 【Firebase設定値（firebaseConfig）の貼り付け場所】
// ご自身のFirebaseプロジェクトに切り替える場合は、以下の USE_CUSTOM_CONFIG を true にし、
// Firebase Console（プロジェクト設定 > マイアプリ）から取得した firebaseConfig の値を貼り付けてください。
// 初期状態（false）では自動プロビジョニングされた firebase-applet-config.json を使用します。
// ============================================================================
const USE_CUSTOM_CONFIG = false;
export const isCustomFirebaseConfig = USE_CUSTOM_CONFIG;

const CUSTOM_FIREBASE_CONFIG: FirebaseOptions & { firestoreDatabaseId?: string } = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
  // 標準の (default) Firestore データベースを使う場合は空文字のままか削除してください
  firestoreDatabaseId: '',
};

const activeConfig = USE_CUSTOM_CONFIG
  ? CUSTOM_FIREBASE_CONFIG
  : (appletFirebaseConfig as FirebaseOptions & { firestoreDatabaseId?: string });

export const app = initializeApp(activeConfig);

// AI Studioのプロビジョニング済みDB（名前付きDB）と標準DBの両方に対応
export const db = activeConfig.firestoreDatabaseId
  ? getFirestore(app, activeConfig.firestoreDatabaseId)
  : getFirestore(app);

export const storage = getStorage(app);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
