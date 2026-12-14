import { formatSupabaseError, supabase } from '../supabase';

let channelSequence = 0;

export function subscribeSupabaseQuery<T>(params: {
  channelName: string;
  table: string;
  filter?: string;
  fetcher: () => Promise<T>;
  onData: (data: T) => void;
  onError?: (err: Error) => void;
  fallbackPollMs?: number;
  safetySyncMs?: number;
}): () => void {
  const {
    channelName,
    table,
    filter,
    fetcher,
    onData,
    onError,
    fallbackPollMs = 4000,
    safetySyncMs = 15000,
  } = params;

  const client = supabase;
  if (!client) {
    onError?.(
      new Error('Supabase設定が未構成です。VITE_SUPABASE_URL と VITE_SUPABASE_PUBLISHABLE_KEY を設定してください。')
    );
    return () => {};
  }

  let disposed = false;
  let inFlight = false;
  let queued = false;
  let debounceTimer: number | null = null;
  let channelStatus = 'INIT';
  let lastSuccessMs = 0;

  const runFetch = async () => {
    if (disposed) return;
    if (inFlight) {
      queued = true;
      return;
    }
    inFlight = true;
    try {
      const data = await fetcher();
      if (!disposed) {
        lastSuccessMs = Date.now();
        onData(data);
      }
    } catch (err) {
      if (!disposed) {
        onError?.(formatSupabaseError(err));
      }
    } finally {
      inFlight = false;
      if (queued && !disposed) {
        queued = false;
        void runFetch();
      }
    }
  };

  const scheduleFetch = (delayMs = 25) => {
    if (disposed) return;
    if (delayMs <= 0) {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      void runFetch();
      return;
    }
    if (debounceTimer !== null) return;
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      void runFetch();
    }, delayMs);
  };

  // 1. Fetch immediately on mount so latest rows render right away
  void runFetch();

  // 2. Subscribe to Supabase Realtime postgres_changes
  const uniqueName = `${channelName}_${++channelSequence}`;
  const changeConfig: {
    event: '*';
    schema: 'public';
    table: string;
    filter?: string;
  } = {
    event: '*',
    schema: 'public',
    table,
  };
  if (filter) {
    changeConfig.filter = filter;
  }

  const channel = client
    .channel(uniqueName)
    .on('postgres_changes', changeConfig, () => {
      scheduleFetch(20);
    })
    .subscribe((status) => {
      channelStatus = status;
      if (status === 'SUBSCRIBED') {
        scheduleFetch(0);
      }
    });

  // 3. Reconcile immediately when returning to the app from a Push notification / background
  const handleWakeUp = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    scheduleFetch(0);
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleWakeUp);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handleWakeUp);
    window.addEventListener('online', handleWakeUp);
  }

  // 4. Fallback poll if Realtime is not SUBSCRIBED + gentle safety reconcile
  const pollTimer = window.setInterval(() => {
    if (disposed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    const isSubscribed = channelStatus === 'SUBSCRIBED';
    if (!isSubscribed || now - lastSuccessMs >= safetySyncMs) {
      void runFetch();
    }
  }, fallbackPollMs);

  return () => {
    disposed = true;
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    window.clearInterval(pollTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleWakeUp);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleWakeUp);
      window.removeEventListener('online', handleWakeUp);
    }
    void client.removeChannel(channel);
  };
}
