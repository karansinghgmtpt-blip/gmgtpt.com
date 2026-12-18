import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderSearch,
  LogOut,
  Plus,
  RefreshCw,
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
  addGoogleFormQuestion,
  archivePinnedFormInFirestore,
  clearFormsAccessToken,
  createGoogleForm,
  deletePinnedFormFromFirestore,
  ensureFirestoreUserProfile,
  FORM_CATEGORIES,
  formsGoogleSignIn,
  formsLogout,
  getFormsAccessToken,
  getFormsUser,
  getGoogleForm,
  initFormsAuth,
  isValidGoogleFormResponderUri,
  listDriveForms,
  listGoogleFormResponses,
  loadPinnedFormsFromServer,
  pinFormToFirestore,
  subscribePinnedForms,
  updateGoogleFormInfo,
  type DriveFormSummary,
  type FormCategory,
  type GoogleFormDocument,
  type GoogleFormResponseRecord,
  type PinnedFormWorkspace,
  type PresetFormQuestion,
  FormsAuthExpiredError,
} from '../lib/forms';

interface PendingFormMutation {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'primary' | 'warning' | 'danger';
  execute: () => Promise<void>;
}

const LOGISTICS_FORM_PRESETS: Array<{
  label: string;
  title: string;
  category: FormCategory;
  description: string;
  questions: PresetFormQuestion[];
}> = [
  {
    label: '20ft / 40ft Container Quote Intake',
    title: 'GMG Transport LLC — 20ft & 40ft Container Quote Intake',
    category: 'Container Quote Intake',
    description:
      'Submit your container pickup port, Emirate/Oman destination, container size, and cargo weight for rapid GMG Transport dispatch pricing.',
    questions: [
      { title: 'Company & Contact Name', kind: 'short_text', required: true },
      { title: 'Contact Email & UAE Mobile', kind: 'short_text', required: true },
      {
        title: 'Container Size Required',
        kind: 'radio',
        required: true,
        options: ['1 x 20ft Container', '1 x 40ft Standard / High Cube', '2 x 20ft Combo'],
      },
      {
        title: 'Pickup Port / Free Zone',
        kind: 'dropdown',
        required: true,
        options: [
          'Jebel Ali Port (JAFZA)',
          'Khalifa Port (KIZAD)',
          'Khalid / Hamriyah Port (Sharjah)',
          'Fujairah / Khorfakkan Port',
          'Saqr Port (RAK)',
        ],
      },
      { title: 'Final Delivery Address & Remarks', kind: 'paragraph', required: true },
    ],
  },
  {
    label: 'Heavy Truck Pre-Trip Inspection',
    title: 'GMG Fleet — Heavy Prime Mover & Chassis Pre-Trip Checklist',
    category: 'Driver Inspection',
    description:
      'Daily pre-dispatch safety, twist-lock, tire pressure, and GPS tracker check for GMG container trailers.',
    questions: [
      { title: 'Driver Full Name & Fleet Unit Code', kind: 'short_text', required: true },
      {
        title: 'Trailer Type',
        kind: 'radio',
        required: true,
        options: ['20ft Skeletal Chassis', '40ft Skeletal Chassis', 'Flatbed Trailer'],
      },
      {
        title: 'Twist Locks, Brakes, Lights & Tires Verified?',
        kind: 'radio',
        required: true,
        options: ['Pass — Ready for Gate-Out', 'Issue Reported — Maintenance Required'],
      },
      { title: 'Odometer & Inspection Notes', kind: 'paragraph', required: false },
    ],
  },
  {
    label: 'UAE–Oman Customs Clearance',
    title: 'GMG Cross-Border — UAE to Oman Customs Document Intake',
    category: 'Customs Clearance',
    description:
      'Collect Bill of Lading, Delivery Order, and consignee details for UAE–Oman border crossing.',
    questions: [
      { title: 'Booking Reference & Container Number', kind: 'short_text', required: true },
      {
        title: 'Oman Destination Port (Port-Yard Drop-Off Only)',
        kind: 'dropdown',
        required: true,
        options: ['Sohar Port', 'Muscat Port', 'Salalah Port', 'Duqm Port'],
      },
      { title: 'Bayan / Delivery Order Reference', kind: 'short_text', required: true },
      { title: 'Cargo Description & HS Code Notes', kind: 'paragraph', required: false },
    ],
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

export function FormsWorkspace({
  embedded = false,
  onOpenSettings,
}: {
  embedded?: boolean;
  onOpenSettings?: () => void;
}) {
  const { token: portalToken } = useAuth();
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getFormsAccessToken());
  const [token, setToken] = useState<string | null>(() => getFormsAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [driveForms, setDriveForms] = useState<DriveFormSummary[]>([]);
  const [pinnedForms, setPinnedForms] = useState<PinnedFormWorkspace[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [manualFormId, setManualFormId] = useState('');
  const [loadingDrive, setLoadingDrive] = useState(false);

  const [selectedForm, setSelectedForm] = useState<GoogleFormDocument | null>(null);
  const [responses, setResponses] = useState<GoogleFormResponseRecord[]>([]);
  const [loadingForm, setLoadingForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'questions' | 'responses'>('questions');

  // Create form modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newFormTitle, setNewFormTitle] = useState('');
  const [newFormDescription, setNewFormDescription] = useState('');
  const [newFormCategory, setNewFormCategory] = useState<FormCategory>('Container Quote Intake');
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(0);

  // Edit info & add question state
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [newQTitle, setNewQTitle] = useState('');
  const [newQKind, setNewQKind] = useState<'short_text' | 'paragraph' | 'radio' | 'dropdown'>('short_text');
  const [newQRequired, setNewQRequired] = useState(true);
  const [newQOptions, setNewQOptions] = useState('20ft Container, 40ft Container');

  const [pinCategory, setPinCategory] = useState<FormCategory>('Container Quote Intake');
  const [pendingMutation, setPendingMutation] = useState<PendingFormMutation | null>(null);
  const [mutating, setMutating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [googleConfig, setGoogleConfig] = useState<ResolvedGoogleClientConfig | null>(null);

  const serverAuthHeaders = useMemo(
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
    const unsubAuth = initFormsAuth(
      (_user, activeToken) => {
        setToken(activeToken);
        setNeedsAuth(false);
      },
      () => {
        if (!getFormsAccessToken()) {
          setToken(null);
          setNeedsAuth(true);
          setDriveForms([]);
          setSelectedForm(null);
          setResponses([]);
        }
      }
    );
    return () => unsubAuth();
  }, []);

  const refreshServerPins = useCallback(async () => {
    const rows = await loadPinnedFormsFromServer(serverAuthHeaders);
    setPinnedForms((prev) => (auth.currentUser && prev.length > 0 ? prev : rows));
  }, [serverAuthHeaders]);

  useEffect(() => {
    if (needsAuth || !token) {
      setPinnedForms([]);
      return;
    }
    void refreshServerPins();
    if (!auth.currentUser) {
      return;
    }
    void ensureFirestoreUserProfile().catch((err) => {
      console.error('Firestore profile sync:', err);
    });
    const unsubPinned = subscribePinnedForms(
      (items) => setPinnedForms(items),
      (err) => setError(err.message)
    );
    return () => unsubPinned();
  }, [needsAuth, token, refreshServerPins]);

  const loadDriveFormsList = useCallback(async (activeToken: string, queryText = '') => {
    setLoadingDrive(true);
    setError(null);
    try {
      const files = await listDriveForms(activeToken, queryText);
      setDriveForms(files);
    } catch (err: any) {
      if (err instanceof FormsAuthExpiredError) {
        clearFormsAccessToken();
        setToken(null);
        setNeedsAuth(true);
      }
      setError(err?.message || 'Unable to load Google Forms from Drive.');
    } finally {
      setLoadingDrive(false);
    }
  }, []);

  const openGoogleForm = useCallback(async (activeToken: string, formId: string) => {
    setLoadingForm(true);
    setError(null);
    try {
      const [formDoc, formResponses] = await Promise.all([
        getGoogleForm(activeToken, formId),
        listGoogleFormResponses(activeToken, formId),
      ]);
      setSelectedForm(formDoc);
      setEditTitle(formDoc.info?.title || '');
      setEditDescription(formDoc.info?.description || '');
      setResponses(formResponses);
    } catch (err: any) {
      if (err instanceof FormsAuthExpiredError) {
        clearFormsAccessToken();
        setToken(null);
        setNeedsAuth(true);
      }
      setError(err?.message || 'Unable to load Google Form details.');
    } finally {
      setLoadingForm(false);
    }
  }, []);

  useEffect(() => {
    if (token && !needsAuth) {
      void loadDriveFormsList(token, '');
    }
  }, [token, needsAuth, loadDriveFormsList]);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setError(null);
    try {
      const result = await formsGoogleSignIn();
      setToken(result.accessToken);
      setNeedsAuth(false);
      await ensureFirestoreUserProfile().catch(() => null);
      flashNotice(`Connected Google Forms & Drive (${result.user.email || 'Authorized'}).`);
    } catch (err: any) {
      setError(err || new Error('Google Sign-In failed.'));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    try {
      await formsLogout();
    } catch {
      clearFormsAccessToken();
    }
    setToken(null);
    setNeedsAuth(true);
    setDriveForms([]);
    setSelectedForm(null);
    setResponses([]);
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
      if (err instanceof FormsAuthExpiredError) {
        clearFormsAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setPendingMutation(null);
      }
      setError(err?.message || 'Operation failed.');
    } finally {
      setMutating(false);
    }
  };

  const questionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of selectedForm?.items || []) {
      const qId = item.questionItem?.question?.questionId;
      if (qId) {
        map.set(qId, item.title || 'Question');
      }
    }
    return map;
  }, [selectedForm]);

  const openCreateModalWithPreset = (idx: number) => {
    setSelectedPresetIdx(idx);
    const preset = LOGISTICS_FORM_PRESETS[idx];
    if (preset) {
      setNewFormTitle(preset.title);
      setNewFormDescription(preset.description);
      setNewFormCategory(preset.category);
    } else {
      setNewFormTitle('GMG Transport — Custom Dispatch Form');
      setNewFormDescription('');
      setNewFormCategory('Container Quote Intake');
    }
    setCreateOpen(true);
  };

  const requestCreateForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const cleanTitle = newFormTitle.trim();
    if (!cleanTitle) {
      setError('Please enter a form title.');
      return;
    }
    const preset = selectedPresetIdx >= 0 ? LOGISTICS_FORM_PRESETS[selectedPresetIdx] : null;
    setPendingMutation({
      title: 'Create New Google Form?',
      description: `Create "${cleanTitle}" in your Google Drive${
        preset ? ` with ${preset.questions.length} pre-built logistics fields` : ''
      } and pin it to your Firestore workspace?`,
      confirmLabel: 'Confirm & Create Form',
      tone: 'primary',
      execute: async () => {
        const created = await createGoogleForm(token, {
          title: cleanTitle,
          description: newFormDescription,
          presetQuestions: preset?.questions,
        });
        await pinFormToFirestore({
          formId: created.formId,
          title: created.info?.title || cleanTitle,
          category: newFormCategory,
          responderUri: created.responderUri,
          authHeaders: serverAuthHeaders,
        });
        await refreshServerPins();
        setCreateOpen(false);
        flashNotice(`Created "${created.info?.title || cleanTitle}" and saved to workspace.`);
        await loadDriveFormsList(token, driveSearch);
        await openGoogleForm(token, created.formId);
      },
    });
  };

  const requestUpdateFormInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedForm) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      setError('Form title is required.');
      return;
    }
    setPendingMutation({
      title: 'Update Google Form Details?',
      description: `Update the title and description of Google Form "${selectedForm.info?.title || selectedForm.formId}"?`,
      confirmLabel: 'Confirm & Update Form',
      tone: 'primary',
      execute: async () => {
        const updated = await updateGoogleFormInfo(token, selectedForm.formId, {
          title: cleanTitle,
          description: editDescription,
        });
        setSelectedForm(updated);
        flashNotice('Google Form title and description updated.');
        await loadDriveFormsList(token, driveSearch);
      },
    });
  };

  const requestAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedForm) return;
    const cleanQ = newQTitle.trim();
    if (!cleanQ) {
      setError('Question prompt is required.');
      return;
    }
    const parsedOptions =
      newQKind === 'radio' || newQKind === 'dropdown'
        ? newQOptions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    if ((newQKind === 'radio' || newQKind === 'dropdown') && (!parsedOptions || parsedOptions.length === 0)) {
      setError('Enter comma-separated choices for Radio or Dropdown questions.');
      return;
    }

    setPendingMutation({
      title: 'Add Question to Google Form?',
      description: `Append question "${cleanQ}" to "${selectedForm.info?.title || selectedForm.formId}"?`,
      confirmLabel: 'Confirm & Add Question',
      tone: 'primary',
      execute: async () => {
        const updated = await addGoogleFormQuestion(
          token,
          selectedForm.formId,
          {
            title: cleanQ,
            kind: newQKind,
            required: newQRequired,
            options: parsedOptions,
          },
          selectedForm.items?.length || 0
        );
        setSelectedForm(updated);
        setNewQTitle('');
        flashNotice('Question added to Google Form.');
      },
    });
  };

  const requestPinToFirestore = () => {
    if (!selectedForm) return;
    const formTitle = selectedForm.info?.title || 'Untitled Google Form';
    setPendingMutation({
      title: 'Pin Form to Firestore Workspace?',
      description: `Save "${formTitle}" under category "${pinCategory}" in Cloud Firestore for your account?`,
      confirmLabel: 'Confirm & Save to Firestore',
      tone: 'primary',
      execute: async () => {
        await pinFormToFirestore({
          formId: selectedForm.formId,
          title: formTitle,
          category: pinCategory,
          responderUri: selectedForm.responderUri,
          authHeaders: serverAuthHeaders,
        });
        await refreshServerPins();
        flashNotice(`Pinned "${formTitle}" to workspace.`);
      },
    });
  };

  const requestArchivePinned = (record: PinnedFormWorkspace) => {
    setPendingMutation({
      title: 'Archive Saved Form?',
      description: `Mark "${record.title}" as archived in workspace?`,
      confirmLabel: 'Confirm Archive',
      tone: 'warning',
      execute: async () => {
        await archivePinnedFormInFirestore(record.id, serverAuthHeaders);
        await refreshServerPins();
        flashNotice(`Archived "${record.title}".`);
      },
    });
  };

  const requestDeletePinned = (record: PinnedFormWorkspace) => {
    setPendingMutation({
      title: 'Remove Saved Form from Workspace?',
      description: `Remove "${record.title}" from your saved forms list? (Your original Google Form in Google Drive is not deleted.)`,
      confirmLabel: 'Remove from Workspace',
      tone: 'danger',
      execute: async () => {
        await deletePinnedFormFromFirestore(record.id, serverAuthHeaders);
        await refreshServerPins();
        flashNotice(`Removed "${record.title}" from workspace.`);
      },
    });
  };

  const exportResponsesCsv = () => {
    if (!selectedForm || responses.length === 0) return;
    const qIds = Array.from(questionMap.keys());
    const headers = ['Response ID', 'Submitted At', 'Respondent Email', ...qIds.map((id) => questionMap.get(id) || id)];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;

    const rows = responses.map((resp) => {
      const base = [
        resp.responseId,
        resp.lastSubmittedTime || resp.createTime || '',
        resp.respondentEmail || '',
      ];
      const answers = qIds.map((qid) => {
        const list = resp.answers?.[qid]?.textAnswers?.answers || [];
        return list.map((a) => a.value || '').join('; ');
      });
      return [...base, ...answers].map(escapeCsv).join(',');
    });

    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gmg-form-${selectedForm.formId}-responses.csv`;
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
            <ClipboardList className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#D6A83E]">
              GMG Dispatch · Google Forms &amp; Cloud Firestore
            </p>
            <h2 className="font-display font-bold text-xl text-[#10243A]">
              Connect Google Forms &amp; Firebase Workspace
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to browse your Google Forms, build 20ft/40ft logistics intake forms,
              review customer/driver responses, and persist pinned dispatch forms in Cloud Firestore.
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
            <li>Pinned forms in Cloud Firestore are isolated to your verified account.</li>
            <li>Creating forms, editing questions, and pinning/removing records require explicit confirmation.</li>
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

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-base text-[#10243A]">
                {embedded ? 'Google Forms & Firestore Dispatch' : 'GMG Google Forms Workspace'}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                Connected
              </span>
            </div>
            <p className="text-xs text-slate-500 font-mono">
              {getFormsUser()?.email || auth.currentUser?.email || 'Authorized Google Account'} ·{' '}
              {pinnedForms.length} pinned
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
            New Logistics Form
          </button>
          <button
            type="button"
            disabled={loadingDrive}
            onClick={() => void loadDriveFormsList(token, driveSearch)}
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
        {/* Left Sidebar: Firestore Pinned + Drive Forms */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Pinned in Cloud Firestore */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
                <BookmarkCheck className="w-4 h-4 text-[#D6A83E]" />
                Pinned in Cloud Firestore ({pinnedForms.length})
              </p>
            </div>
            {pinnedForms.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No forms pinned yet. Open any Google Form and click "Pin to Firestore" or create a new
                logistics form.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {pinnedForms.map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                      selectedForm?.formId === item.formId
                        ? 'border-[#D6A83E] bg-[#D6A83E]/5'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void openGoogleForm(token, item.formId)}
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
                      {isValidGoogleFormResponderUri(item.responderUri) && (
                        <a
                          href={item.responderUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10243A] hover:underline"
                        >
                          Open Form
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

          {/* Google Drive Forms Browser + Load by ID */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
            <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
              <FolderSearch className="w-4 h-4 text-[#10243A]" />
              Google Drive Forms ({driveForms.length})
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadDriveFormsList(token, driveSearch);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                placeholder="Filter Drive forms by name..."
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
              {driveForms.length === 0 && !loadingDrive ? (
                <p className="p-4 text-[11px] text-slate-500 text-center">
                  No Google Forms found in Drive yet. Click "New Logistics Form" to create one.
                </p>
              ) : (
                driveForms.map((df) => (
                  <button
                    key={df.id}
                    type="button"
                    onClick={() => void openGoogleForm(token, df.id)}
                    className={`w-full text-left p-2.5 text-xs hover:bg-slate-50 cursor-pointer ${
                      selectedForm?.formId === df.id ? 'bg-[#10243A]/5 font-semibold' : ''
                    }`}
                  >
                    <p className="text-[#10243A] truncate">{df.name}</p>
                    <p className="text-[10px] font-mono text-slate-400 truncate">{df.id}</p>
                  </button>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualFormId.trim()) {
                  void openGoogleForm(token, manualFormId.trim());
                }
              }}
              className="pt-2 border-t border-slate-200 space-y-1.5"
            >
              <label className="text-[11px] font-semibold text-slate-600 block">
                Or Load Directly by Google Form ID
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={manualFormId}
                  onChange={(e) => setManualFormId(e.target.value)}
                  placeholder="Paste Form ID..."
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

        {/* Right Panel: Selected Form Builder & Responses */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 shadow-sm min-h-[480px] flex flex-col">
          {loadingForm ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              Loading Google Form schema and responses...
            </div>
          ) : !selectedForm ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
              <FileSpreadsheet className="w-9 h-9 text-slate-300" />
              <h3 className="font-display font-bold text-base text-[#10243A]">
                Select or Create a Google Form
              </h3>
              <p className="text-xs text-slate-500 max-w-md">
                Choose a form from Google Drive or your Firestore Pinned list, or launch one of our
                pre-built GMG Transport logistics templates.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {LOGISTICS_FORM_PRESETS.map((preset, idx) => (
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
              {/* Header & Pin Action */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-[11px] font-mono text-slate-400">Form ID: {selectedForm.formId}</p>
                  <h3 className="font-display font-bold text-lg text-[#10243A]">
                    {selectedForm.info?.title || 'Untitled Google Form'}
                  </h3>
                  {selectedForm.info?.description && (
                    <p className="text-xs text-slate-600 mt-1">{selectedForm.info.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={pinCategory}
                    onChange={(e) => setPinCategory(e.target.value as FormCategory)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-md text-xs"
                  >
                    {FORM_CATEGORIES.map((cat) => (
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
                  {selectedForm.responderUri &&
                    isValidGoogleFormResponderUri(selectedForm.responderUri) && (
                      <a
                        href={selectedForm.responderUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50"
                      >
                        Share / Fill Form
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                </div>
              </div>

              {/* Sub-Tabs */}
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('questions')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    activeTab === 'questions'
                      ? 'bg-[#10243A] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Structure &amp; Questions ({selectedForm.items?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('responses')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    activeTab === 'responses'
                      ? 'bg-[#10243A] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Responses ({responses.length})
                </button>
              </div>

              {activeTab === 'questions' ? (
                <div className="space-y-5">
                  {/* Update Form Info */}
                  <form
                    onSubmit={requestUpdateFormInfo}
                    className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
                  >
                    <p className="font-bold text-[#10243A]">Form Title &amp; Description</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Form title"
                        className="px-3 py-2 bg-white border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description shown to respondents"
                        className="px-3 py-2 bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-[#10243A] text-white font-semibold rounded-md cursor-pointer"
                    >
                      Save Form Header
                    </button>
                  </form>

                  {/* Question List */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#10243A]">Form Questions</p>
                    {(selectedForm.items || []).length === 0 ? (
                      <p className="text-xs text-slate-500">No questions added yet.</p>
                    ) : (
                      (selectedForm.items || []).map((item, idx) => (
                        <div
                          key={item.itemId || idx}
                          className="p-3 rounded-lg border border-slate-200 bg-white space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#10243A]">
                              {idx + 1}. {item.title || 'Untitled Question'}
                            </span>
                            {item.questionItem?.question?.required && (
                              <span className="px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[10px] font-semibold">
                                Required
                              </span>
                            )}
                          </div>
                          {item.questionItem?.question?.choiceQuestion?.options && (
                            <p className="text-[11px] text-slate-500">
                              Options:{' '}
                              {item.questionItem.question.choiceQuestion.options
                                .map((o) => o.value)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add New Question */}
                  <form
                    onSubmit={requestAddQuestion}
                    className="border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
                  >
                    <p className="font-bold text-[#10243A] flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-[#D6A83E]" />
                      Add Question to Form
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        value={newQTitle}
                        onChange={(e) => setNewQTitle(e.target.value)}
                        placeholder="Question text (e.g., Container Number)"
                        className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-md"
                      />
                      <select
                        value={newQKind}
                        onChange={(e) => setNewQKind(e.target.value as any)}
                        className="px-3 py-2 border border-slate-300 rounded-md"
                      >
                        <option value="short_text">Short Text</option>
                        <option value="paragraph">Paragraph</option>
                        <option value="radio">Multiple Choice (Radio)</option>
                        <option value="dropdown">Dropdown</option>
                      </select>
                    </div>
                    {(newQKind === 'radio' || newQKind === 'dropdown') && (
                      <input
                        type="text"
                        value={newQOptions}
                        onChange={(e) => setNewQOptions(e.target.value)}
                        placeholder="Comma-separated options (e.g., 20ft, 40ft)"
                        className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newQRequired}
                          onChange={(e) => setNewQRequired(e.target.checked)}
                        />
                        Required question
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#D6A83E] text-[#10243A] font-bold rounded-md hover:bg-[#e3b74d] cursor-pointer"
                      >
                        Add Question
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-600">
                      Showing {responses.length} submitted response(s).
                    </p>
                    {responses.length > 0 && (
                      <button
                        type="button"
                        onClick={exportResponsesCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                    )}
                  </div>

                  {responses.length === 0 ? (
                    <div className="p-8 text-center border border-dashed border-slate-300 rounded-lg text-xs text-slate-500">
                      No responses submitted for this form yet.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[420px] overflow-y-auto">
                      {responses.map((resp) => (
                        <div
                          key={resp.responseId}
                          className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                            <span className="font-mono font-semibold text-[#10243A]">
                              #{resp.responseId.slice(0, 14)}
                              {resp.respondentEmail ? ` · ${resp.respondentEmail}` : ''}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {resp.lastSubmittedTime
                                ? new Date(resp.lastSubmittedTime).toLocaleString()
                                : ''}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {Object.entries(resp.answers || {}).map(([qId, ans]) => (
                              <div key={qId} className="bg-white border border-slate-200 rounded p-2">
                                <p className="text-[11px] font-semibold text-slate-500">
                                  {questionMap.get(qId) || qId}
                                </p>
                                <p className="text-xs text-[#10243A] mt-0.5">
                                  {(ans.textAnswers?.answers || [])
                                    .map((a) => a.value || '')
                                    .join(', ') || '—'}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Create Form Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
                  Google Forms + Firestore
                </p>
                <h3 className="font-display font-bold text-lg text-[#10243A]">
                  Create New Logistics Form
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
              {LOGISTICS_FORM_PRESETS.map((preset, idx) => (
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
                Blank Form
              </button>
            </div>

            <form onSubmit={requestCreateForm} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Form Title *</label>
                <input
                  type="text"
                  required
                  value={newFormTitle}
                  onChange={(e) => setNewFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Workspace Category *
                </label>
                <select
                  value={newFormCategory}
                  onChange={(e) => setNewFormCategory(e.target.value as FormCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                >
                  {FORM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={newFormDescription}
                  onChange={(e) => setNewFormDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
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
                  Create &amp; Pin Form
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
