import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { ensureFirestoreUserProfile } from './forms';
import { resolveApiUrl } from './http';
import {
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  getWorkspaceUser,
  initWorkspaceAuth,
  SCOPES,
  workspaceGoogleSignIn,
  workspaceLogout,
} from './googleWorkspaceAuth';

export { SCOPES, ensureFirestoreUserProfile };
export const initDocsAuth = initWorkspaceAuth;
export const docsGoogleSignIn = workspaceGoogleSignIn;
export const getDocsAccessToken = getWorkspaceAccessToken;
export const getDocsUser = getWorkspaceUser;
export const clearDocsAccessToken = clearWorkspaceAccessToken;
export const docsLogout = workspaceLogout;

const DOCS_API_BASE = 'https://docs.googleapis.com/v1/documents';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';

export const DOC_CATEGORIES = [
  'Operations SOP',
  'Rate Card & Quote',
  'Customs & Waybill',
  'Driver Dispatch Brief',
] as const;

export type DocCategory = (typeof DOC_CATEGORIES)[number];

export const DOC_ID_REGEX = /^[a-zA-Z0-9_-]{5,128}$/;
export const DOC_URL_REGEX = /^https:\/\/docs\.google\.com\/document\/.*$/;

export interface DriveDocSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface DocBlock {
  kind: 'heading' | 'paragraph' | 'table';
  level?: number;
  text?: string;
  rows?: string[][];
}

export interface GoogleDocDocument {
  documentId: string;
  title: string;
  revisionId?: string;
  blocks: DocBlock[];
  plainText: string;
  endIndex: number;
}

export interface PinnedDocWorkspace {
  id: string;
  ownerId: string;
  documentId: string;
  title: string;
  category: DocCategory;
  documentUrl: string;
  status: 'active' | 'archived';
}

export class DocsAuthExpiredError extends Error {
  constructor(message = 'Your Google Workspace session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'DocsAuthExpiredError';
  }
}

export function sanitizeAndEncodeDocId(rawDocId: string): string {
  const trimmed = rawDocId.trim();
  if (!DOC_ID_REGEX.test(trimmed)) {
    throw new Error('Invalid Google Doc ID format. Only letters, numbers, hyphens, and underscores are allowed.');
  }
  return encodeURIComponent(trimmed);
}

export function isValidGoogleDocUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  return trimmed.length >= 12 && trimmed.length <= 500 && DOC_URL_REGEX.test(trimmed);
}

async function googleApiFetch<T>(
  accessToken: string,
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new DocsAuthExpiredError();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      (data as any)?.error?.message || `Google Docs request failed with status ${res.status}.`;
    throw new Error(apiMessage);
  }
  return data as T;
}

function readParagraphText(paragraph: any): string {
  if (!Array.isArray(paragraph?.elements)) return '';
  return paragraph.elements
    .map((el: any) => el?.textRun?.content || '')
    .join('')
    .replace(/\u000b/g, '\n');
}

function parseGoogleDoc(raw: any): GoogleDocDocument {
  const content: any[] = Array.isArray(raw?.body?.content) ? raw.body.content : [];
  const blocks: DocBlock[] = [];
  const plainLines: string[] = [];
  let maxEndIndex = 1;

  for (const element of content) {
    if (typeof element?.endIndex === 'number' && element.endIndex > maxEndIndex) {
      maxEndIndex = element.endIndex;
    }

    if (element?.paragraph) {
      const text = readParagraphText(element.paragraph).replace(/\n+$/, '');
      const styleType: string = element.paragraph.paragraphStyle?.namedStyleType || '';
      if (text.trim().length > 0) {
        if (styleType.startsWith('HEADING_') || styleType === 'TITLE' || styleType === 'SUBTITLE') {
          const levelNum = Number(styleType.replace('HEADING_', '')) || 1;
          blocks.push({ kind: 'heading', level: levelNum, text });
        } else {
          blocks.push({ kind: 'paragraph', text });
        }
        plainLines.push(text);
      }
    } else if (element?.table && Array.isArray(element.table.tableRows)) {
      const rows: string[][] = element.table.tableRows.map((row: any) =>
        (row.tableCells || []).map((cell: any) =>
          (cell.content || [])
            .map((cellEl: any) => (cellEl.paragraph ? readParagraphText(cellEl.paragraph).trim() : ''))
            .filter(Boolean)
            .join(' ')
        )
      );
      if (rows.length > 0) {
        blocks.push({ kind: 'table', rows });
        for (const r of rows) {
          plainLines.push(r.join(' | '));
        }
      }
    }
  }

  return {
    documentId: String(raw?.documentId || ''),
    title: String(raw?.title || 'Untitled Document'),
    revisionId: raw?.revisionId ? String(raw.revisionId) : undefined,
    blocks,
    plainText: plainLines.join('\n\n'),
    endIndex: maxEndIndex,
  };
}

export async function listDriveDocs(
  accessToken: string,
  searchTerm = ''
): Promise<DriveDocSummary[]> {
  const cleanSearch = searchTerm.replace(/['\\]/g, '').trim();
  const qParts = ["mimeType='application/vnd.google-apps.document'", 'trashed=false'];
  if (cleanSearch) {
    qParts.push(`name contains '${cleanSearch}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
  });
  const data = await googleApiFetch<{ files?: DriveDocSummary[] }>(
    accessToken,
    `${DRIVE_FILES_API}?${params.toString()}`
  );
  return data.files || [];
}

export async function getGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<GoogleDocDocument> {
  const safeDocId = sanitizeAndEncodeDocId(documentId);
  const raw = await googleApiFetch<any>(accessToken, `${DOCS_API_BASE}/${safeDocId}`);
  return parseGoogleDoc(raw);
}

export async function createGoogleDoc(
  accessToken: string,
  params: { title: string; initialContent?: string }
): Promise<GoogleDocDocument> {
  const cleanTitle = params.title.trim().slice(0, 200);
  if (!cleanTitle) {
    throw new Error('Document title is required.');
  }

  const created = await googleApiFetch<any>(accessToken, DOCS_API_BASE, {
    method: 'POST',
    body: JSON.stringify({ title: cleanTitle }),
  });

  const docId = String(created.documentId || '');
  if (docId && params.initialContent?.trim()) {
    const safeId = sanitizeAndEncodeDocId(docId);
    await googleApiFetch(accessToken, `${DOCS_API_BASE}/${safeId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: params.initialContent.trim() + '\n',
            },
          },
        ],
      }),
    });
    return getGoogleDoc(accessToken, docId);
  }
  return parseGoogleDoc(created);
}

export async function appendGoogleDocText(
  accessToken: string,
  documentId: string,
  textToAppend: string
): Promise<GoogleDocDocument> {
  const safeDocId = sanitizeAndEncodeDocId(documentId);
  const cleanText = textToAppend.trim();
  if (!cleanText) {
    throw new Error('Please enter text to append.');
  }

  const latest = await getGoogleDoc(accessToken, documentId);
  const insertIndex = Math.max(1, latest.endIndex - 1);
  const formatted = (latest.plainText.length > 0 ? '\n\n' : '') + cleanText + '\n';

  await googleApiFetch(accessToken, `${DOCS_API_BASE}/${safeDocId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            location: { index: insertIndex },
            text: formatted,
          },
        },
      ],
    }),
  });
  return getGoogleDoc(accessToken, documentId);
}

export async function replaceTextInGoogleDoc(
  accessToken: string,
  documentId: string,
  params: { findText: string; replaceText: string; matchCase?: boolean }
): Promise<{ occurrencesChanged: number; document: GoogleDocDocument }> {
  const safeDocId = sanitizeAndEncodeDocId(documentId);
  if (!params.findText) {
    throw new Error('Search text cannot be empty.');
  }

  const res = await googleApiFetch<{
    replies?: Array<{ replaceAllText?: { occurrencesChanged?: number } }>;
  }>(accessToken, `${DOCS_API_BASE}/${safeDocId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          replaceAllText: {
            containsText: {
              text: params.findText,
              matchCase: Boolean(params.matchCase),
            },
            replaceText: params.replaceText,
          },
        },
      ],
    }),
  });

  const occurrencesChanged = Number(res.replies?.[0]?.replaceAllText?.occurrencesChanged || 0);
  const document = await getGoogleDoc(accessToken, documentId);
  return { occurrencesChanged, document };
}

export async function renameGoogleDoc(
  accessToken: string,
  documentId: string,
  newTitle: string
): Promise<GoogleDocDocument> {
  const safeDocId = sanitizeAndEncodeDocId(documentId);
  const cleanTitle = newTitle.trim().slice(0, 200);
  if (!cleanTitle) {
    throw new Error('New document title is required.');
  }
  await googleApiFetch(accessToken, `${DRIVE_FILES_API}/${safeDocId}`, {
    method: 'PATCH',
    body: JSON.stringify({ name: cleanTitle }),
  });
  return getGoogleDoc(accessToken, documentId);
}

/* ---------------- Cloud Firestore Persistence (Owner-Scoped) ---------------- */

export function subscribePinnedDocs(
  onData: (records: PinnedDocWorkspace[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    onData([]);
    return () => {};
  }

  const colRef = collection(db, 'docsWorkspaces');
  const q = query(colRef, where('ownerId', '==', currentUser.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PinnedDocWorkspace[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          ownerId: String(raw.ownerId || ''),
          documentId: String(raw.documentId || ''),
          title: String(raw.title || 'Untitled Doc'),
          category: (DOC_CATEGORIES.includes(raw.category)
            ? raw.category
            : 'Operations SOP') as DocCategory,
          documentUrl: String(raw.documentUrl || ''),
          status: raw.status === 'archived' ? 'archived' : 'active',
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'docsWorkspaces');
      } catch (wrappedErr: any) {
        onError?.(wrappedErr);
      }
    }
  );
}

export async function loadPinnedDocsFromServer(
  authHeaders?: Record<string, string>
): Promise<PinnedDocWorkspace[]> {
  try {
    const res = await fetch(resolveApiUrl('/api/admin/workspace/pins'), {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(authHeaders || {}),
      },
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => ({}))) as { docs?: any[] };
    return Array.isArray(data.docs)
      ? data.docs.map((raw) => ({
          id: String(raw.id || `db_${raw.documentId}`),
          ownerId: String(raw.ownerId || ''),
          documentId: String(raw.documentId || ''),
          title: String(raw.title || 'Untitled Doc'),
          category: (DOC_CATEGORIES.includes(raw.category)
            ? raw.category
            : 'Operations SOP') as DocCategory,
          documentUrl: String(raw.documentUrl || ''),
          status: raw.status === 'archived' ? 'archived' : 'active',
        }))
      : [];
  } catch {
    return [];
  }
}

export async function pinDocToFirestore(params: {
  documentId: string;
  title: string;
  category: DocCategory;
  documentUrl?: string;
  authHeaders?: Record<string, string>;
}): Promise<string> {
  const cleanDocId = params.documentId.trim();
  if (!DOC_ID_REGEX.test(cleanDocId)) {
    throw new Error('Invalid Google Doc ID format.');
  }

  const cleanTitle = params.title.trim().slice(0, 200) || 'Untitled Logistics Doc';
  const fallbackUrl = `https://docs.google.com/document/d/${encodeURIComponent(cleanDocId)}/edit`;
  const candidateUrl = (params.documentUrl || '').trim();
  const safeDocUrl = isValidGoogleDocUrl(candidateUrl)
    ? candidateUrl.slice(0, 500)
    : fallbackUrl.slice(0, 500);

  let dbPinId = `db_${cleanDocId}`;
  try {
    const res = await fetch(resolveApiUrl('/api/admin/workspace/pins'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(params.authHeaders || {}),
      },
      body: JSON.stringify({
        kind: 'doc',
        documentId: cleanDocId,
        title: cleanTitle,
        category: params.category,
        documentUrl: safeDocUrl,
      }),
    });
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as { pin?: { id?: string } };
      if (json.pin?.id) dbPinId = json.pin.id;
    }
  } catch {
    // Non-blocking DB fallback sync
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    return dbPinId;
  }

  const docKey = `${currentUser.uid.slice(0, 24)}_${cleanDocId.slice(0, 96)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const path = `docsWorkspaces/${docKey}`;

  try {
    const ref = doc(db, 'docsWorkspaces', docKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        title: cleanTitle,
        category: params.category,
        documentUrl: safeDocUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: currentUser.uid,
        documentId: cleanDocId,
        title: cleanTitle,
        category: params.category,
        documentUrl: safeDocUrl,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docKey;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function archivePinnedDocInFirestore(
  workspaceDocId: string,
  authHeaders?: Record<string, string>
): Promise<void> {
  if (workspaceDocId.startsWith('db_') || !auth.currentUser) {
    const res = await fetch(
      resolveApiUrl(`/api/admin/workspace/pins/doc/${encodeURIComponent(workspaceDocId)}`),
      {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(authHeaders || {}),
        },
        body: JSON.stringify({ status: 'archived' }),
      }
    );
    if (!res.ok) {
      throw new Error('Unable to archive saved document.');
    }
    return;
  }
  const path = `docsWorkspaces/${workspaceDocId}`;
  try {
    await updateDoc(doc(db, 'docsWorkspaces', workspaceDocId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePinnedDocFromFirestore(
  workspaceDocId: string,
  authHeaders?: Record<string, string>
): Promise<void> {
  if (workspaceDocId.startsWith('db_') || !auth.currentUser) {
    const res = await fetch(
      resolveApiUrl(`/api/admin/workspace/pins/doc/${encodeURIComponent(workspaceDocId)}`),
      {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(authHeaders || {}),
        },
      }
    );
    if (!res.ok) {
      throw new Error('Unable to remove saved document.');
    }
    return;
  }
  const path = `docsWorkspaces/${workspaceDocId}`;
  try {
    await deleteDoc(doc(db, 'docsWorkspaces', workspaceDocId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
