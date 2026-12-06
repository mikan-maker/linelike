import {
  AI_SYSTEM_PROMPT,
  buildPuterChatMessages,
  buildRewriteDraftPrompt,
  buildRoomSummaryPrompt,
  buildTranslatePrompt,
  extractPuterResponseText,
  parseSmartReplySuggestions,
  type ChatMessage,
  type PuterChatMessage,
  type RewriteToneId,
  type TranslateModeId,
} from '../utils/chatLogic';

interface PuterAiResponse {
  message?: {
    role?: string;
    content?: unknown;
  };
  toString(): string;
}

interface PuterSdk {
  ai?: {
    chat: (
      promptOrMessages: string | PuterChatMessage[],
      options?: { model?: string; stream?: boolean; temperature?: number }
    ) => Promise<PuterAiResponse | string>;
  };
}

declare global {
  interface Window {
    puter?: PuterSdk;
  }
}

async function callPuterChat(messages: PuterChatMessage[]): Promise<string> {
  const puter = typeof window !== 'undefined' ? window.puter : undefined;
  if (!puter?.ai?.chat) {
    throw new Error('Puter.js の読み込みが完了していません。ページを再読み込みしてください。');
  }

  let response: PuterAiResponse | string;
  try {
    response = await puter.ai.chat(messages, { model: 'claude-3-5-sonnet' });
  } catch (primaryErr) {
    console.warn('claude-3-5-sonnet failed, falling back to gpt-4o-mini:', primaryErr);
    response = await puter.ai.chat(messages, { model: 'gpt-4o-mini' });
  }

  const rawContent =
    typeof response === 'object' && response !== null
      ? response.message?.content ?? String(response)
      : String(response);

  const text = extractPuterResponseText(
    typeof response === 'object' && response !== null && response.message?.content !== undefined
      ? response
      : rawContent
  );

  return text || 'ちょっと待ってね、うまく返事が作れなかった！もう一度送ってみて！';
}

export async function generateAiChatResponse(
  prompt: string,
  history: ReadonlyArray<{ role: 'user' | 'assistant' | 'model'; text: string }> = []
): Promise<string> {
  const messages = buildPuterChatMessages(history, prompt, AI_SYSTEM_PROMPT);
  return callPuterChat(messages);
}

export async function generateAiSmartReplies(
  lastMessageText: string,
  recentHistory: ReadonlyArray<{ role: 'user' | 'assistant' | 'model'; text: string }> = []
): Promise<string[]> {
  try {
    const puter = typeof window !== 'undefined' ? window.puter : undefined;
    if (!puter?.ai?.chat) {
      return parseSmartReplySuggestions('');
    }

    const instruction = `直前の相手メッセージ「${lastMessageText}」に対するLINE風の短く自然な日本語の返信候補を3つ考えてください。JSON配列のみ（例: ["了解だよ！", "ありがとう〜！", "そうなんだね！"]）で出力してください。`;
    const messages = buildPuterChatMessages(
      recentHistory.slice(-6),
      instruction,
      AI_SYSTEM_PROMPT
    );

    const raw = await callPuterChat(messages);
    return parseSmartReplySuggestions(raw);
  } catch {
    return parseSmartReplySuggestions('');
  }
}

export async function summarizeRoomMessages(
  roomName: string,
  messagesList: ReadonlyArray<Pick<ChatMessage, 'senderName' | 'type' | 'text'>>
): Promise<string> {
  if (messagesList.length === 0) {
    return 'まだ要約できるメッセージがありません。';
  }
  const prompt = buildRoomSummaryPrompt(roomName, messagesList);
  return callPuterChat([
    {
      role: 'system',
      content: 'あなたは親切で優秀な日本語のアシスタントです。トーク内容を簡潔に要点整理してください。',
    },
    { role: 'user', content: prompt },
  ]);
}

export async function translateOrExplainMessage(
  text: string,
  mode: TranslateModeId
): Promise<string> {
  const prompt = buildTranslatePrompt(text, mode);
  return callPuterChat([
    {
      role: 'system',
      content: 'あなたは正確で自然な日本語・英語の通訳アシスタントです。',
    },
    { role: 'user', content: prompt },
  ]);
}

export async function rewriteDraftMessage(
  draft: string,
  tone: RewriteToneId
): Promise<string> {
  const prompt = buildRewriteDraftPrompt(draft, tone);
  return callPuterChat([
    {
      role: 'system',
      content: 'あなたは日本語メッセージの文章添削アシスタントです。本文のみを返答してください。',
    },
    { role: 'user', content: prompt },
  ]);
}
