import {
  SCOPES,
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  getWorkspaceUser,
  initWorkspaceAuth,
  workspaceGoogleSignIn,
  workspaceLogout,
} from './googleWorkspaceAuth';

export { SCOPES };

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export const initGmailAuth = initWorkspaceAuth;
export const gmailGoogleSignIn = workspaceGoogleSignIn;
export const getGmailAccessToken = getWorkspaceAccessToken;
export const getGmailUser = getWorkspaceUser;
export const clearGmailAccessToken = clearWorkspaceAccessToken;
export const gmailLogout = workspaceLogout;

export interface GmailProfile {
  emailAddress: string;
  messagesTotal?: number;
  threadsTotal?: number;
}

export interface GmailLabel {
  id: string;
  name: string;
  type?: 'system' | 'user';
  messagesTotal?: number;
  messagesUnread?: number;
}

export interface GmailAttachmentMeta {
  filename: string;
  mimeType: string;
  size: number;
}

export interface GmailMessageItem {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  internalDate?: string;
  from: string;
  replyTo?: string;
  to: string;
  subject: string;
  date: string;
  messageIdHeader?: string;
  autoSubmitted?: string;
  precedence?: string;
  xAutoreply?: string;
  xAutorespond?: string;
  xAutoResponseSuppress?: string;
  listId?: string;
  listUnsubscribe?: string;
  returnPath?: string;
  bodyText: string;
  attachments: GmailAttachmentMeta[];
  isUnread: boolean;
  isStarred: boolean;
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Your Gmail session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new GmailAuthExpiredError();
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      (data as any)?.error?.message || `Gmail request failed with status ${res.status}.`;
    throw new Error(apiMessage);
  }
  return data as T;
}

function decodeBase64Url(input?: string): string {
  if (!input) return '';
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function stripHeaderCrLf(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim();
}

function htmlToSafePlainText(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const removeTags = doc.querySelectorAll('script, style, noscript, iframe, object, embed');
    removeTags.forEach((node) => node.remove());
    return (doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

interface MimePart {
  mimeType?: string;
  filename?: string;
  body?: {
    data?: string;
    size?: number;
  };
  parts?: MimePart[];
}

function extractBodyAndAttachments(payload?: MimePart): {
  bodyText: string;
  attachments: GmailAttachmentMeta[];
} {
  let plainCandidate = '';
  let htmlCandidate = '';
  const attachments: GmailAttachmentMeta[] = [];

  const walk = (part?: MimePart) => {
    if (!part) return;
    if (part.filename && part.filename.trim().length > 0) {
      attachments.push({
        filename: part.filename,
        mimeType: part.mimeType || 'application/octet-stream',
        size: Number(part.body?.size || 0),
      });
    }
    if (part.mimeType === 'text/plain' && part.body?.data && !plainCandidate) {
      plainCandidate = decodeBase64Url(part.body.data);
    } else if (part.mimeType === 'text/html' && part.body?.data && !htmlCandidate) {
      htmlCandidate = decodeBase64Url(part.body.data);
    } else if (!part.parts && part.body?.data && !plainCandidate && !htmlCandidate) {
      plainCandidate = decodeBase64Url(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);
  const bodyText = (plainCandidate || (htmlCandidate ? htmlToSafePlainText(htmlCandidate) : '')).trim();
  return { bodyText, attachments };
}

function mapRawMessage(raw: any): GmailMessageItem {
  const headersList: Array<{ name?: string; value?: string }> = raw?.payload?.headers || [];
  const getHeader = (name: string) =>
    headersList.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

  const labelIds: string[] = Array.isArray(raw?.labelIds) ? raw.labelIds : [];
  const { bodyText, attachments } = extractBodyAndAttachments(raw?.payload);

  return {
    id: String(raw.id || ''),
    threadId: String(raw.threadId || ''),
    labelIds,
    snippet: String(raw.snippet || ''),
    internalDate: raw.internalDate,
    from: getHeader('From') || 'Unknown sender',
    replyTo: getHeader('Reply-To') || undefined,
    to: getHeader('To') || '',
    subject: getHeader('Subject') || '(No Subject)',
    date: getHeader('Date') || '',
    messageIdHeader: getHeader('Message-ID') || undefined,
    autoSubmitted: getHeader('Auto-Submitted') || undefined,
    precedence: getHeader('Precedence') || undefined,
    xAutoreply: getHeader('X-Autoreply') || undefined,
    xAutorespond: getHeader('X-Autorespond') || undefined,
    xAutoResponseSuppress: getHeader('X-Auto-Response-Suppress') || undefined,
    listId: getHeader('List-Id') || undefined,
    listUnsubscribe: getHeader('List-Unsubscribe') || undefined,
    returnPath: getHeader('Return-Path') || undefined,
    bodyText: bodyText || String(raw.snippet || ''),
    attachments,
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
  };
}

export async function getGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accessToken, '/profile');
}

export async function listGmailLabels(accessToken: string): Promise<GmailLabel[]> {
  const res = await gmailFetch<{ labels?: GmailLabel[] }>(accessToken, '/labels');
  return res.labels || [];
}

export async function listGmailMessages(
  accessToken: string,
  options: { q?: string; labelId?: string; maxResults?: number } = {}
): Promise<GmailMessageItem[]> {
  const params = new URLSearchParams();
  params.set('maxResults', String(options.maxResults ?? 20));
  if (options.q?.trim()) {
    params.set('q', options.q.trim());
  }
  if (options.labelId && options.labelId !== 'ALL') {
    params.append('labelIds', options.labelId);
  }

  const listData = await gmailFetch<{ messages?: Array<{ id: string }> }>(
    accessToken,
    `/messages?${params.toString()}`
  );
  const refs = listData.messages || [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.map((m) =>
      gmailFetch<any>(accessToken, `/messages/${encodeURIComponent(m.id)}?format=full`)
    )
  );
  return details.map(mapRawMessage);
}

export interface GmailThreadMessageMeta {
  id: string;
  labelIds: string[];
  from: string;
  subject: string;
  autoSubmitted: string;
}

export async function getGmailThreadMessageHeaders(
  accessToken: string,
  threadId: string
): Promise<GmailThreadMessageMeta[]> {
  const res = await gmailFetch<{ messages?: any[] }>(
    accessToken,
    `/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Auto-Submitted`
  );
  return (res.messages || []).map((m) => {
    const hdrs: Array<{ name?: string; value?: string }> = m?.payload?.headers || [];
    const getH = (name: string) =>
      hdrs.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';
    return {
      id: String(m.id || ''),
      labelIds: Array.isArray(m.labelIds) ? m.labelIds : [],
      from: getH('From'),
      subject: getH('Subject'),
      autoSubmitted: getH('Auto-Submitted'),
    };
  });
}

function buildMimeRaw(params: {
  to: string;
  subject: string;
  body: string;
  html?: string;
  inReplyTo?: string;
  autoReplyHeaders?: boolean;
}): string {
  const safeTo = stripHeaderCrLf(params.to);
  const safeSubject = stripHeaderCrLf(params.subject);
  const encodedSubject = `=?UTF-8?B?${btoa(
    String.fromCharCode(...new TextEncoder().encode(safeSubject))
  )}?=`;

  const lines = [
    `To: ${safeTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
  ];

  if (params.autoReplyHeaders) {
    lines.push('Auto-Submitted: auto-replied');
    lines.push('X-Auto-Response-Suppress: All');
    lines.push('Precedence: auto_reply');
  }

  if (params.inReplyTo) {
    const safeReply = stripHeaderCrLf(params.inReplyTo);
    lines.push(`In-Reply-To: ${safeReply}`);
    lines.push(`References: ${safeReply}`);
  }

  if (params.html) {
    const boundary = `gmg_alt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    lines.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    lines.push('');
    lines.push(`--${boundary}`);
    lines.push('Content-Type: text/plain; charset="UTF-8"');
    lines.push('Content-Transfer-Encoding: 8bit');
    lines.push('');
    lines.push(params.body);
    lines.push('');
    lines.push(`--${boundary}`);
    lines.push('Content-Type: text/html; charset="UTF-8"');
    lines.push('Content-Transfer-Encoding: 8bit');
    lines.push('');
    lines.push(params.html);
    lines.push('');
    lines.push(`--${boundary}--`);
  } else {
    lines.push('Content-Type: text/plain; charset="UTF-8"');
    lines.push('Content-Transfer-Encoding: 8bit');
    lines.push('');
    lines.push(params.body);
  }

  return encodeBase64UrlUtf8(lines.join('\r\n'));
}

export async function sendGmailMessage(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    body: string;
    html?: string;
    threadId?: string;
    inReplyTo?: string;
    autoReplyHeaders?: boolean;
  }
): Promise<{ id: string; threadId: string }> {
  const raw = buildMimeRaw(params);
  const payload: Record<string, string> = { raw };
  if (params.threadId) {
    payload.threadId = params.threadId;
  }
  return gmailFetch<{ id: string; threadId: string }>(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createGmailDraft(
  accessToken: string,
  params: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const raw = buildMimeRaw(params);
  return gmailFetch<{ id: string }>(accessToken, '/drafts', {
    method: 'POST',
    body: JSON.stringify({
      message: { raw },
    }),
  });
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  addLabelIds: string[],
  removeLabelIds: string[]
): Promise<GmailMessageItem> {
  const updated = await gmailFetch<any>(
    accessToken,
    `/messages/${encodeURIComponent(messageId)}/modify`,
    {
      method: 'POST',
      body: JSON.stringify({ addLabelIds, removeLabelIds }),
    }
  );
  return mapRawMessage(updated);
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function deleteGmailMessagePermanently(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}
