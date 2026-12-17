import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  Calculator,
  Camera,
  Check,
  CloudDownload,
  Copy,
  CornerDownLeft,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Smile,
  Sparkles,
  Type,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  compressAvatarImage,
  fetchUserHasLoginPassword,
  saveUserPushSubscription,
  setUserLoginPassword,
  syncUserProfileToCloud,
} from '../services/chatService';
import { migrateLegacyFirebaseToSupabase } from '../services/firebaseMigrationService';
import {
  DEFAULT_OWNER_TITLE,
  loadRecentAccounts,
  MAX_NICKNAME_LENGTH,
  MAX_STATUS_LENGTH,
  MAX_USER_PASSWORD_LENGTH,
  OWNER_STYLES,
  removeRecentAccount,
  sanitizeOwnerTitle,
  STATUS_MESSAGE_PRESETS,
  validateNewLoginPassword,
  type ChatBubbleDensity,
  type ChatFontSize,
  type ChatPreferences,
  type ChatUserProfile,
  type OwnerPreferences,
  type OwnerStyleId,
  type RecentAccount,
  type VipPreferences,
} from '../utils/chatLogic';
import {
  fetchVapidStatus,
  getNotificationDiagnostics,
  getNotificationPermissionState,
  requestBrowserNotificationPermission,
  sendTestWebPush,
  showChatOsNotification,
  subscribeDeviceToWebPush,
  updateAppBadge,
  type BrowserNotificationPermission,
  type NotificationDiagnostics,
} from '../utils/notifications';
import { shouldAutoResubscribePushStatus } from '../utils/pushHelpers';
import { Avatar } from './Avatar';
import { OwnerBadgeChip, OwnerName, VipBadgeChip } from './OwnerBadge';
import { PWAInstallButton, PWAInstallGuideModal } from './PWAInstallButton';

interface SettingsTabProps {
  profile: ChatUserProfile;
  stealthMode: boolean;
  preferences: ChatPreferences;
  ownerPrefs: OwnerPreferences;
  vipPrefs: VipPreferences;
  onUpdateProfile: (next: ChatUserProfile) => Promise<void>;
  onRestoreAccount: (transferId: string, password?: string) => Promise<void>;
  onCreateNewAccount: (nickname: string, initialPassword?: string) => Promise<void>;
  onToggleStealth: () => void;
  onUpdatePreferences: (next: ChatPreferences) => void;
  onUnlockOwner: (password: string) => Promise<boolean>;
  onRevokeOwner: () => Promise<void>;
  onUpdateOwnerPrefs: (next: OwnerPreferences) => Promise<void>;
  onOpenOwnerConsole: () => void;
  onUnlockVip: (password: string) => Promise<boolean>;
  onRevokeVip: () => void | Promise<void>;
  onUpdateVipPrefs: (next: VipPreferences) => void;
  onTriggerTestInAppBanner?: () => void;
  onOpenUtilitySuite?: () => void;
  unreadTalkCount?: number;
}

export function SettingsTab({
  profile,
  stealthMode,
  preferences,
  ownerPrefs,
  vipPrefs,
  onUpdateProfile,
  onRestoreAccount,
  onCreateNewAccount,
  onToggleStealth,
  onUpdatePreferences,
  onUnlockOwner,
  onRevokeOwner,
  onUpdateOwnerPrefs,
  onOpenOwnerConsole,
  onUnlockVip,
  onRevokeVip,
  onUpdateVipPrefs,
  onTriggerTestInAppBanner,
  onOpenUtilitySuite,
  unreadTalkCount = 0,
}: SettingsTabProps) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [statusMessage, setStatusMessage] = useState(profile.statusMessage);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [isSaving, setIsSaving] = useState(false);

  const [transferInput, setTransferInput] = useState('');
  const [transferPassword, setTransferPassword] = useState('');
  const [showTransferPassword, setShowTransferPassword] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isSwitchModalOpen, setIsSwitchModalOpen] = useState(false);
  const [switchModalError, setSwitchModalError] = useState('');
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [showNewAccountPassword, setShowNewAccountPassword] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [recentAccounts, setRecentAccounts] = useState<RecentAccount[]>(() =>
    loadRecentAccounts()
  );

  // Account login password management
  const [hasLoginPassword, setHasLoginPassword] = useState(false);
  const [isPasswordStatusLoaded, setIsPasswordStatusLoaded] = useState(false);
  const [isPasswordPanelOpen, setIsPasswordPanelOpen] = useState(false);
  const [currentPasswordDraft, setCurrentPasswordDraft] = useState('');
  const [newPasswordDraft, setNewPasswordDraft] = useState('');
  const [showPasswordDraft, setShowPasswordDraft] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [copiedId, setCopiedId] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isMigratingFirebase, setIsMigratingFirebase] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationPermission>(() =>
    getNotificationPermissionState()
  );
  const [diagnostics, setDiagnostics] = useState<NotificationDiagnostics | null>(null);
  const [isSendingTestNotif, setIsSendingTestNotif] = useState(false);
  const [isRegisteringPush, setIsRegisteringPush] = useState(false);
  const [badgeTestStatus, setBadgeTestStatus] = useState<string | null>(null);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const { isInstalled, isIOS } = usePWAInstall();

  const [ownerPasswordInput, setOwnerPasswordInput] = useState('');
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [isUnlockingOwner, setIsUnlockingOwner] = useState(false);
  const [ownerTitleDraft, setOwnerTitleDraft] = useState(
    ownerPrefs.ownerTitle || DEFAULT_OWNER_TITLE
  );

  const [vipPasswordInput, setVipPasswordInput] = useState('');
  const [showVipPassword, setShowVipPassword] = useState(false);
  const [isUnlockingVip, setIsUnlockingVip] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshDiagnostics = async () => {
    const diag = await getNotificationDiagnostics();
    setDiagnostics(diag);
    setNotifPermission(diag.permission);
  };

  useEffect(() => {
    void refreshDiagnostics();
    let cancelled = false;
    setIsPasswordStatusLoaded(false);
    void fetchUserHasLoginPassword(profile.userId)
      .then((hasPw) => {
        if (!cancelled) {
          setHasLoginPassword(hasPw);
          setIsPasswordStatusLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setIsPasswordStatusLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [profile.userId]);

  const handleRequestNotifications = async () => {
    if (diagnostics?.isInIframe) {
      setFeedback({
        type: 'err',
        text: 'プレビュー枠（iframe）内ではブラウザ仕様によりPush登録が制限されます。アプリURLをSafariやChromeで直接開いてお試しください。',
      });
      return;
    }
    if (notifPermission === 'unsupported') {
      if (isIOS && !isInstalled) {
        setIsGuideModalOpen(true);
        return;
      }
      setFeedback({
        type: 'err',
        text: 'このブラウザ環境ではOS通知APIが利用できません（iPad/iPhoneではSafariで「ホーム画面に追加」後に有効になります）',
      });
      return;
    }
    setIsRegisteringPush(true);
    try {
      const nextPerm = await requestBrowserNotificationPermission();
      setNotifPermission(nextPerm);
      if (nextPerm === 'granted') {
        onUpdatePreferences({ ...preferences, desktopNotificationsEnabled: true });
        await syncUserProfileToCloud(profile).catch(() => {});
        const pushSub = await subscribeDeviceToWebPush({
          forceRefresh: Boolean(diagnostics?.pushSubscribed && !diagnostics?.vapidKeyMatches),
        });
        if (pushSub) {
          const saveRes = await saveUserPushSubscription(
            profile.userId,
            pushSub,
            isIOS ? (isInstalled ? 'ios_pwa' : 'ios_web') : 'web'
          );
          if (saveRes.ok) {
            setFeedback({
              type: 'ok',
              text: '通知の許可＆バックグラウンドPush通知の登録が完了しました！',
            });
          } else {
            setFeedback({
              type: 'err',
              text: `端末のPush購読には成功しましたがクラウド保存に失敗しました（${saveRes.error || '同期エラー'}）`,
            });
          }
        } else {
          const vapidCheck = await fetchVapidStatus();
          if (vapidCheck.status === 'no_backend') {
            setFeedback({
              type: 'err',
              text: 'OS通知は許可されましたが、現在の公開先（Netlify静的公開等）に /api/push 送信サーバーが無いためアプリを閉じた状態でのWeb Pushは登録できません。Netlify Functions有効化＋環境変数設定後のデプロイが必要です。',
            });
          } else if (vapidCheck.status === 'not_configured') {
            setFeedback({
              type: 'err',
              text: 'OS通知は許可されましたが、Netlifyの環境変数（VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY）が未設定のためPush登録できません。設定後に再デプロイしてください。',
            });
          } else {
            setFeedback({
              type: 'ok',
              text: isIOS && !isInstalled
                ? 'OS通知が許可されました（iPhone/iPadでアプリを閉じた状態でも受け取るには「ホーム画面に追加」から起動して登録してください）'
                : 'OS通知が許可されました（PushManager未対応またはPush鍵取得不可のためアプリ内・待機時通知が動作します）',
            });
          }
        }
      } else if (nextPerm === 'denied') {
        setFeedback({
          type: 'err',
          text: '通知がブロックされています。端末の「設定」→「通知」またはブラウザ設定から許可してください',
        });
      }
    } finally {
      setIsRegisteringPush(false);
      void refreshDiagnostics();
    }
  };

  const handleSendTestNotification = async () => {
    setIsSendingTestNotif(true);
    setFeedback(null);
    try {
      onTriggerTestInAppBanner?.();
      const osRes = await showChatOsNotification({
        title: 'トークルーム（テスト通知）',
        body: '新着メッセージはこのように通知されます',
        tag: 'test-notification',
      });

      const platformLabel = isIOS ? (isInstalled ? 'ios_pwa' : 'ios_web') : 'web';
      await syncUserProfileToCloud(profile).catch(() => {});
      let sub = await subscribeDeviceToWebPush().catch(() => null);
      let pushRes: {
        ok: boolean;
        statusCode?: number;
        keyMismatch?: boolean;
        error?: string;
      } | null = null;

      if (sub) {
        await saveUserPushSubscription(profile.userId, sub, platformLabel);
        pushRes = await sendTestWebPush(sub, Math.max(1, unreadTalkCount));

        // Auto-recover if server VAPID key changed or browser token expired
        if (!pushRes.ok && shouldAutoResubscribePushStatus(pushRes.statusCode, pushRes.keyMismatch)) {
          const refreshed = await subscribeDeviceToWebPush({ forceRefresh: true }).catch(() => null);
          if (refreshed) {
            sub = refreshed;
            await saveUserPushSubscription(profile.userId, refreshed, platformLabel);
            pushRes = await sendTestWebPush(refreshed, Math.max(1, unreadTalkCount));
          }
        }
      }

      if (pushRes?.ok) {
        setFeedback({
          type: 'ok',
          text: 'アプリ内バナー・OS通知・バックグラウンドWeb Pushのすべてを送信しました！',
        });
      } else if (pushRes && !pushRes.ok) {
        setFeedback({
          type: 'err',
          text: `OS通知は実行しましたがWeb Push配信に失敗しました（HTTP ${pushRes.statusCode ?? 'err'}: ${pushRes.error || '再登録をお試しください'}）`,
        });
      } else if (osRes.ok) {
        setFeedback({
          type: 'ok',
          text: 'アプリ内バナーとOSテスト通知を送信しました（バックグラウンドPushを使うには「通知を許可＆Push登録」を行ってください）',
        });
      } else if (diagnostics?.isInIframe) {
        setFeedback({
          type: 'ok',
          text: 'アプリ内通知バナーを表示しました（プレビュー枠内のため、OS通知・Web Pushはブラウザで直接URLを開くと有効になります）',
        });
      } else if (diagnostics?.vapidStatus === 'no_backend') {
        setFeedback({
          type: 'err',
          text: 'アプリ内バナーは動作していますが、現在のホスティング環境（Netlify静的公開等）に /api/push サーバーが無いため閉じたままのWeb Pushを送信できません。',
        });
      } else if (diagnostics?.vapidStatus === 'not_configured') {
        setFeedback({
          type: 'err',
          text: 'Pushサーバーはありますが Netlify 環境変数 VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY が未設定のためWeb Pushを送信できません。',
        });
      } else {
        setFeedback({
          type: 'ok',
          text: 'アプリ内通知バナーを表示しました（閉じたままの通知は「通知を許可＆Push登録」後に有効になります）',
        });
      }
    } finally {
      setIsSendingTestNotif(false);
      void refreshDiagnostics();
    }
  };

  const handleTestBadge = async (count: number) => {
    const res = await updateAppBadge(count);
    if (count > 0) {
      setBadgeTestStatus(
        res.clientUpdated || res.swPosted
          ? `バッジ「${count}」を送信しました（タブタイトルにも (${count}) を反映）`
          : `タブタイトルを (${count}) に更新しました（赤いアイコンバッジはホーム画面追加後のPWAで表示されます）`
      );
    } else {
      setBadgeTestStatus('アイコンバッジと未読カウント表示をクリアしました');
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file);
      setAvatarUrl(compressed);
      await onUpdateProfile({
        ...profile,
        nickname: nickname.trim() || profile.nickname,
        statusMessage: statusMessage.trim(),
        avatarUrl: compressed,
      });
      setRecentAccounts(loadRecentAccounts());
      setFeedback({ type: 'ok', text: 'アイコン画像を更新しました' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '画像の変更に失敗しました',
      });
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = nickname.trim();
    if (!cleanName) {
      setFeedback({ type: 'err', text: '表示名を入力してください' });
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      await onUpdateProfile({
        ...profile,
        nickname: cleanName,
        statusMessage: statusMessage.trim(),
        avatarUrl,
      });
      setRecentAccounts(loadRecentAccounts());
      setFeedback({ type: 'ok', text: 'プロフィールを保存しました' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '保存に失敗しました',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyTransferId = async () => {
    try {
      await navigator.clipboard.writeText(profile.userId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setFeedback({ type: 'err', text: 'コピーに失敗しました' });
    }
  };

  const handleRestoreById = async (targetId: string, passwordOverride?: string) => {
    const clean = targetId.trim();
    if (!clean) {
      const msg = 'アカウントID（u_...）を入力してください';
      setSwitchModalError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }
    const pw = passwordOverride !== undefined ? passwordOverride : transferPassword;
    setIsRestoring(true);
    setFeedback(null);
    setSwitchModalError('');
    try {
      await onRestoreAccount(clean, pw);
      setTransferInput('');
      setTransferPassword('');
      setIsSwitchModalOpen(false);
      setRecentAccounts(loadRecentAccounts());
      setFeedback({ type: 'ok', text: 'アカウントを切り替え・同期しました' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '復元に失敗しました';
      setTransferInput(clean);
      setSwitchModalError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleCreateAnotherAccount = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newAccountName.trim();
    if (!clean) {
      const msg = '新しいアカウントの表示名を入力してください';
      setSwitchModalError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }
    const cleanPw = newAccountPassword.trim();
    if (cleanPw) {
      const pwErr = validateNewLoginPassword(cleanPw);
      if (pwErr) {
        setSwitchModalError(pwErr);
        setFeedback({ type: 'err', text: pwErr });
        return;
      }
    }
    setIsCreatingNew(true);
    setFeedback(null);
    setSwitchModalError('');
    try {
      await onCreateNewAccount(clean, cleanPw || undefined);
      setNewAccountName('');
      setNewAccountPassword('');
      setIsSwitchModalOpen(false);
      setRecentAccounts(loadRecentAccounts());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'アカウント作成に失敗しました';
      setSwitchModalError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setIsCreatingNew(false);
    }
  };

  const handleSaveAccountPassword = async (clearPassword = false) => {
    setPasswordFeedback(null);
    const nextPw = clearPassword ? '' : newPasswordDraft.trim();
    if (!clearPassword && !nextPw) {
      setPasswordFeedback({ type: 'err', text: '新しいパスワード（4文字以上）を入力してください' });
      return;
    }
    if (!clearPassword) {
      const errMsg = validateNewLoginPassword(nextPw);
      if (errMsg) {
        setPasswordFeedback({ type: 'err', text: errMsg });
        return;
      }
    }
    setIsSavingPassword(true);
    try {
      const res = await setUserLoginPassword({
        userId: profile.userId,
        nickname: profile.nickname,
        currentPassword: currentPasswordDraft,
        newPassword: nextPw,
      });
      setHasLoginPassword(res.hasPassword);
      setCurrentPasswordDraft('');
      setNewPasswordDraft('');
      setPasswordFeedback({
        type: 'ok',
        text: res.hasPassword
          ? 'ログインパスワードを設定しました（次回からu_ID＋パスワードでログインします）'
          : 'ログインパスワードを解除しました（u_IDのみでログインできます）',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'パスワードの更新に失敗しました',
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const otherRecentAccounts = recentAccounts.filter((a) => a.userId !== profile.userId);

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      <header className="h-14 shrink-0 px-4 border-b border-slate-100 flex items-center bg-white">
        <h1 className="text-lg font-bold text-slate-900 tracking-tight">設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto chat-scroll p-4 space-y-6">
        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-medium ${
              feedback.type === 'err'
                ? 'bg-red-50 text-red-700'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Profile Editor */}
        <section className="space-y-4">
          <div
            className={`rounded-2xl p-3.5 flex items-center gap-4 transition-all ${
              ownerPrefs.isOwner
                ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950 border border-amber-400/60 shadow-xl text-white'
                : vipPrefs.isVip
                  ? 'bg-gradient-to-br from-sky-900 via-blue-900 to-indigo-950 border border-sky-400/50 shadow-md text-white'
                  : ''
            }`}
          >
            <div className="relative">
              <Avatar
                name={nickname || profile.nickname}
                userId={profile.userId}
                avatarUrl={avatarUrl}
                size="xl"
                isOwner={ownerPrefs.isOwner}
                isVip={vipPrefs.isVip}
                ownerStyle={ownerPrefs.ownerStyle}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="アイコン画像をアップロード"
                className="absolute -bottom-1 -right-1 z-20 w-8 h-8 rounded-full bg-[#06C755] text-white flex items-center justify-center shadow-md border-2 border-white hover:bg-[#05b34c] cursor-pointer"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <OwnerName
                name={nickname || profile.nickname}
                isOwner={ownerPrefs.isOwner}
                isVip={vipPrefs.isVip}
                ownerStyle={ownerPrefs.ownerStyle}
                ownerTitle={ownerPrefs.ownerTitle}
                onDarkBg={ownerPrefs.isOwner || vipPrefs.isVip}
                className="text-base font-bold text-slate-900"
              />
              <p
                className={`text-xs mt-0.5 ${
                  ownerPrefs.isOwner || vipPrefs.isVip ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                アイコンや名前は友達の一覧やトークにも反映されます
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
            <div>
              <label htmlFor="settings-nickname" className="block text-xs font-semibold text-slate-700 mb-1">
                表示名（ニックネーム）
              </label>
              <input
                id="settings-nickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={MAX_NICKNAME_LENGTH}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="settings-status" className="block text-xs font-semibold text-slate-700 mb-1">
                ステータスメッセージ
              </label>
              <input
                id="settings-status"
                type="text"
                value={statusMessage}
                onChange={(e) => setStatusMessage(e.target.value)}
                maxLength={MAX_STATUS_LENGTH}
                placeholder="例: カフェで作業中"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {STATUS_MESSAGE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`status-preset-${preset}`}
                    onClick={async () => {
                      setStatusMessage(preset);
                      try {
                        await onUpdateProfile({
                          ...profile,
                          nickname: nickname.trim() || profile.nickname,
                          statusMessage: preset,
                          avatarUrl,
                        });
                        setFeedback({ type: 'ok', text: `ステータスを「${preset}」に変更しました` });
                      } catch {
                        // Allow manual save fallback
                      }
                    }}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      statusMessage === preset
                        ? 'bg-[#06C755]/15 border-[#06C755] text-[#059642]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[44px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              {isSaving ? '保存中...' : 'プロフィールを保存'}
            </button>
          </form>
        </section>

        {onOpenUtilitySuite && (
          <section className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onOpenUtilitySuite}
              data-testid="settings-open-utility-suite-btn"
              className="w-full rounded-2xl bg-gradient-to-r from-slate-900 to-teal-900 hover:opacity-95 text-white px-4 py-3 flex items-center justify-between gap-3 cursor-pointer shadow-sm"
            >
              <div className="flex items-center gap-3 min-w-0 text-left">
                <div className="w-9 h-9 rounded-xl bg-[#06C755]/25 border border-[#06C755]/40 text-[#8DE055] flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">便利ツールスイートを開く</p>
                  <p className="text-[11px] text-white/75 truncate">
                    割り勘・QRコード生成・チーム分け・予定カウントダウン・文字数
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#8DE055] shrink-0">開く</span>
            </button>
          </section>
        )}

        {/* Stealth Mode Preference */}
        <section className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">ステルス既読モード</p>
                <p className="text-xs text-slate-500">ONの間はトークを読んでも相手に既読がつきません</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={stealthMode}
              aria-label="ステルス既読モードの切り替え"
              onClick={onToggleStealth}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                stealthMode ? 'bg-[#06C755]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  stealthMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* PWA Home Screen & iPad/iPhone OS Notification Settings */}
        <section className="pt-4 border-t border-slate-100 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Smartphone className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">
                ホーム画面・通知設定
              </h2>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                isInstalled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isInstalled ? 'ホーム画面アプリで起動中' : 'ブラウザ表示中'}
            </span>
          </div>

          {diagnostics?.isInIframe && (
            <div
              data-testid="iframe-push-warning"
              className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-1 text-[11px] text-amber-950 leading-relaxed"
            >
              <p className="font-bold">⚠️ プレビュー枠（iframe）内での制限について</p>
              <p>
                現在AI Studio等の埋め込みプレビュー内で開かれているため、OS・ブラウザの仕様により「ホーム画面への追加」「閉じたままのPush通知」「赤いアイコンバッジ」がブロックされます。実機で試す場合は、このアプリのURLをSafariやChromeで直接開いてください。
              </p>
            </div>
          )}

          {!isInstalled && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
              <p className="text-[11px] text-slate-600 leading-relaxed">
                iPadやiPhoneでは、Safariの「共有（□↑）」→「ホーム画面に追加」からアイコンを作成し、ホーム画面から起動するとOS通知の許可ができるようになります。
              </p>
              <PWAInstallButton variant="card" showGuideFallback />
            </div>
          )}

          <div
            data-testid="notification-diagnostics-panel"
            className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3"
          >
            {/* Status Matrix */}
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-1">
                <span className="text-slate-600 font-medium">OS通知許可</span>
                <span
                  className={`font-bold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                    notifPermission === 'granted'
                      ? 'bg-emerald-100 text-emerald-800'
                      : notifPermission === 'denied'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {notifPermission === 'granted'
                    ? '許可'
                    : notifPermission === 'denied'
                      ? '拒否'
                      : notifPermission === 'default'
                        ? '未設定'
                        : '要ホーム画面'}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-1">
                <span className="text-slate-600 font-medium">Push配信</span>
                <span
                  className={`font-bold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                    diagnostics?.pushSubscribed && diagnostics?.vapidKeyMatches
                      ? 'bg-emerald-100 text-emerald-800'
                      : diagnostics?.vapidStatus === 'no_backend' ||
                          diagnostics?.vapidStatus === 'not_configured'
                        ? 'bg-red-100 text-red-700'
                        : diagnostics?.pushSubscribed
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {diagnostics?.vapidStatus === 'no_backend'
                    ? 'サーバー無'
                    : diagnostics?.vapidStatus === 'not_configured'
                      ? '鍵未設定'
                      : diagnostics?.pushSubscribed
                        ? diagnostics?.vapidKeyMatches
                          ? '登録済み'
                          : '要再同期'
                        : '未登録'}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-1">
                <span className="text-slate-600 font-medium">赤バッジAPI</span>
                <span
                  className={`font-bold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                    diagnostics?.badgeApiSupported
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {diagnostics?.badgeApiSupported ? '対応' : 'タイトル反映'}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-1">
                <span className="text-slate-600 font-medium">ServiceWorker</span>
                <span
                  className={`font-bold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                    diagnostics?.serviceWorkerReady
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {diagnostics?.serviceWorkerReady ? '稼働中' : '待機'}
                </span>
              </div>
            </div>

            {diagnostics?.vapidStatus === 'no_backend' && (
              <div
                data-testid="push-no-backend-warning"
                className="rounded-lg bg-red-50 border border-red-200 p-2.5 space-y-1 text-[11px] text-red-900 leading-relaxed"
              >
                <p className="font-bold">⚠️ この公開先にはPush送信サーバー（/api/push）がありません</p>
                <p>
                  Netlifyの静的ファイル公開（distフォルダのドロップ等）のみではバックエンド関数が動かないため、アプリを開いている間の通知しか届きません。閉じたまま通知を届けるには、Netlify Functions対応リポジトリとしてデプロイし、Netlify環境変数にVAPIDキーを設定してください。
                </p>
              </div>
            )}

            {diagnostics?.vapidStatus === 'not_configured' && (
              <div
                data-testid="push-vapid-missing-warning"
                className="rounded-lg bg-amber-50 border border-amber-300 p-2.5 space-y-1 text-[11px] text-amber-950 leading-relaxed"
              >
                <p className="font-bold">⚠️ NetlifyのVAPID環境変数が未設定です</p>
                <p>
                  Push用サーバー関数（Netlify Functions）は起動していますが、Netlify管理画面の Environment variables に <code>VAPID_PUBLIC_KEY</code> と <code>VAPID_PRIVATE_KEY</code> を設定して再デプロイするまでPush登録できません。
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isRegisteringPush}
                onClick={() => void handleRequestNotifications()}
                className="flex-1 min-w-[140px] min-h-[40px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isRegisteringPush
                    ? '登録中...'
                    : notifPermission === 'granted'
                      ? 'Push通知を再同期'
                      : '通知を許可＆Push登録'}
                </span>
              </button>

              <button
                type="button"
                disabled={isSendingTestNotif}
                onClick={() => void handleSendTestNotification()}
                data-testid="send-test-notification-btn"
                className="flex-1 min-w-[140px] min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSendingTestNotif ? '送信中...' : 'テスト通知を送る'}</span>
              </button>
            </div>

            {/* Apple Red Numeric Badge Test Controls */}
            <div className="pt-2 border-t border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-800">
                  アプリアイコン赤バッジ表示テスト
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white tabular-nums">
                  現在: {unreadTalkCount}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="test-badge-3-btn"
                  onClick={() => void handleTestBadge(3)}
                  className="flex-1 min-h-[36px] px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold cursor-pointer transition-colors"
                >
                  赤いバッジ (3) をテスト
                </button>
                <button
                  type="button"
                  data-testid="clear-badge-btn"
                  onClick={() => void handleTestBadge(unreadTalkCount)}
                  className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                >
                  戻す
                </button>
              </div>
              {badgeTestStatus && (
                <p
                  data-testid="badge-test-status"
                  className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5"
                >
                  {badgeTestStatus}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">新着メッセージのバナー＆OS通知</p>
                <p className="text-[11px] text-slate-500">
                  アプリを開いている時の上部通知バナー・OS通知を有効にします
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.desktopNotificationsEnabled}
                aria-label="新着メッセージの通知の切り替え"
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    desktopNotificationsEnabled: !preferences.desktopNotificationsEnabled,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  preferences.desktopNotificationsEnabled ? 'bg-[#06C755]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.desktopNotificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="rounded-lg bg-amber-50/80 border border-amber-200/80 p-2.5 space-y-1 text-[10.5px] text-amber-950 leading-relaxed">
              <p className="font-bold">🍎 iPhone / iPad で閉じたまま通知＆赤バッジを出す仕様と手順</p>
              <p>
                1. Apple（WebKit）の仕様上、Safariの通常タブのままではアプリを閉じるとWeb Pushが一切届きません。必ずURLをSafariで直接開き「共有（□↑）」→「ホーム画面に追加」から起動したアイコン内で上の「通知を許可＆Push登録」をタップしてください。
              </p>
              <p>
                2. iOS「設定」→「通知」→「トークルーム」で「通知を許可」「バッジ」「ロック画面/バナー」をONにしてください（送信側と受信側が同じ公開URL／プレビューURLで登録されている必要もあります）。
              </p>
            </div>
          </div>
        </section>

        {/* LINE-style Talk & Sticker Customization */}
        <section className="pt-4 border-t border-slate-100 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">トーク・操作カスタマイズ</h2>

          {/* Font Size */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Type className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>トーク文字サイズ</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {([
                { id: 'sm', label: '小' },
                { id: 'md', label: '標準' },
                { id: 'lg', label: '大' },
              ] as Array<{ id: ChatFontSize; label: string }>).map((opt) => {
                const active = preferences.fontSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({ ...preferences, fontSize: opt.id })
                    }
                    aria-pressed={active}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bubble Density */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>トーク表示密度</span>
              <span className="text-[11px] font-normal text-slate-500">
                コンパクトで1画面の表示件数を増やします
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {([
                { id: 'standard', label: '標準（ゆったり）' },
                { id: 'compact', label: 'コンパクト' },
              ] as Array<{ id: ChatBubbleDensity; label: string }>).map((opt) => {
                const active = preferences.bubbleDensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`bubble-density-${opt.id}`}
                    onClick={() =>
                      onUpdatePreferences({ ...preferences, bubbleDensity: opt.id })
                    }
                    aria-pressed={active}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle rows */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                  <CornerDownLeft className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">Enterキーで送信</p>
                  <p className="text-[11px] text-slate-500">
                    OFF時はEnterで改行・Ctrl+Enter送信
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.enterToSend}
                aria-label="Enterキーで送信の切り替え"
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    enterToSend: !preferences.enterToSend,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  preferences.enterToSend ? 'bg-[#06C755]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.enterToSend ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                  <Smile className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">スタンプ送信前プレビュー</p>
                  <p className="text-[11px] text-slate-500">
                    スタンプを大きく確認してから送信
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.stickerPreviewMode}
                aria-label="スタンプ送信前プレビューの切り替え"
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    stickerPreviewMode: !preferences.stickerPreviewMode,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  preferences.stickerPreviewMode ? 'bg-[#06C755]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.stickerPreviewMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">スタンプ連打モード</p>
                  <p className="text-[11px] text-slate-500">
                    送信後もスタンプパネルを開いたまま連続送信
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.stickerBurstMode}
                aria-label="スタンプ連打モードの切り替え"
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    stickerBurstMode: !preferences.stickerBurstMode,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  preferences.stickerBurstMode ? 'bg-[#06C755]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.stickerBurstMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">スタンプ入力サジェスト</p>
                  <p className="text-[11px] text-slate-500">
                    入力文字に合わせてスタンプ候補を表示
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.stickerSuggestEnabled}
                aria-label="スタンプ入力サジェストの切り替え"
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    stickerSuggestEnabled: !preferences.stickerSuggestEnabled,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  preferences.stickerSuggestEnabled ? 'bg-[#06C755]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.stickerSuggestEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">送信・受信サウンド</p>
                  <p className="text-[11px] text-slate-500">
                    メッセージ送受信時に効果音を再生
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.soundEffectsEnabled}
                aria-label="送信・受信サウンドの切り替え"
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    soundEffectsEnabled: !preferences.soundEffectsEnabled,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  preferences.soundEffectsEnabled ? 'bg-[#06C755]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.soundEffectsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Account Transfer & Multi-Account Re-login */}
        <section className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#52709E]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">
              アカウント引き継ぎ・マルチアカウント切り替え
            </h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            引き継ぎIDをスマホ・iPad・PCで共有すると同時ログインで同期されます。ログアウトせず複数のアカウントを切り替えることもできます。
          </p>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">現在のアカウントID（引き継ぎコード）</p>
              <code className="text-xs font-mono text-slate-900 break-all">{profile.userId}</code>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyTransferId()}
              className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedId ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                  <span>コピー済</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>コピー</span>
                </>
              )}
            </button>
          </div>

          {/* Login Password Configuration (Optional protection for u_ID) */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 text-[#52709E] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">ログインパスワード</p>
                  <p className="text-[11px] text-slate-500">
                    {!isPasswordStatusLoaded
                      ? '状態を確認中...'
                      : hasLoginPassword
                        ? '設定済み（u_ID＋パスワードでログイン）'
                        : '未設定（u_IDのみでログインできます）'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPasswordPanelOpen((v) => !v);
                  setPasswordFeedback(null);
                }}
                data-testid="toggle-password-settings-btn"
                className="min-h-[34px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer whitespace-nowrap"
              >
                {isPasswordPanelOpen ? '閉じる' : hasLoginPassword ? '変更・解除' : '設定する'}
              </button>
            </div>

            {isPasswordPanelOpen && (
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                {hasLoginPassword && (
                  <div>
                    <label
                      htmlFor="current-login-password-input"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      現在のパスワード
                    </label>
                    <input
                      id="current-login-password-input"
                      data-testid="current-login-password-input"
                      type={showPasswordDraft ? 'text' : 'password'}
                      value={currentPasswordDraft}
                      onChange={(e) => setCurrentPasswordDraft(e.target.value)}
                      maxLength={MAX_USER_PASSWORD_LENGTH}
                      autoComplete="current-password"
                      placeholder="現在のパスワードを入力"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#06C755] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="new-login-password-input"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    新しいパスワード（4文字以上）
                  </label>
                  <div className="relative">
                    <input
                      id="new-login-password-input"
                      data-testid="new-login-password-input"
                      type={showPasswordDraft ? 'text' : 'password'}
                      value={newPasswordDraft}
                      onChange={(e) => setNewPasswordDraft(e.target.value)}
                      maxLength={MAX_USER_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      placeholder="4〜64文字のパスワード"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-white pl-3 pr-10 text-sm text-slate-900 focus:border-[#06C755] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordDraft((v) => !v)}
                      aria-label={showPasswordDraft ? 'パスワードを隠す' : 'パスワードを表示'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPasswordDraft ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {passwordFeedback && (
                  <p
                    role={passwordFeedback.type === 'err' ? 'alert' : 'status'}
                    className={`text-[11px] font-medium px-2.5 py-2 rounded-lg ${
                      passwordFeedback.type === 'err'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {passwordFeedback.text}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSavingPassword}
                    onClick={() => void handleSaveAccountPassword(false)}
                    data-testid="save-login-password-btn"
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {isSavingPassword ? '保存中...' : hasLoginPassword ? 'パスワードを変更' : 'パスワードを設定'}
                  </button>
                  {hasLoginPassword && (
                    <button
                      type="button"
                      disabled={isSavingPassword}
                      onClick={() => void handleSaveAccountPassword(true)}
                      data-testid="clear-login-password-btn"
                      className="min-h-[38px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      解除（IDのみに戻す）
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsSwitchModalOpen((prev) => !prev);
              setSwitchModalError('');
            }}
            aria-expanded={isSwitchModalOpen}
            className="w-full min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>別のアカウントでログイン（u_ID）</span>
          </button>

          {isSwitchModalOpen && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3.5">
              {otherRecentAccounts.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    この端末の履歴からワンタップ切り替え
                  </p>
                  <div className="space-y-1.5">
                    {otherRecentAccounts.map((acc) => (
                      <div
                        key={acc.userId}
                        className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1.5"
                      >
                        <button
                          type="button"
                          disabled={isRestoring}
                          onClick={() => void handleRestoreById(acc.userId)}
                          className="flex-1 min-w-0 px-2 py-1 flex items-center gap-2.5 text-left cursor-pointer hover:bg-slate-50 rounded-lg"
                        >
                          <Avatar
                            name={acc.nickname}
                            userId={acc.userId}
                            avatarUrl={acc.avatarUrl}
                            size="sm"
                            isOwner={acc.isOwner}
                            isVip={acc.isVip}
                            ownerStyle={acc.ownerStyle}
                          />
                          <div className="min-w-0 flex-1">
                            <OwnerName
                              name={acc.nickname}
                              isOwner={acc.isOwner}
                              isVip={acc.isVip}
                              ownerStyle={acc.ownerStyle}
                              ownerTitle={acc.ownerTitle}
                              compactBadge
                              className="text-xs font-bold text-slate-900"
                            />
                            <p className="text-[10px] font-mono text-slate-400 truncate">
                              {acc.userId}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold text-[#06C755] shrink-0">
                            切替
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecentAccounts(removeRecentAccount(acc.userId))}
                          aria-label={`${acc.nickname}を履歴から削除`}
                          className="min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRestoreById(transferInput, transferPassword);
                }}
                className="space-y-2"
              >
                <label htmlFor="settings-transfer-input" className="block text-[11px] font-semibold text-slate-600">
                  u_IDとパスワードを入力してログイン（パスワード未設定は空欄でOK）
                </label>
                <input
                  id="settings-transfer-input"
                  data-testid="settings-transfer-input"
                  type="text"
                  value={transferInput}
                  onChange={(e) => {
                    setTransferInput(e.target.value);
                    if (switchModalError) setSwitchModalError('');
                  }}
                  placeholder="u_..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#06C755] focus:outline-none"
                />
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="settings-transfer-password-input"
                      data-testid="settings-transfer-password-input"
                      type={showTransferPassword ? 'text' : 'password'}
                      value={transferPassword}
                      onChange={(e) => {
                        setTransferPassword(e.target.value);
                        if (switchModalError) setSwitchModalError('');
                      }}
                      maxLength={MAX_USER_PASSWORD_LENGTH}
                      autoComplete="current-password"
                      placeholder="パスワード（未設定なら空欄）"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-3 pr-9 text-sm text-slate-900 focus:border-[#06C755] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTransferPassword((v) => !v)}
                      aria-label={showTransferPassword ? 'パスワードを隠す' : 'パスワードを表示'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showTransferPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={isRestoring}
                    data-testid="settings-transfer-submit-btn"
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{isRestoring ? '切替中' : 'ログイン'}</span>
                  </button>
                </div>
                {switchModalError && (
                  <p role="alert" className="text-[11px] font-medium text-red-600 bg-red-50 px-2.5 py-1.5 rounded-lg">
                    {switchModalError}
                  </p>
                )}
              </form>

              <form
                onSubmit={(e) => void handleCreateAnotherAccount(e)}
                className="pt-2.5 border-t border-slate-200 space-y-2"
              >
                <label htmlFor="settings-new-account" className="block text-[11px] font-semibold text-slate-600">
                  別の新規アカウントを作成（現在のIDは履歴に残ります）
                </label>
                <div className="flex gap-2">
                  <input
                    id="settings-new-account"
                    type="text"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    maxLength={MAX_NICKNAME_LENGTH}
                    placeholder="新しい表示名"
                    className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#06C755] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isCreatingNew}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>作成</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showNewAccountPassword ? 'text' : 'password'}
                    value={newAccountPassword}
                    onChange={(e) => setNewAccountPassword(e.target.value)}
                    maxLength={MAX_USER_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    placeholder="ログインパスワード（任意・4文字以上）"
                    aria-label="新規アカウントのログインパスワード（任意）"
                    className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-white pl-3 pr-9 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewAccountPassword((v) => !v)}
                    aria-label={showNewAccountPassword ? 'パスワードを隠す' : 'パスワードを表示'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewAccountPassword ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>

        {/* VIP Authentication (Code Viewer + Fixed VIP Decoration — strictly separated from Owner) */}
        <section
          data-testid="vip-settings-section"
          className="pt-4 border-t border-slate-100 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">
                VIP認証（コード閲覧・VIP装飾）
              </h2>
            </div>
            {vipPrefs.isVip && <VipBadgeChip />}
          </div>

          {!vipPrefs.isVip ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!vipPasswordInput.trim()) {
                  setFeedback({ type: 'err', text: 'VIPパスワードを入力してください' });
                  return;
                }
                setIsUnlockingVip(true);
                setFeedback(null);
                try {
                  const ok = await onUnlockVip(vipPasswordInput);
                  if (ok) {
                    setVipPasswordInput('');
                    setFeedback({
                      type: 'ok',
                      text: 'VIPモードを有効化しました！💎 VIP装飾と相手の u_... コード閲覧が解放されました',
                    });
                  } else {
                    setFeedback({ type: 'err', text: 'VIPパスワードが正しくありません' });
                  }
                } finally {
                  setIsUnlockingVip(false);
                }
              }}
              className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5"
            >
              <p className="text-xs text-slate-600 leading-relaxed">
                VIPパスワードを入力すると、サファイア色の <code className="font-mono text-sky-700">💎 VIP</code> 装飾と相手の <code className="font-mono text-sky-700">u_...</code> コード閲覧が有効になります。※オーナー管理・BAN機能は付与されず、VIP表記は変更できません。
              </p>
              <label
                htmlFor="vip-password-input"
                className="block text-[11px] font-semibold text-slate-700"
              >
                VIPパスワード
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0 flex items-center">
                  <KeyRound
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="vip-password-input"
                    type={showVipPassword ? 'text' : 'password'}
                    value={vipPasswordInput}
                    onChange={(e) => setVipPasswordInput(e.target.value)}
                    placeholder="VIPパスワードを入力"
                    aria-label="VIPパスワード"
                    autoComplete="off"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-8 pr-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowVipPassword((prev) => !prev)}
                    aria-label={showVipPassword ? 'VIPパスワードを隠す' : 'VIPパスワードを表示'}
                    className="absolute right-2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showVipPassword ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isUnlockingVip}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:opacity-95 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shrink-0 shadow-xs"
                >
                  {isUnlockingVip ? '確認中...' : 'VIP認証'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl bg-gradient-to-br from-sky-900 via-blue-900 to-indigo-950 border border-sky-400/50 p-4 text-white space-y-3 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <VipBadgeChip />
                  <span className="text-xs font-extrabold text-sky-100 truncate">
                    サファイアVIP装飾・コード閲覧有効
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onRevokeVip()}
                  className="min-h-[28px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 border border-sky-200/30 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>解除</span>
                </button>
              </div>

              <p className="text-[11px] text-sky-100/85 bg-white/10 rounded-xl px-3 py-2 leading-relaxed">
                「VIP」バッジ表示はシステム固定のため文言やデザイン変更はできません（オーナー認証中はオーナー装飾が優先表示されます）。
              </p>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-sky-300/25">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">
                    一覧・トーク上に相手の u_... コードを常時表示
                  </p>
                  <p className="text-[11px] text-sky-100/75">
                    OFF時はメッセージやプロフィールをタップした時のみ確認できます
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vipPrefs.showInlineUserIds}
                  aria-label="VIPコード常時表示を切り替え"
                  onClick={() =>
                    onUpdateVipPrefs({
                      ...vipPrefs,
                      showInlineUserIds: !vipPrefs.showInlineUserIds,
                    })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                    vipPrefs.showInlineUserIds ? 'bg-sky-400' : 'bg-white/25'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      vipPrefs.showInlineUserIds ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Owner Authentication & Luxury Privileges */}
        <section
          data-testid="owner-settings-section"
          className="pt-4 border-t border-slate-100 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">
                オーナー認証・管理者機能
              </h2>
            </div>
            {ownerPrefs.isOwner && (
              <OwnerBadgeChip
                ownerStyle={ownerPrefs.ownerStyle}
                ownerTitle={ownerPrefs.ownerTitle}
                compact
              />
            )}
          </div>

          {!ownerPrefs.isOwner ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!ownerPasswordInput.trim()) {
                  setFeedback({ type: 'err', text: 'オーナーパスワードを入力してください' });
                  return;
                }
                setIsUnlockingOwner(true);
                setFeedback(null);
                try {
                  const ok = await onUnlockOwner(ownerPasswordInput);
                  if (ok) {
                    setOwnerPasswordInput('');
                    setFeedback({
                      type: 'ok',
                      text: 'オーナー認証に成功しました！豪華アイコン＆全u_ID閲覧・管理者機能が解放されました',
                    });
                  } else {
                    setFeedback({ type: 'err', text: 'オーナーパスワードが正しくありません' });
                  }
                } finally {
                  setIsUnlockingOwner(false);
                }
              }}
              className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5"
            >
              <p className="text-xs text-slate-600 leading-relaxed">
                オーナーパスワードを入力して認証すると、アイコンの豪華リング＆名前演出、相手の <code className="font-mono text-amber-700">u_...</code> ID閲覧、オーナーコンソールなどの特別機能が有効になります。
              </p>
              <label
                htmlFor="owner-password-input"
                className="block text-[11px] font-semibold text-slate-700"
              >
                オーナーパスワード
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0 flex items-center">
                  <Lock
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="owner-password-input"
                    type={showOwnerPassword ? 'text' : 'password'}
                    value={ownerPasswordInput}
                    onChange={(e) => setOwnerPasswordInput(e.target.value)}
                    placeholder="パスワードを入力"
                    aria-label="オーナーパスワード"
                    autoComplete="off"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-8 pr-9 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnerPassword((prev) => !prev)}
                    aria-label={showOwnerPassword ? 'パスワードを隠す' : 'パスワードを表示'}
                    className="absolute right-2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showOwnerPassword ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isUnlockingOwner}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:opacity-95 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0 shadow-xs"
                >
                  {isUnlockingOwner ? '確認中...' : '認証する'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950 border-2 border-amber-400/70 p-4 text-white space-y-3.5 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-black tracking-wide bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-300 bg-clip-text text-transparent">
                    ROYAL OWNER EDITION（全特権解放中）
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onRevokeOwner()}
                  className="min-h-[28px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white/90 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>解除</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenOwnerConsole}
                data-testid="open-owner-console-btn"
                className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:opacity-95 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Crown className="w-4 h-4" aria-hidden="true" />
                <span>オーナーコンソールを開く（u_ID一覧・アナウンス・管理）</span>
              </button>

              {/* Quick Style Selector */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-amber-100/80">
                  オーナー演出テーマ切り替え
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {OWNER_STYLES.map((style) => {
                    const active = ownerPrefs.ownerStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() =>
                          void onUpdateOwnerPrefs({
                            ...ownerPrefs,
                            ownerStyle: style.id as OwnerStyleId,
                          })
                        }
                        aria-pressed={active}
                        className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'bg-white/10 text-white/85 hover:bg-white/15'
                        }`}
                      >
                        <span aria-hidden="true">{style.badgeIcon}</span>
                        <span className="truncate">{style.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Owner Title Customize */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = sanitizeOwnerTitle(ownerTitleDraft) || DEFAULT_OWNER_TITLE;
                  void onUpdateOwnerPrefs({
                    ...ownerPrefs,
                    ownerTitle: clean,
                  }).then(() => setFeedback({ type: 'ok', text: 'オーナー称号を更新しました' }));
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={ownerTitleDraft}
                  onChange={(e) => setOwnerTitleDraft(e.target.value)}
                  maxLength={24}
                  aria-label="オーナー称号"
                  placeholder="称号 (例: OWNER)"
                  className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white/10 border border-white/20 px-3 text-xs text-white placeholder:text-white/50 focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-3 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-bold text-white cursor-pointer shrink-0"
                >
                  称号保存
                </button>
              </form>
            </div>
          )}
        </section>

        {/* Legacy Firebase -> Supabase Restore */}
        <section className="space-y-2 pb-4">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
            旧Firebaseデータの引き継ぎ
          </h3>
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-2.5">
            <p className="text-xs text-slate-600 leading-relaxed">
              移行前の過去チャット・グループ・友達・登録ユーザーは旧Firebaseサーバーに残っています。下のボタンでSupabaseへコピー復元できます。
            </p>
            <button
              type="button"
              disabled={isMigratingFirebase}
              data-testid="settings-migrate-firebase-btn"
              onClick={async () => {
                setIsMigratingFirebase(true);
                setMigrationStatus('旧Firebaseへ接続中...');
                try {
                  const res = await migrateLegacyFirebaseToSupabase((step) => {
                    setMigrationStatus(step);
                  });
                  setMigrationStatus(res.message);
                } finally {
                  setIsMigratingFirebase(false);
                }
              }}
              className="w-full min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <CloudDownload className="w-4 h-4" aria-hidden="true" />
              <span>
                {isMigratingFirebase
                  ? '復元中...'
                  : '旧Firebaseからチャット・ユーザーを復元'}
              </span>
            </button>
            {migrationStatus && (
              <p className="text-[11px] leading-relaxed font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                {migrationStatus}
              </p>
            )}
          </div>
        </section>
      </div>

      <PWAInstallGuideModal
        isOpen={isGuideModalOpen}
        onClose={() => setIsGuideModalOpen(false)}
      />
    </div>
  );
}
