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

export { SCOPES };
export const initFormsAuth = initWorkspaceAuth;
export const formsGoogleSignIn = workspaceGoogleSignIn;
export const getFormsAccessToken = getWorkspaceAccessToken;
export const getFormsUser = getWorkspaceUser;
export const clearFormsAccessToken = clearWorkspaceAccessToken;
export const formsLogout = workspaceLogout;

const FORMS_API_BASE = 'https://forms.googleapis.com/v1/forms';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';

export const FORM_CATEGORIES = [
  'Container Quote Intake',
  'Driver Inspection',
  'Customer Feedback',
  'Customs Clearance',
] as const;

export type FormCategory = (typeof FORM_CATEGORIES)[number];

export const FORM_ID_REGEX = /^[a-zA-Z0-9_-]{5,128}$/;
export const RESPONDER_URI_REGEX = /^https:\/\/docs\.google\.com\/forms\/.*$/;

export interface DriveFormSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleFormQuestionOption {
  value: string;
}

export interface GoogleFormItem {
  itemId?: string;
  title?: string;
  description?: string;
  questionItem?: {
    question?: {
      questionId?: string;
      required?: boolean;
      textQuestion?: { paragraph?: boolean };
      choiceQuestion?: {
        type?: 'RADIO' | 'CHECKBOX' | 'DROP_DOWN';
        options?: GoogleFormQuestionOption[];
      };
    };
  };
}

export interface GoogleFormDocument {
  formId: string;
  info?: {
    title?: string;
    documentTitle?: string;
    description?: string;
  };
  responderUri?: string;
  linkedSheetId?: string;
  items?: GoogleFormItem[];
}

export interface GoogleFormResponseRecord {
  responseId: string;
  createTime?: string;
  lastSubmittedTime?: string;
  respondentEmail?: string;
  answers?: Record<
    string,
    {
      questionId?: string;
      textAnswers?: {
        answers?: Array<{ value?: string }>;
      };
    }
  >;
}

export interface PinnedFormWorkspace {
  id: string;
  ownerId: string;
  formId: string;
  title: string;
  category: FormCategory;
  responderUri: string;
  status: 'active' | 'archived';
}

export class FormsAuthExpiredError extends Error {
  constructor(message = 'Your Google Workspace session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'FormsAuthExpiredError';
  }
}

export function sanitizeAndEncodeFormId(rawFormId: string): string {
  const trimmed = rawFormId.trim();
  if (!FORM_ID_REGEX.test(trimmed)) {
    throw new Error('Invalid Google Form ID format. Only letters, numbers, hyphens, and underscores are allowed.');
  }
  return encodeURIComponent(trimmed);
}

export function isValidGoogleFormResponderUri(uri: string): boolean {
  const trimmed = (uri || '').trim();
  return trimmed.length >= 12 && trimmed.length <= 500 && RESPONDER_URI_REGEX.test(trimmed);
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
    throw new FormsAuthExpiredError();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      (data as any)?.error?.message || `Google API request failed with status ${res.status}.`;
    throw new Error(apiMessage);
  }
  return data as T;
}

export async function listDriveForms(
  accessToken: string,
  searchTerm = ''
): Promise<DriveFormSummary[]> {
  const cleanSearch = searchTerm.replace(/['\\]/g, '').trim();
  const qParts = ["mimeType='application/vnd.google-apps.form'", 'trashed=false'];
  if (cleanSearch) {
    qParts.push(`name contains '${cleanSearch}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
  });
  const data = await googleApiFetch<{ files?: DriveFormSummary[] }>(
    accessToken,
    `${DRIVE_FILES_API}?${params.toString()}`
  );
  return data.files || [];
}

export async function getGoogleForm(
  accessToken: string,
  formId: string
): Promise<GoogleFormDocument> {
  const safeFormId = sanitizeAndEncodeFormId(formId);
  return googleApiFetch<GoogleFormDocument>(accessToken, `${FORMS_API_BASE}/${safeFormId}`);
}

export async function listGoogleFormResponses(
  accessToken: string,
  formId: string
): Promise<GoogleFormResponseRecord[]> {
  const safeFormId = sanitizeAndEncodeFormId(formId);
  const data = await googleApiFetch<{ responses?: GoogleFormResponseRecord[] }>(
    accessToken,
    `${FORMS_API_BASE}/${safeFormId}/responses`
  );
  return data.responses || [];
}

export interface PresetFormQuestion {
  title: string;
  required?: boolean;
  kind: 'short_text' | 'paragraph' | 'radio' | 'dropdown';
  options?: string[];
}

export async function createGoogleForm(
  accessToken: string,
  params: {
    title: string;
    description?: string;
    presetQuestions?: PresetFormQuestion[];
  }
): Promise<GoogleFormDocument> {
  const cleanTitle = params.title.trim().slice(0, 200);
  if (!cleanTitle) {
    throw new Error('Form title is required.');
  }

  const created = await googleApiFetch<GoogleFormDocument>(accessToken, FORMS_API_BASE, {
    method: 'POST',
    body: JSON.stringify({
      info: {
        title: cleanTitle,
        documentTitle: cleanTitle,
      },
    }),
  });

  const requests: any[] = [];
  if (params.description?.trim()) {
    requests.push({
      updateFormInfo: {
        info: {
          description: params.description.trim().slice(0, 1000),
        },
        updateMask: 'description',
      },
    });
  }

  if (Array.isArray(params.presetQuestions)) {
    params.presetQuestions.forEach((q, idx) => {
      const questionPayload: any = {
        required: Boolean(q.required),
      };
      if (q.kind === 'radio' || q.kind === 'dropdown') {
        questionPayload.choiceQuestion = {
          type: q.kind === 'radio' ? 'RADIO' : 'DROP_DOWN',
          options: (q.options || ['20ft Container', '40ft Container']).map((opt) => ({
            value: opt.trim().slice(0, 100),
          })),
        };
      } else {
        questionPayload.textQuestion = {
          paragraph: q.kind === 'paragraph',
        };
      }

      requests.push({
        createItem: {
          item: {
            title: q.title.trim().slice(0, 200),
            questionItem: { question: questionPayload },
          },
          location: { index: idx },
        },
      });
    });
  }

  if (requests.length > 0 && created.formId) {
    const safeId = sanitizeAndEncodeFormId(created.formId);
    await googleApiFetch(accessToken, `${FORMS_API_BASE}/${safeId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests }),
    });
    return getGoogleForm(accessToken, created.formId);
  }

  return created;
}

export async function updateGoogleFormInfo(
  accessToken: string,
  formId: string,
  params: { title: string; description: string }
): Promise<GoogleFormDocument> {
  const safeFormId = sanitizeAndEncodeFormId(formId);
  const cleanTitle = params.title.trim().slice(0, 200);
  const cleanDesc = params.description.trim().slice(0, 1000);
  if (!cleanTitle) {
    throw new Error('Form title cannot be empty.');
  }
  await googleApiFetch(accessToken, `${FORMS_API_BASE}/${safeFormId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          updateFormInfo: {
            info: {
              title: cleanTitle,
              description: cleanDesc,
            },
            updateMask: 'title,description',
          },
        },
      ],
    }),
  });
  return getGoogleForm(accessToken, formId);
}

export async function addGoogleFormQuestion(
  accessToken: string,
  formId: string,
  question: PresetFormQuestion,
  index = 0
): Promise<GoogleFormDocument> {
  const safeFormId = sanitizeAndEncodeFormId(formId);
  const cleanTitle = question.title.trim().slice(0, 200);
  if (!cleanTitle) {
    throw new Error('Question title is required.');
  }

  const qBody: any = {
    required: Boolean(question.required),
  };
  if (question.kind === 'radio' || question.kind === 'dropdown') {
    const opts = (question.options || [])
      .map((o) => o.trim().slice(0, 100))
      .filter(Boolean);
    if (opts.length === 0) {
      throw new Error('Choice questions require at least one option.');
    }
    qBody.choiceQuestion = {
      type: question.kind === 'radio' ? 'RADIO' : 'DROP_DOWN',
      options: opts.map((value) => ({ value })),
    };
  } else {
    qBody.textQuestion = {
      paragraph: question.kind === 'paragraph',
    };
  }

  await googleApiFetch(accessToken, `${FORMS_API_BASE}/${safeFormId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          createItem: {
            item: {
              title: cleanTitle,
              questionItem: { question: qBody },
            },
            location: { index: Math.max(0, index) },
          },
        },
      ],
    }),
  });
  return getGoogleForm(accessToken, formId);
}

/* ---------------- Cloud Firestore Persistence (Owner-Scoped) ---------------- */

export async function ensureFirestoreUserProfile(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) return;

  const userPath = `users/${currentUser.uid}`;
  const ref = doc(db, 'users', currentUser.uid);
  try {
    const snap = await getDoc(ref);
    const cleanEmail = currentUser.email.trim().slice(0, 254);
    const cleanName = (currentUser.displayName || cleanEmail.split('@')[0] || 'GMG User')
      .trim()
      .slice(0, 120);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: currentUser.uid,
        email: cleanEmail,
        displayName: cleanName,
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data()?.displayName !== cleanName) {
      await updateDoc(ref, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export function subscribePinnedForms(
  onData: (records: PinnedFormWorkspace[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    onData([]);
    return () => {};
  }

  const colRef = collection(db, 'formsWorkspaces');
  const q = query(colRef, where('ownerId', '==', currentUser.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PinnedFormWorkspace[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          ownerId: String(raw.ownerId || ''),
          formId: String(raw.formId || ''),
          title: String(raw.title || 'Untitled Form'),
          category: (FORM_CATEGORIES.includes(raw.category)
            ? raw.category
            : 'Container Quote Intake') as FormCategory,
          responderUri: String(raw.responderUri || ''),
          status: raw.status === 'archived' ? 'archived' : 'active',
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'formsWorkspaces');
      } catch (wrappedErr: any) {
        onError?.(wrappedErr);
      }
    }
  );
}

export async function loadPinnedFormsFromServer(
  authHeaders?: Record<string, string>
): Promise<PinnedFormWorkspace[]> {
  try {
    const res = await fetch(resolveApiUrl('/api/admin/workspace/pins'), {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(authHeaders || {}),
      },
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => ({}))) as { forms?: any[] };
    return Array.isArray(data.forms)
      ? data.forms.map((raw) => ({
          id: String(raw.id || `db_${raw.formId}`),
          ownerId: String(raw.ownerId || ''),
          formId: String(raw.formId || ''),
          title: String(raw.title || 'Untitled Form'),
          category: (FORM_CATEGORIES.includes(raw.category)
            ? raw.category
            : 'Container Quote Intake') as FormCategory,
          responderUri: String(raw.responderUri || ''),
          status: raw.status === 'archived' ? 'archived' : 'active',
        }))
      : [];
  } catch {
    return [];
  }
}

export async function pinFormToFirestore(params: {
  formId: string;
  title: string;
  category: FormCategory;
  responderUri?: string;
  authHeaders?: Record<string, string>;
}): Promise<string> {
  const cleanFormId = params.formId.trim();
  if (!FORM_ID_REGEX.test(cleanFormId)) {
    throw new Error('Invalid Form ID format.');
  }

  const cleanTitle = params.title.trim().slice(0, 200) || 'Untitled Logistics Form';
  const fallbackUri = `https://docs.google.com/forms/d/${encodeURIComponent(cleanFormId)}/viewform`;
  const candidateUri = (params.responderUri || '').trim();
  const safeResponderUri = isValidGoogleFormResponderUri(candidateUri)
    ? candidateUri.slice(0, 500)
    : fallbackUri.slice(0, 500);

  // Always persist to server PostgreSQL database so workspace pins work reliably with GIS OAuth
  let dbPinId = `db_${cleanFormId}`;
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
        kind: 'form',
        formId: cleanFormId,
        title: cleanTitle,
        category: params.category,
        responderUri: safeResponderUri,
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

  const docId = `${currentUser.uid.slice(0, 24)}_${cleanFormId.slice(0, 96)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const path = `formsWorkspaces/${docId}`;

  try {
    const ref = doc(db, 'formsWorkspaces', docId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        title: cleanTitle,
        category: params.category,
        responderUri: safeResponderUri,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: currentUser.uid,
        formId: cleanFormId,
        title: cleanTitle,
        category: params.category,
        responderUri: safeResponderUri,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function archivePinnedFormInFirestore(
  workspaceDocId: string,
  authHeaders?: Record<string, string>
): Promise<void> {
  if (workspaceDocId.startsWith('db_') || !auth.currentUser) {
    const res = await fetch(
      resolveApiUrl(`/api/admin/workspace/pins/form/${encodeURIComponent(workspaceDocId)}`),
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
      throw new Error('Unable to archive saved form.');
    }
    return;
  }
  const path = `formsWorkspaces/${workspaceDocId}`;
  try {
    await updateDoc(doc(db, 'formsWorkspaces', workspaceDocId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePinnedFormFromFirestore(
  workspaceDocId: string,
  authHeaders?: Record<string, string>
): Promise<void> {
  if (workspaceDocId.startsWith('db_') || !auth.currentUser) {
    const res = await fetch(
      resolveApiUrl(`/api/admin/workspace/pins/form/${encodeURIComponent(workspaceDocId)}`),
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
      throw new Error('Unable to remove saved form.');
    }
    return;
  }
  const path = `formsWorkspaces/${workspaceDocId}`;
  try {
    await deleteDoc(doc(db, 'formsWorkspaces', workspaceDocId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
