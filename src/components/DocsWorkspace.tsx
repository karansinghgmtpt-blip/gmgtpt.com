import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookmarkCheck,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderSearch,
  LogOut,
  Plus,
  RefreshCw,
  Replace,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import {
  fetchResolvedGoogleClientConfig,
  MISSING_CLIENT_ID_BANNER,
  preloadGoogleWorkspaceOAuth,
  type ResolvedGoogleClientConfig,
} from '../lib/googleWorkspaceAuth';
import { GoogleAuthErrorCard } from './GoogleAuthErrorCard';
import {
  appendGoogleDocText,
  archivePinnedDocInFirestore,
  clearDocsAccessToken,
  createGoogleDoc,
  deletePinnedDocFromFirestore,
  DOC_CATEGORIES,
  DocsAuthExpiredError,
  docsGoogleSignIn,
  docsLogout,
  ensureFirestoreUserProfile,
  getDocsAccessToken,
  getDocsUser,
  getGoogleDoc,
  initDocsAuth,
  isValidGoogleDocUrl,
  listDriveDocs,
  loadPinnedDocsFromServer,
  pinDocToFirestore,
  renameGoogleDoc,
  replaceTextInGoogleDoc,
  subscribePinnedDocs,
  type DocCategory,
  type DriveDocSummary,
  type GoogleDocDocument,
  type PinnedDocWorkspace,
} from '../lib/docs';

interface PendingDocMutation {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'primary' | 'warning' | 'danger';
  execute: () => Promise<void>;
}

const LOGISTICS_DOC_PRESETS: Array<{
  label: string;
  title: string;
  category: DocCategory;
  content: string;
}> = [
  {
    label: '20ft & 40ft Container Rate Proposal',
    title: 'GMG Transport LLC — 20ft & 40ft Container Rate Proposal',
    category: 'Rate Card & Quote',
    content: [
      'GMG TRANSPORT LLC — COMMERCIAL CONTAINER HAULAGE PROPOSAL',
      'Prepared by: Dispatch & Commercial Desk, Dubai, UAE',
      '',
      '1. Scope of Operations & Fleet',
      '- Fleet: 10 Prime Mover Trucks & 15 Container Trailers (20ft & 40ft / 40ft HC Skeletal Chassis)',
      '- Core UAE Hubs: Jebel Ali Port (JAFZA), Khalifa Port (KIZAD), Sharjah, Ajman, UAQ, RAK, Fujairah',
      '- Cross-Border Oman Ports (Port-Yard Drop-Off Only): Sohar Port, Muscat Port, Duqm Port, Salalah Port',
      '- Oman Limitation: Drivers enter the Oman port yard only to ground (drop off) the container and return to the UAE. No cargo pickup or delivery beyond the port yard.',
      '',
      '2. Commercial Schedule & Inclusions',
      '- Port gate slot booking and UAE empty container return coordination',
      '- Real-time GPS dispatch updates and signed Proof of Delivery (POD)',
      '- Standard free waiting window: 3 hours at loading/offloading dock',
      '',
      '3. Validity & Terms',
      '- Subject to 5% UAE VAT where applicable. Payment terms: Net 15 / Per Contract.',
    ].join('\n'),
  },
  {
    label: 'UAE–Oman Port-Yard Drop-Off SOP',
    title: 'GMG Operations SOP — UAE to Oman Port-Yard Container Grounding',
    category: 'Operations SOP',
    content: [
      'GMG TRANSPORT LLC — CROSS-BORDER UAE–OMAN PORT-YARD GROUNDING SOP',
      '',
      '1. Pre-Dispatch Documentation Verification',
      '- Commercial Invoice, Packing List, and Certificate of Origin verified prior to dispatch',
      '- Bayan customs declaration, Delivery Order (DO), and container seal number logged',
      '- Driver passport, Oman visa/permit, and orange card insurance checked at Dubai yard exit',
      '',
      '2. Border Crossing Checkpoints',
      '- Primary corridors: Hatta / Al Wajajah, Khatmat Malaha, Mezyad / Hafeet',
      '- Dispatch updates shipper upon border arrival, customs clearance release, and ETA at Oman port gate',
      '',
      '3. Oman Port-Yard Grounding & Return to UAE (Strict Scope)',
      '- Drivers may ONLY enter the Oman destination port yard (Muscat, Salalah, Sohar, or Duqm Port), ground (drop off) the container, and immediately return to the UAE.',
      '- No inland delivery or cargo pickup is permitted beyond the Oman port yard.',
      '- Signed POD / yard grounding receipt uploaded upon container drop-off.',
    ].join('\n'),
  },
  {
    label: 'Jebel Ali Gate-Out Delivery Brief',
    title: 'GMG Driver Dispatch Brief — Jebel Ali Port Gate-Out',
    category: 'Driver Dispatch Brief',
    content: [
      'GMG DISPATCH BRIEF — JEBEL ALI PORT CONTAINER PICKUP',
      '',
      'Booking Reference: [ENTER BOOKING REF]',
      'Container Number: [XXXX 000000 0]',
      'Container Size: [20ft / 40ft / 40ft HC]',
      'Terminal & Time Slot: [DP World T1/T2/T3/T4 · Appointment Time]',
      'Delivery Warehouse: [Company Name, Emirate / Free Zone]',
      '',
      'Driver Pre-Gate Checklist:',
      '1. Verify container number and ISO seal against Gate Pass / Token.',
      '2. Inspect container corners and engage all 4 chassis twist-locks.',
      '3. Confirm weight bridge ticket before exiting JAFZA gate.',
    ].join('\n'),
  },
  {
    label: 'Bill of Lading & Waybill Checklist',
    title: 'GMG Customs & Waybill Verification Checklist',
    category: 'Customs & Waybill',
    content: [
      'GMG TRANSPORT LLC — WAYBILL & CONSIGNMENT CHECKLIST',
      '',
      'Consignee / Shipper: [ENTER COMPANY NAME]',
      'B/L Number: [ENTER B/L NO]',
      'Port of Discharge: [Jebel Ali / Khalifa Port / Sohar Port]',
      '',
      'Required Documents Before Truck Assignment:',
      '[ ] Valid Delivery Order (DO) and Port Gate Token',
      '[ ] Customs Exit / Import Declaration Copy',
      '[ ] Empty Return Depot Instructions',
      '[ ] Site Contact Name and Mobile Number',
    ].join('\n'),
  },
];

function GoogleSignInMaterialButton({
  onClick,
  disabled,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button group relative inline-flex items-center justify-center h-11 px-5 rounded bg-white border border-[#747775] text-[#1f1f1f] text-sm font-medium tracking-wide shadow-sm hover:bg-[#f8f9fa] hover:shadow transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
    >
      <span className="gsi-material-button-state" />
      <span className="gsi-material-button-content-wrapper flex items-center gap-3">
        <span className="gsi-material-button-icon w-5 h-5 shrink-0">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            className="block w-full h-full"
            aria-hidden="true"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </span>
        <span className="gsi-material-button-contents font-medium">{label}</span>
      </span>
    </button>
  );
}

export function DocsWorkspace({
  embedded = false,
  onOpenSettings,
}: {
  embedded?: boolean;
  onOpenSettings?: () => void;
}) {
  const { token: portalToken } = useAuth();
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getDocsAccessToken());
  const [token, setToken] = useState<string | null>(() => getDocsAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [driveDocs, setDriveDocs] = useState<DriveDocSummary[]>([]);
  const [pinnedDocs, setPinnedDocs] = useState<PinnedDocWorkspace[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [manualDocId, setManualDocId] = useState('');
  const [loadingDrive, setLoadingDrive] = useState(false);

  const [selectedDoc, setSelectedDoc] = useState<GoogleDocDocument | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Create Doc modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(0);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocCategory, setNewDocCategory] = useState<DocCategory>('Rate Card & Quote');
  const [newDocContent, setNewDocContent] = useState('');

  // Document editing forms
  const [renameTitle, setRenameTitle] = useState('');
  const [appendText, setAppendText] = useState('');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [pinCategory, setPinCategory] = useState<DocCategory>('Operations SOP');

  const [pendingMutation, setPendingMutation] = useState<PendingDocMutation | null>(null);
  const [mutating, setMutating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [googleConfig, setGoogleConfig] = useState<ResolvedGoogleClientConfig | null>(null);

  const serverAuthHeaders = React.useMemo(
    () => (portalToken ? { Authorization: `Bearer ${portalToken}` } : undefined),
    [portalToken]
  );

  useEffect(() => {
    void preloadGoogleWorkspaceOAuth().catch(() => null);
    void fetchResolvedGoogleClientConfig(true).then(setGoogleConfig).catch(() => null);
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  useEffect(() => {
    const unsubAuth = initDocsAuth(
      (_user, activeToken) => {
        setToken(activeToken);
        setNeedsAuth(false);
      },
      () => {
        if (!getDocsAccessToken()) {
          setToken(null);
          setNeedsAuth(true);
          setDriveDocs([]);
          setSelectedDoc(null);
        }
      }
    );
    return () => unsubAuth();
  }, []);

  const refreshServerPins = useCallback(async () => {
    const rows = await loadPinnedDocsFromServer(serverAuthHeaders);
    setPinnedDocs((prev) => (auth.currentUser && prev.length > 0 ? prev : rows));
  }, [serverAuthHeaders]);

  useEffect(() => {
    if (needsAuth || !token) {
      setPinnedDocs([]);
      return;
    }
    void refreshServerPins();
    if (!auth.currentUser) {
      return;
    }
    void ensureFirestoreUserProfile().catch((err) => {
      console.error('Firestore profile sync:', err);
    });
    const unsubPinned = subscribePinnedDocs(
      (items) => setPinnedDocs(items),
      (err) => setError(err.message)
    );
    return () => unsubPinned();
  }, [needsAuth, token, refreshServerPins]);

  const loadDriveDocsList = useCallback(async (activeToken: string, queryText = '') => {
    setLoadingDrive(true);
    setError(null);
    try {
      const files = await listDriveDocs(activeToken, queryText);
      setDriveDocs(files);
    } catch (err: any) {
      if (err instanceof DocsAuthExpiredError) {
        clearDocsAccessToken();
        setToken(null);
        setNeedsAuth(true);
      }
      setError(err?.message || 'Unable to load Google Docs from Drive.');
    } finally {
      setLoadingDrive(false);
    }
  }, []);

  const openGoogleDoc = useCallback(async (activeToken: string, documentId: string) => {
    setLoadingDoc(true);
    setError(null);
    try {
      const docData = await getGoogleDoc(activeToken, documentId);
      setSelectedDoc(docData);
      setRenameTitle(docData.title || '');
    } catch (err: any) {
      if (err instanceof DocsAuthExpiredError) {
        clearDocsAccessToken();
        setToken(null);
        setNeedsAuth(true);
      }
      setError(err?.message || 'Unable to load Google Doc content.');
    } finally {
      setLoadingDoc(false);
    }
  }, []);

  useEffect(() => {
    if (token && !needsAuth) {
      void loadDriveDocsList(token, '');
    }
  }, [token, needsAuth, loadDriveDocsList]);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setError(null);
    try {
      const result = await docsGoogleSignIn();
      setToken(result.accessToken);
      setNeedsAuth(false);
      await ensureFirestoreUserProfile().catch(() => null);
      flashNotice(`Connected Google Docs & Drive (${result.user.email || 'Authorized'}).`);
    } catch (err: any) {
      setError(err || new Error('Google Sign-In failed.'));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    try {
      await docsLogout();
    } catch {
      clearDocsAccessToken();
    }
    setToken(null);
    setNeedsAuth(true);
    setDriveDocs([]);
    setSelectedDoc(null);
    flashNotice('Disconnected Google Workspace session.');
  };

  const runConfirmedMutation = async () => {
    if (!pendingMutation) return;
    setMutating(true);
    setError(null);
    try {
      await pendingMutation.execute();
      setPendingMutation(null);
    } catch (err: any) {
      if (err instanceof DocsAuthExpiredError) {
        clearDocsAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setPendingMutation(null);
      }
      setError(err?.message || 'Operation failed.');
    } finally {
      setMutating(false);
    }
  };

  const openCreateModalWithPreset = (idx: number) => {
    setSelectedPresetIdx(idx);
    const preset = LOGISTICS_DOC_PRESETS[idx];
    if (preset) {
      setNewDocTitle(preset.title);
      setNewDocCategory(preset.category);
      setNewDocContent(preset.content);
    } else {
      setNewDocTitle('GMG Transport — Operational Brief');
      setNewDocCategory('Operations SOP');
      setNewDocContent('');
    }
    setCreateOpen(true);
  };

  const requestCreateDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const cleanTitle = newDocTitle.trim();
    if (!cleanTitle) {
      setError('Document title is required.');
      return;
    }

    setPendingMutation({
      title: 'Create New Google Doc?',
      description: `Create "${cleanTitle}" in your Google Drive and pin it under "${newDocCategory}" in Cloud Firestore?`,
      confirmLabel: 'Confirm & Create Doc',
      tone: 'primary',
      execute: async () => {
        const created = await createGoogleDoc(token, {
          title: cleanTitle,
          initialContent: newDocContent,
        });
        const docUrl = `https://docs.google.com/document/d/${encodeURIComponent(created.documentId)}/edit`;
        await pinDocToFirestore({
          documentId: created.documentId,
          title: created.title || cleanTitle,
          category: newDocCategory,
          documentUrl: docUrl,
          authHeaders: serverAuthHeaders,
        });
        await refreshServerPins();
        setCreateOpen(false);
        flashNotice(`Created "${created.title || cleanTitle}" and saved to workspace.`);
        await loadDriveDocsList(token, driveSearch);
        await openGoogleDoc(token, created.documentId);
      },
    });
  };

  const requestRenameDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedDoc) return;
    const cleanTitle = renameTitle.trim();
    if (!cleanTitle) {
      setError('New document title is required.');
      return;
    }

    setPendingMutation({
      title: 'Rename Google Doc?',
      description: `Rename "${selectedDoc.title}" to "${cleanTitle}" in Google Drive?`,
      confirmLabel: 'Confirm Rename',
      tone: 'primary',
      execute: async () => {
        const updated = await renameGoogleDoc(token, selectedDoc.documentId, cleanTitle);
        setSelectedDoc(updated);
        flashNotice(`Renamed document to "${updated.title}".`);
        await loadDriveDocsList(token, driveSearch);
      },
    });
  };

  const requestAppendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedDoc) return;
    const cleanText = appendText.trim();
    if (!cleanText) {
      setError('Please enter text to append.');
      return;
    }

    setPendingMutation({
      title: 'Append Content to Google Doc?',
      description: `Append ${cleanText.length} characters to the end of "${selectedDoc.title}"?`,
      confirmLabel: 'Confirm & Append Text',
      tone: 'primary',
      execute: async () => {
        const updated = await appendGoogleDocText(token, selectedDoc.documentId, cleanText);
        setSelectedDoc(updated);
        setAppendText('');
        flashNotice('Content appended to Google Doc.');
      },
    });
  };

  const requestReplaceText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedDoc) return;
    if (!findText) {
      setError('Enter the text you want to find and replace.');
      return;
    }

    setPendingMutation({
      title: 'Find & Replace Across Google Doc?',
      description: `Replace all matching occurrences of "${findText}" with "${replaceText}" inside "${selectedDoc.title}"?`,
      confirmLabel: 'Confirm Replace All',
      tone: 'warning',
      execute: async () => {
        const result = await replaceTextInGoogleDoc(token, selectedDoc.documentId, {
          findText,
          replaceText,
          matchCase,
        });
        setSelectedDoc(result.document);
        flashNotice(`Updated ${result.occurrencesChanged} occurrence(s) in "${selectedDoc.title}".`);
      },
    });
  };

  const requestPinToFirestore = () => {
    if (!selectedDoc) return;
    const docUrl = `https://docs.google.com/document/d/${encodeURIComponent(selectedDoc.documentId)}/edit`;
    setPendingMutation({
      title: 'Pin Google Doc to Firestore Workspace?',
      description: `Save "${selectedDoc.title}" under "${pinCategory}" in Cloud Firestore for your account?`,
      confirmLabel: 'Confirm & Pin Doc',
      tone: 'primary',
      execute: async () => {
        await pinDocToFirestore({
          documentId: selectedDoc.documentId,
          title: selectedDoc.title,
          category: pinCategory,
          documentUrl: docUrl,
          authHeaders: serverAuthHeaders,
        });
        await refreshServerPins();
        flashNotice(`Pinned "${selectedDoc.title}" to workspace.`);
      },
    });
  };

  const requestArchivePinned = (record: PinnedDocWorkspace) => {
    setPendingMutation({
      title: 'Archive Saved Document?',
      description: `Mark "${record.title}" as archived in workspace?`,
      confirmLabel: 'Confirm Archive',
      tone: 'warning',
      execute: async () => {
        await archivePinnedDocInFirestore(record.id, serverAuthHeaders);
        await refreshServerPins();
        flashNotice(`Archived "${record.title}".`);
      },
    });
  };

  const requestDeletePinned = (record: PinnedDocWorkspace) => {
    setPendingMutation({
      title: 'Remove Saved Document from Workspace?',
      description: `Remove "${record.title}" from your saved docs list? (Your original Google Doc in Google Drive is not deleted.)`,
      confirmLabel: 'Remove from Workspace',
      tone: 'danger',
      execute: async () => {
        await deletePinnedDocFromFirestore(record.id, serverAuthHeaders);
        await refreshServerPins();
        flashNotice(`Removed "${record.title}" from workspace.`);
      },
    });
  };

  const downloadPlainText = () => {
    if (!selectedDoc) return;
    const content = `${selectedDoc.title}\n${'='.repeat(selectedDoc.title.length)}\n\n${selectedDoc.plainText}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gmg-doc-${selectedDoc.documentId}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (needsAuth || !token) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm max-w-2xl mx-auto space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#D6A83E]">
              GMG Dispatch · Google Docs &amp; Cloud Firestore
            </p>
            <h2 className="font-display font-bold text-xl text-[#10243A]">
              Connect Google Docs &amp; Firebase Workspace
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to browse your Google Docs, draft container rate proposals and
              UAE–Oman customs SOPs, update document text, and sync pinned records in Cloud Firestore.
            </p>
          </div>
        </div>

        {googleConfig && !googleConfig.isValid && (
          <div className="p-3 rounded-md bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{MISSING_CLIENT_ID_BANNER}</span>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2.5 py-1 bg-[#10243A] text-white text-[11px] font-semibold rounded cursor-pointer"
              >
                Open Settings
              </button>
            )}
          </div>
        )}

        {Boolean(error) && (
          <GoogleAuthErrorCard
            error={error}
            onDismiss={() => setError(null)}
            onOpenSettings={onOpenSettings}
          />
        )}

        {notice && (
          <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {notice}
          </div>
        )}

        <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-4 space-y-2 text-xs text-slate-700">
          <p className="font-semibold text-[#10243A] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Protected Google Workspace &amp; Firestore Controls
          </p>
          <ul className="list-disc pl-5 space-y-1 text-slate-600">
            <li>Workspace access tokens are held strictly in active browser memory.</li>
            <li>Pinned documents in Cloud Firestore are isolated to your verified account.</li>
            <li>Creating, renaming, appending, replacing text, and removing records require confirmation.</li>
          </ul>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <GoogleSignInMaterialButton
            onClick={() => void handleGoogleSignIn()}
            disabled={isLoggingIn}
            label={isLoggingIn ? 'Connecting Google Account...' : 'Sign in with Google'}
          />
        </div>
      </div>
    );
  }

  const activeDocUrl = selectedDoc
    ? `https://docs.google.com/document/d/${encodeURIComponent(selectedDoc.documentId)}/edit`
    : '';

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-base text-[#10243A]">
                {embedded ? 'Google Docs & Firestore SOPs' : 'GMG Google Docs Workspace'}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                Connected
              </span>
            </div>
            <p className="text-xs text-slate-500 font-mono">
              {getDocsUser()?.email || auth.currentUser?.email || 'Authorized Google Account'} ·{' '}
              {pinnedDocs.length} pinned
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateModalWithPreset(0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#D6A83E] text-[#10243A] text-xs font-bold rounded-md hover:bg-[#e3b74d] cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New Logistics Doc
          </button>
          <button
            type="button"
            disabled={loadingDrive}
            onClick={() => void loadDriveDocsList(token, driveSearch)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
            Refresh Drive
          </button>
          <button
            type="button"
            onClick={() => void handleDisconnect()}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Disconnect
          </button>
        </div>
      </div>

      {Boolean(error) && (
        <GoogleAuthErrorCard
          error={error}
          onDismiss={() => setError(null)}
          onOpenSettings={onOpenSettings}
        />
      )}

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Sidebar: Firestore Pinned + Drive Docs */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
            <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
              <BookmarkCheck className="w-4 h-4 text-[#D6A83E]" />
              Pinned in Cloud Firestore ({pinnedDocs.length})
            </p>
            {pinnedDocs.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No documents pinned yet. Open any Google Doc and click "Pin to Firestore" or create a
                new logistics document.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {pinnedDocs.map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                      selectedDoc?.documentId === item.documentId
                        ? 'border-[#D6A83E] bg-[#D6A83E]/5'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void openGoogleDoc(token, item.documentId)}
                        className="font-semibold text-[#10243A] hover:underline text-left cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          item.status === 'archived'
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{item.category}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {isValidGoogleDocUrl(item.documentUrl) && (
                        <a
                          href={item.documentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10243A] hover:underline"
                        >
                          Open in Docs
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {item.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => requestArchivePinned(item)}
                          className="inline-flex items-center gap-1 text-[11px] text-amber-800 hover:underline cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          Archive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDeletePinned(item)}
                        className="inline-flex items-center gap-1 text-[11px] text-rose-700 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
            <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
              <FolderSearch className="w-4 h-4 text-[#10243A]" />
              Google Drive Docs ({driveDocs.length})
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadDriveDocsList(token, driveSearch);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                placeholder="Filter Drive docs by title..."
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                Search
              </button>
            </form>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-64 overflow-y-auto">
              {driveDocs.length === 0 && !loadingDrive ? (
                <p className="p-4 text-[11px] text-slate-500 text-center">
                  No Google Docs found in Drive yet. Click "New Logistics Doc" to create one.
                </p>
              ) : (
                driveDocs.map((dd) => (
                  <button
                    key={dd.id}
                    type="button"
                    onClick={() => void openGoogleDoc(token, dd.id)}
                    className={`w-full text-left p-2.5 text-xs hover:bg-slate-50 cursor-pointer ${
                      selectedDoc?.documentId === dd.id ? 'bg-[#10243A]/5 font-semibold' : ''
                    }`}
                  >
                    <p className="text-[#10243A] truncate">{dd.name}</p>
                    <p className="text-[10px] font-mono text-slate-400 truncate">{dd.id}</p>
                  </button>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualDocId.trim()) {
                  void openGoogleDoc(token, manualDocId.trim());
                }
              }}
              className="pt-2 border-t border-slate-200 space-y-1.5"
            >
              <label className="text-[11px] font-semibold text-slate-600 block">
                Or Load Directly by Google Doc ID
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={manualDocId}
                  onChange={(e) => setManualDocId(e.target.value)}
                  placeholder="Paste Document ID..."
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 border border-[#10243A] text-[#10243A] text-xs font-semibold rounded-md cursor-pointer"
                >
                  Load
                </button>
              </div>
            </form>
          </div>
        </aside>

        {/* Right Panel: Selected Document Viewer & Editors */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 shadow-sm min-h-[500px] flex flex-col">
          {loadingDoc ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              Loading Google Doc content...
            </div>
          ) : !selectedDoc ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
              <FileText className="w-9 h-9 text-slate-300" />
              <h3 className="font-display font-bold text-base text-[#10243A]">
                Select or Create a Google Doc
              </h3>
              <p className="text-xs text-slate-500 max-w-md">
                Choose a document from Google Drive or your Firestore Pinned list, or launch one of our
                GMG Transport SOP &amp; rate proposal templates.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {LOGISTICS_DOC_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => openCreateModalWithPreset(idx)}
                    className="px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 text-xs font-semibold text-[#10243A] hover:bg-slate-100 cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Header & Pin / Export Actions */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-[11px] font-mono text-slate-400">
                    Doc ID: {selectedDoc.documentId}
                  </p>
                  <h3 className="font-display font-bold text-lg text-[#10243A]">
                    {selectedDoc.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={pinCategory}
                    onChange={(e) => setPinCategory(e.target.value as DocCategory)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-md text-xs"
                  >
                    {DOC_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={requestPinToFirestore}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    Pin to Firestore
                  </button>
                  <button
                    type="button"
                    onClick={downloadPlainText}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .txt
                  </button>
                  {isValidGoogleDocUrl(activeDocUrl) && (
                    <a
                      href={activeDocUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50"
                    >
                      Open in Docs
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* Safe Structured Document Preview */}
              <div className="bg-[#F9FAFB] border border-slate-200 rounded-lg p-5 max-h-96 overflow-y-auto space-y-3 text-xs text-slate-700 leading-relaxed">
                {selectedDoc.blocks.length === 0 ? (
                  <p className="text-slate-400 italic">This Google Doc currently has no body text.</p>
                ) : (
                  selectedDoc.blocks.map((block, idx) => {
                    if (block.kind === 'heading') {
                      return (
                        <h4
                          key={idx}
                          className={`font-display font-bold text-[#10243A] ${
                            (block.level || 1) <= 1 ? 'text-base pt-1' : 'text-sm pt-0.5'
                          }`}
                        >
                          {block.text}
                        </h4>
                      );
                    }
                    if (block.kind === 'table' && block.rows) {
                      return (
                        <div key={idx} className="overflow-x-auto border border-slate-200 rounded bg-white">
                          <table className="w-full text-left text-[11px]">
                            <tbody className="divide-y divide-slate-200">
                              {block.rows.map((row, rIdx) => (
                                <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-50 font-semibold' : ''}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="px-3 py-2 border-r last:border-r-0 border-slate-200">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }
                    return (
                      <p key={idx} className="whitespace-pre-wrap">
                        {block.text}
                      </p>
                    );
                  })
                )}
              </div>

              {/* Document Mutation Forms */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Append Text */}
                <form
                  onSubmit={requestAppendText}
                  className="border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
                >
                  <p className="font-bold text-[#10243A] flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-[#D6A83E]" />
                    Append Dispatch Note / Clause
                  </p>
                  <textarea
                    rows={4}
                    required
                    value={appendText}
                    onChange={(e) => setAppendText(e.target.value)}
                    placeholder="Enter paragraph or shipment update to append to this Google Doc..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#10243A] text-white font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                  >
                    Append to Document
                  </button>
                </form>

                {/* Find & Replace + Rename */}
                <div className="space-y-4">
                  <form
                    onSubmit={requestReplaceText}
                    className="border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs"
                  >
                    <p className="font-bold text-[#10243A] flex items-center gap-1.5">
                      <Replace className="w-4 h-4 text-[#D6A83E]" />
                      Find &amp; Replace Placeholder Text
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={findText}
                        onChange={(e) => setFindText(e.target.value)}
                        placeholder="Find (e.g. [ENTER B/L NO])"
                        className="px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={replaceText}
                        onChange={(e) => setReplaceText(e.target.value)}
                        placeholder="Replace with..."
                        className="px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-slate-600">
                        <input
                          type="checkbox"
                          checked={matchCase}
                          onChange={(e) => setMatchCase(e.target.checked)}
                        />
                        Match case
                      </label>
                      <button
                        type="submit"
                        className="px-3 py-1.5 border border-[#10243A] text-[#10243A] font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Replace All
                      </button>
                    </div>
                  </form>

                  <form
                    onSubmit={requestRenameDoc}
                    className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs"
                  >
                    <p className="font-bold text-[#10243A] flex items-center gap-1.5">
                      <Edit3 className="w-3.5 h-3.5 text-[#10243A]" />
                      Rename Google Doc
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={renameTitle}
                        onChange={(e) => setRenameTitle(e.target.value)}
                        placeholder="Document title"
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 bg-[#10243A] text-white font-semibold rounded-md cursor-pointer"
                      >
                        Rename
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create Doc Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
                  Google Docs + Firestore
                </p>
                <h3 className="font-display font-bold text-lg text-[#10243A]">
                  Create New Logistics Document
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LOGISTICS_DOC_PRESETS.map((preset, idx) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => openCreateModalWithPreset(idx)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                    selectedPresetIdx === idx
                      ? 'bg-[#10243A] text-white border-[#10243A]'
                      : 'bg-slate-50 text-slate-700 border-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => openCreateModalWithPreset(-1)}
                className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                  selectedPresetIdx === -1
                    ? 'bg-[#10243A] text-white border-[#10243A]'
                    : 'bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                Blank Document
              </button>
            </div>

            <form onSubmit={requestCreateDoc} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Workspace Category *
                </label>
                <select
                  value={newDocCategory}
                  onChange={(e) => setNewDocCategory(e.target.value as DocCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                >
                  {DOC_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Initial Document Content
                </label>
                <textarea
                  rows={8}
                  value={newDocContent}
                  onChange={(e) => setNewDocContent(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#10243A] text-white font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  Create &amp; Pin Doc
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Dialog for Mutating / Destructive Operations */}
      {pendingMutation && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  pendingMutation.tone === 'danger'
                    ? 'bg-rose-100 text-rose-700'
                    : pendingMutation.tone === 'warning'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-[#10243A]/10 text-[#10243A]'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display font-bold text-base text-[#10243A]">
                  {pendingMutation.title}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {pendingMutation.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingMutation(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void runConfirmedMutation()}
                className={`px-4 py-2 text-xs font-semibold rounded-md text-white disabled:opacity-60 cursor-pointer ${
                  pendingMutation.tone === 'danger'
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : pendingMutation.tone === 'warning'
                    ? 'bg-amber-700 hover:bg-amber-800'
                    : 'bg-[#10243A] hover:bg-[#193555]'
                }`}
              >
                {mutating ? 'Processing...' : pendingMutation.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
