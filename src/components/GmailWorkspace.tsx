import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Bot,
  Calculator,
  CheckCircle2,
  FileEdit,
  Inbox,
  Languages,
  Loader2,
  LogOut,
  Mail,
  MailOpen,
  Paperclip,
  Pause,
  Play,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  RATE_CARD_2026,
  RATE_CARD_TERMS_2026,
  analyzeRateInquiryEmail,
  formatToolChargesNote,
} from '../config/rateCard2026';
import { extractEmailAddress } from '../lib/autoReplyGuard';
import { fetchJsonWithRetry } from '../lib/http';
import {
  clearGmailAccessToken,
  createGmailDraft,
  deleteGmailMessagePermanently,
  getGmailAccessToken,
  getGmailProfile,
  getGmailThreadMessageHeaders,
  GmailAuthExpiredError,
  gmailGoogleSignIn,
  gmailLogout,
  initGmailAuth,
  listGmailLabels,
  listGmailMessages,
  modifyGmailMessageLabels,
  sendGmailMessage,
  trashGmailMessage,
  type GmailLabel,
  type GmailMessageItem,
  type GmailProfile,
} from '../lib/gmail';

interface PendingMutation {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'primary' | 'warning' | 'danger';
  execute: () => Promise<void>;
}

const SYSTEM_FOLDERS: Array<{ id: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'INBOX', label: 'Inbox', icon: Inbox },
  { id: 'STARRED', label: 'Starred', icon: Star },
  { id: 'SENT', label: 'Sent', icon: Send },
  { id: 'DRAFT', label: 'Drafts', icon: FileEdit },
  { id: 'TRASH', label: 'Trash', icon: Trash2 },
  { id: 'ALL', label: 'All Mail', icon: Archive },
];

const DISPATCH_TEMPLATES = [
  {
    label: '20ft / 40ft Quote Follow-Up',
    subject: 'GMG Transport LLC — Container Haulage Quotation (20ft / 40ft)',
    body: `Dear Logistics Partner,\n\nThank you for your container transport enquiry with GMG Transport LLC.\n\nPlease confirm your container size (20ft or 40ft), pickup port/terminal (e.g., Jebel Ali, Khalifa Port, Khorfakkan), delivery Emirate or Oman destination, and preferred gate-out slot so our dispatch desk can lock in your prime mover and skeletal chassis.\n\nBest regards,\nGMG Transport LLC Dispatch Desk\nUnited Arab Emirates`,
  },
  {
    label: 'Jebel Ali Gate-Out Dispatch',
    subject: 'Dispatch Confirmation — Container Pickup & Prime Mover Assigned',
    body: `Dear Customer,\n\nYour container movement has been scheduled with GMG Transport LLC.\n\n- Container Size: [20ft / 40ft]\n- Pickup Terminal: [Jebel Ali T1/T2/T3/T4]\n- Delivery Location: [Destination]\n- Customs / DO Status: Verified\n\nLive dispatch updates will be shared upon gate-out and final POD upload.\n\nBest regards,\nGMG Transport LLC Operations`,
  },
  {
    label: 'Oman Port-Yard Drop-Off Reply',
    subject: 'GMG Transport LLC — UAE–Oman Port-Yard Container Drop-Off Scope & Docs',
    body: `Dear Customer,\n\nThank you for your inquiry with GMG Transport LLC (Dubai, UAE — operating 10 trucks and 15 trailers).\n\nPlease note our operational scope for cross-border shipments into Oman (including Muscat Port, Salalah Port, Sohar Port, and Duqm Port):\n- Our trucks cross the UAE border and are permitted to enter the destination Oman port yard only to ground (drop off) the container, then return to the UAE.\n- We do not have permission for full inland transport operations in Oman and do not pick up or deliver cargo beyond the port yard.\n\nTo proceed with a port-yard drop-off, please reply with:\n1. Commercial Invoice & Packing List\n2. Delivery Order (DO) & Bill of Lading\n3. Consignee Import Code / Customs Bayan Reference\n\nBest regards,\nGMG Transport LLC Dispatch Desk\nDubai, United Arab Emirates`,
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

export function GmailWorkspace({ embedded = false }: { embedded?: boolean }) {
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getGmailAccessToken());
  const [token, setToken] = useState<string | null>(() => getGmailAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [activeFolder, setActiveFolder] = useState<string>('INBOX');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  const [messages, setMessages] = useState<GmailMessageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadingMailbox, setLoadingMailbox] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [replyThreadId, setReplyThreadId] = useState<string | undefined>(undefined);
  const [replyInReplyTo, setReplyInReplyTo] = useState<string | undefined>(undefined);

  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [mutating, setMutating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rateDrawerOpen, setRateDrawerOpen] = useState(false);
  const [rateSearch, setRateSearch] = useState('');
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiDraftError, setAiDraftError] = useState<string | null>(null);

  // Inquiry Auto-Reply Automation state (in-memory only, gated by explicit user confirmation)
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [autoReplySweeping, setAutoReplySweeping] = useState(false);
  const [autoReplyDrawerOpen, setAutoReplyDrawerOpen] = useState(false);
  const [autoReplyStats, setAutoReplyStats] = useState({ sent: 0, skipped: 0, failed: 0 });
  const [lastSweepAt, setLastSweepAt] = useState<string | null>(null);
  const [autoReplyLogs, setAutoReplyLogs] = useState<
    Array<{
      id: string;
      timestamp: string;
      senderEmail: string;
      subject: string;
      status: 'sent' | 'skipped' | 'failed';
      detail: string;
    }>
  >([]);
  const sweepInFlightRef = useRef(false);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  useEffect(() => {
    const unsub = initGmailAuth(
      (_user, activeToken) => {
        setToken(activeToken);
        setNeedsAuth(false);
      },
      () => {
        if (!getGmailAccessToken()) {
          setToken(null);
          setNeedsAuth(true);
          setProfile(null);
          setMessages([]);
          setLabels([]);
        }
      }
    );
    return () => unsub();
  }, []);

  const loadMailbox = useCallback(
    async (activeToken: string, folder: string, query: string) => {
      setLoadingMailbox(true);
      setError(null);
      try {
        const [profileData, labelsData, messageList] = await Promise.all([
          getGmailProfile(activeToken),
          listGmailLabels(activeToken),
          listGmailMessages(activeToken, {
            labelId: folder,
            q: query,
            maxResults: 20,
          }),
        ]);
        setProfile(profileData);
        setLabels(labelsData);
        setMessages(messageList);
        setSelectedId((prev) =>
          prev && messageList.some((m) => m.id === prev) ? prev : messageList[0]?.id ?? null
        );
      } catch (err: any) {
        if (err instanceof GmailAuthExpiredError) {
          clearGmailAccessToken();
          setToken(null);
          setNeedsAuth(true);
        }
        setError(err?.message || 'Unable to load Gmail mailbox.');
      } finally {
        setLoadingMailbox(false);
      }
    },
    []
  );

  useEffect(() => {
    if (token && !needsAuth) {
      void loadMailbox(token, activeFolder, appliedQuery);
    }
  }, [token, needsAuth, activeFolder, appliedQuery, loadMailbox]);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setError(null);
    try {
      const result = await gmailGoogleSignIn();
      setToken(result.accessToken);
      setNeedsAuth(false);
      flashNotice(`Connected Gmail account: ${result.user.email || 'Authorized'}`);
    } catch (err: any) {
      setError(err?.message || 'Google Sign-In failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    setAutoReplyEnabled(false);
    try {
      await gmailLogout();
    } catch {
      clearGmailAccessToken();
    }
    setToken(null);
    setNeedsAuth(true);
    setProfile(null);
    setMessages([]);
    setLabels([]);
    setSelectedId(null);
    flashNotice('Disconnected Gmail session.');
  };

  const selectedMessage = useMemo(
    () => messages.find((m) => m.id === selectedId) || null,
    [messages, selectedId]
  );

  const customLabels = useMemo(
    () => labels.filter((l) => l.type === 'user').slice(0, 10),
    [labels]
  );

  const runConfirmedMutation = async () => {
    if (!pendingMutation) return;
    setMutating(true);
    setError(null);
    try {
      await pendingMutation.execute();
      setPendingMutation(null);
    } catch (err: any) {
      if (err instanceof GmailAuthExpiredError) {
        clearGmailAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setPendingMutation(null);
      }
      setError(err?.message || 'Gmail action could not be completed.');
    } finally {
      setMutating(false);
    }
  };

  const selectedRateAnalysis = useMemo(() => {
    if (!selectedMessage) return null;
    return analyzeRateInquiryEmail({
      from: selectedMessage.from,
      subject: selectedMessage.subject,
      bodyText: selectedMessage.bodyText,
    });
  }, [selectedMessage]);

  const filteredRateCard = useMemo(() => {
    const q = rateSearch.trim().toLowerCase();
    if (!q) return RATE_CARD_2026;
    return RATE_CARD_2026.filter(
      (entry) =>
        entry.destination.toLowerCase().includes(q) ||
        entry.region.toLowerCase().includes(q) ||
        entry.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [rateSearch]);

  useEffect(() => {
    setAiDraftError(null);
  }, [selectedId]);

  const openRateReplyInComposer = (
    msg: GmailMessageItem,
    draft: { draftSubject: string; draftBody: string }
  ) => {
    setComposeTo(msg.from);
    setComposeSubject(draft.draftSubject);
    setComposeBody(draft.draftBody);
    setReplyThreadId(msg.threadId);
    setReplyInReplyTo(msg.messageIdHeader);
    setComposeOpen(true);
  };

  const handleGenerateAiRateDraft = async (msg: GmailMessageItem) => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setAiDrafting(true);
    setAiDraftError(null);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/rate-inquiry/ai-draft', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-gmail-access-token': token,
        },
        body: JSON.stringify({
          from: msg.from,
          subject: msg.subject,
          bodyText: msg.bodyText,
        }),
      });
      if (!res.ok) {
        throw new Error(data.error || 'AI draft generation failed.');
      }
      openRateReplyInComposer(msg, {
        draftSubject: data.draftSubject,
        draftBody: data.draftBody,
      });
      flashNotice(
        data.status === 'flagged_for_human_review'
          ? 'Flagged for human review — review hold reply loaded into composer.'
          : `Rate Card 2026 AI draft prepared (${data.detectedLanguage || 'matched language'}).`
      );
    } catch (err: any) {
      setAiDraftError(err?.message || 'Unable to generate multilingual AI draft.');
    } finally {
      setAiDrafting(false);
    }
  };

  const openReply = (msg: GmailMessageItem) => {
    setComposeTo(msg.from);
    setComposeSubject(msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`);
    setComposeBody(`\n\n--- On ${msg.date || 'previous message'}, ${msg.from} wrote ---\n${msg.bodyText.slice(0, 800)}`);
    setReplyThreadId(msg.threadId);
    setReplyInReplyTo(msg.messageIdHeader);
    setComposeOpen(true);
  };

  const openBlankCompose = () => {
    setComposeTo('');
    setComposeSubject('');
    setComposeBody('');
    setReplyThreadId(undefined);
    setReplyInReplyTo(undefined);
    setComposeOpen(true);
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    const cleanTo = composeTo.trim();
    const cleanSubject = composeSubject.trim();
    const cleanBody = composeBody.trim();
    if (!cleanTo || !cleanSubject || !cleanBody) {
      setError('Please provide recipient email, subject, and message body.');
      return;
    }

    setPendingMutation({
      title: 'Send Email via Gmail?',
      description: `Send "${cleanSubject}" to ${cleanTo} from ${profile?.emailAddress || 'your connected Gmail account'}?`,
      confirmLabel: 'Confirm & Send Email',
      tone: 'primary',
      execute: async () => {
        await sendGmailMessage(token, {
          to: cleanTo,
          subject: cleanSubject,
          body: cleanBody,
          threadId: replyThreadId,
          inReplyTo: replyInReplyTo,
        });
        setComposeOpen(false);
        setComposeTo('');
        setComposeSubject('');
        setComposeBody('');
        setReplyThreadId(undefined);
        setReplyInReplyTo(undefined);
        flashNotice(`Email sent to ${cleanTo}.`);
        await loadMailbox(token, activeFolder, appliedQuery);
      },
    });
  };

  const requestSaveDraft = () => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    const cleanTo = composeTo.trim();
    const cleanSubject = composeSubject.trim() || '(No Subject)';
    const cleanBody = composeBody;

    setPendingMutation({
      title: 'Save Email Draft to Gmail?',
      description: `Create a new draft titled "${cleanSubject}"${cleanTo ? ` addressed to ${cleanTo}` : ''} in your Gmail Drafts folder?`,
      confirmLabel: 'Confirm & Save Draft',
      tone: 'primary',
      execute: async () => {
        await createGmailDraft(token, {
          to: cleanTo,
          subject: cleanSubject,
          body: cleanBody,
        });
        setComposeOpen(false);
        flashNotice('Draft saved to Gmail.');
        await loadMailbox(token, activeFolder, appliedQuery);
      },
    });
  };

  const requestToggleRead = (msg: GmailMessageItem) => {
    if (!token) return;
    const markingRead = msg.isUnread;
    setPendingMutation({
      title: markingRead ? 'Mark Email as Read?' : 'Mark Email as Unread?',
      description: `${markingRead ? 'Remove the UNREAD label from' : 'Add the UNREAD label to'} "${msg.subject}" from ${msg.from}?`,
      confirmLabel: markingRead ? 'Confirm Mark Read' : 'Confirm Mark Unread',
      tone: 'primary',
      execute: async () => {
        const updated = await modifyGmailMessageLabels(
          token,
          msg.id,
          markingRead ? [] : ['UNREAD'],
          markingRead ? ['UNREAD'] : []
        );
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        flashNotice(markingRead ? 'Marked as read.' : 'Marked as unread.');
      },
    });
  };

  const requestToggleStar = (msg: GmailMessageItem) => {
    if (!token) return;
    const addingStar = !msg.isStarred;
    setPendingMutation({
      title: addingStar ? 'Star Email in Gmail?' : 'Remove Star from Email?',
      description: `${addingStar ? 'Add the STARRED label to' : 'Remove the STARRED label from'} "${msg.subject}"?`,
      confirmLabel: addingStar ? 'Confirm Star' : 'Confirm Unstar',
      tone: 'primary',
      execute: async () => {
        const updated = await modifyGmailMessageLabels(
          token,
          msg.id,
          addingStar ? ['STARRED'] : [],
          addingStar ? [] : ['STARRED']
        );
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        flashNotice(addingStar ? 'Star added.' : 'Star removed.');
      },
    });
  };

  const requestTrashMessage = (msg: GmailMessageItem) => {
    if (!token) return;
    setPendingMutation({
      title: 'Move Email to Trash?',
      description: `Move "${msg.subject}" from ${msg.from} to your Gmail Trash?`,
      confirmLabel: 'Move to Trash',
      tone: 'warning',
      execute: async () => {
        await trashGmailMessage(token, msg.id);
        flashNotice('Message moved to Trash.');
        await loadMailbox(token, activeFolder, appliedQuery);
      },
    });
  };

  const requestPermanentDelete = (msg: GmailMessageItem) => {
    if (!token) return;
    setPendingMutation({
      title: 'Permanently Delete Email?',
      description: `Permanently delete "${msg.subject}" from ${msg.from}? This action cannot be undone and bypasses Trash.`,
      confirmLabel: 'Delete Forever',
      tone: 'danger',
      execute: async () => {
        await deleteGmailMessagePermanently(token, msg.id);
        flashNotice('Message permanently deleted from Gmail.');
        await loadMailbox(token, activeFolder, appliedQuery);
      },
    });
  };

  const runGmailAutoReplySweep = useCallback(
    async (activeToken: string, activeMailboxEmail?: string) => {
      if (sweepInFlightRef.current) return;
      sweepInFlightRef.current = true;
      setAutoReplySweeping(true);

      const appendLogs = (
        entries: Array<{
          id: string;
          timestamp: string;
          senderEmail: string;
          subject: string;
          status: 'sent' | 'skipped' | 'failed';
          detail: string;
        }>
      ) => {
        if (entries.length === 0) return;
        setAutoReplyLogs((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const merged = [...entries.filter((e) => !seen.has(e.id)), ...prev];
          return merged.slice(0, 40);
        });
      };

      try {
        const ownMailbox = extractEmailAddress(activeMailboxEmail || profile?.emailAddress || '');
        const inboxMessages = await listGmailMessages(activeToken, {
          labelId: 'INBOX',
          maxResults: 15,
        });

        if (inboxMessages.length === 0) {
          setLastSweepAt(new Date().toLocaleTimeString());
          return;
        }

        const { res: prepRes, data: prepData } = await fetchJsonWithRetry(
          '/api/gmail/auto-reply/prepare',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-gmail-access-token': activeToken,
            },
            body: JSON.stringify({
              mailboxEmail: ownMailbox,
              messages: inboxMessages.map((m) => ({
                id: m.id,
                threadId: m.threadId,
                from: m.from,
                replyTo: m.replyTo,
                subject: m.subject,
                snippet: m.snippet,
                bodyText: m.bodyText,
                messageIdHeader: m.messageIdHeader,
                autoSubmitted: m.autoSubmitted,
                precedence: m.precedence,
                xAutoreply: m.xAutoreply,
                xAutorespond: m.xAutorespond,
                xAutoResponseSuppress: m.xAutoResponseSuppress,
                listId: m.listId,
                listUnsubscribe: m.listUnsubscribe,
                returnPath: m.returnPath,
              })),
            }),
          }
        );

        if (!prepRes.ok) {
          throw new Error(prepData?.error || 'Unable to evaluate inbox messages for auto-reply.');
        }

        const skippedList = Array.isArray(prepData?.skipped) ? prepData.skipped : [];
        const approvedList = Array.isArray(prepData?.approved) ? prepData.approved : [];
        const nowIso = new Date().toLocaleTimeString();

        const batchLogs: Array<{
          id: string;
          timestamp: string;
          senderEmail: string;
          subject: string;
          status: 'sent' | 'skipped' | 'failed';
          detail: string;
        }> = [];

        let sentCount = 0;
        let skippedCount = skippedList.length;
        let failedCount = 0;

        for (const sk of skippedList) {
          batchLogs.push({
            id: `skip-${sk.messageId}`,
            timestamp: nowIso,
            senderEmail: sk.senderEmail || 'unknown',
            subject: sk.reason || 'skipped',
            status: 'skipped',
            detail: sk.detail || 'Skipped automated or already-replied message.',
          });
        }

        for (const item of approvedList) {
          let threadAlreadyReplied = false;
          if (item.threadId) {
            try {
              const threadMsgs = await getGmailThreadMessageHeaders(activeToken, item.threadId);
              threadAlreadyReplied = threadMsgs.some((tm) => {
                const fromEmail = extractEmailAddress(tm.from);
                const isOwnSent =
                  (ownMailbox && fromEmail === ownMailbox) || tm.labelIds.includes('SENT');
                const isAutoHeader =
                  Boolean(tm.autoSubmitted) && tm.autoSubmitted.toLowerCase() !== 'no';
                const isThankYouSubject = tm.subject
                  .toLowerCase()
                  .includes('we have received your enquiry');
                return (
                  tm.id !== item.messageId &&
                  (isOwnSent || isAutoHeader || isThankYouSubject)
                );
              });
            } catch {
              // Proceed using server-side dedupe lock if metadata fetch fails transiently
            }
          }

          if (threadAlreadyReplied) {
            skippedCount += 1;
            await fetchJsonWithRetry('/api/gmail/auto-reply/complete', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-gmail-access-token': activeToken,
              },
              body: JSON.stringify({
                dedupeKeys: item.dedupeKeys,
                status: 'skipped',
                skipReason: 'already_replied_in_thread',
              }),
            }).catch(() => null);

            batchLogs.push({
              id: `skip-thread-${item.messageId}`,
              timestamp: nowIso,
              senderEmail: item.to,
              subject: item.originalSubject,
              status: 'skipped',
              detail: 'Skipped: existing reply or auto-response detected in Gmail thread.',
            });
            continue;
          }

          try {
            await sendGmailMessage(activeToken, {
              to: item.to,
              subject: item.subject,
              body: item.text,
              html: item.html,
              threadId: item.threadId,
              inReplyTo: item.messageIdHeader,
              autoReplyHeaders: true,
            });

            await fetchJsonWithRetry('/api/gmail/auto-reply/complete', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-gmail-access-token': activeToken,
              },
              body: JSON.stringify({
                dedupeKeys: item.dedupeKeys,
                status: 'sent',
                to: item.to,
                recipientName: item.recipientName,
                originalSubject: item.originalSubject,
                bodyPreview: item.bodyPreview,
              }),
            });

            sentCount += 1;
            batchLogs.push({
              id: `sent-${item.messageId}`,
              timestamp: nowIso,
              senderEmail: item.to,
              subject: item.originalSubject,
              status: 'sent',
              detail: `Sent exact enquiry confirmation to ${item.to}`,
            });
          } catch (sendErr: any) {
            failedCount += 1;
            await fetchJsonWithRetry('/api/gmail/auto-reply/complete', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-gmail-access-token': activeToken,
              },
              body: JSON.stringify({
                dedupeKeys: item.dedupeKeys,
                status: 'failed',
                releaseLock: true,
                skipReason: sendErr?.message || 'Gmail send error',
              }),
            }).catch(() => null);

            batchLogs.push({
              id: `fail-${item.messageId}-${Date.now()}`,
              timestamp: nowIso,
              senderEmail: item.to,
              subject: item.originalSubject,
              status: 'failed',
              detail: sendErr?.message || 'Failed to send Gmail auto-reply.',
            });

            if (sendErr instanceof GmailAuthExpiredError) {
              setAutoReplyEnabled(false);
              clearGmailAccessToken();
              setToken(null);
              setNeedsAuth(true);
              throw sendErr;
            }
          }
        }

        appendLogs(batchLogs);
        setAutoReplyStats((prev) => ({
          sent: prev.sent + sentCount,
          skipped: prev.skipped + skippedCount,
          failed: prev.failed + failedCount,
        }));
        setLastSweepAt(nowIso);

        if (sentCount > 0) {
          flashNotice(
            `Auto-reply sent ${sentCount} enquiry confirmation${sentCount > 1 ? 's' : ''} to external sender${sentCount > 1 ? 's' : ''}.`
          );
          await loadMailbox(activeToken, activeFolder, appliedQuery);
        }
      } catch (err: any) {
        if (err instanceof GmailAuthExpiredError) {
          setAutoReplyEnabled(false);
          clearGmailAccessToken();
          setToken(null);
          setNeedsAuth(true);
        }
        setError(err?.message || 'Auto-reply inbox sweep encountered an error.');
      } finally {
        setAutoReplySweeping(false);
        sweepInFlightRef.current = false;
      }
    },
    [activeFolder, appliedQuery, loadMailbox, profile?.emailAddress]
  );

  useEffect(() => {
    if (!autoReplyEnabled || !token || needsAuth) return;
    const interval = window.setInterval(() => {
      void runGmailAutoReplySweep(token, profile?.emailAddress);
    }, 30000);
    return () => window.clearInterval(interval);
  }, [autoReplyEnabled, token, needsAuth, profile?.emailAddress, runGmailAutoReplySweep]);

  const requestToggleAutoReply = () => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    if (autoReplyEnabled) {
      setAutoReplyEnabled(false);
      flashNotice('Gmail inquiry auto-reply automation paused.');
      return;
    }
    setPendingMutation({
      title: 'Enable Inbox Auto-Reply Automation?',
      description: `When enabled, incoming emails to ${profile?.emailAddress || 'this connected business Gmail'} from ANY external sender will automatically receive one exact "We have received your enquiry – GMG Transport" reply. Automated/no-reply addresses, mailing lists, own emails, and already-replied threads are skipped automatically.`,
      confirmLabel: 'Enable Auto-Reply & Scan Inbox',
      tone: 'primary',
      execute: async () => {
        setAutoReplyEnabled(true);
        setAutoReplyDrawerOpen(true);
        await runGmailAutoReplySweep(token, profile?.emailAddress);
      },
    });
  };

  const requestManualAutoReplySweep = () => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    if (autoReplyEnabled) {
      setAutoReplyDrawerOpen(true);
      void runGmailAutoReplySweep(token, profile?.emailAddress);
      return;
    }
    setPendingMutation({
      title: 'Run One-Time Inbox Auto-Reply Sweep?',
      description: `Scan recent Inbox messages in ${profile?.emailAddress || 'your connected Gmail'} and automatically reply once per new external inquiry with your exact "We have received your enquiry – GMG Transport" message (skipping no-reply senders, bots, and already-replied threads)?`,
      confirmLabel: 'Confirm & Run Sweep',
      tone: 'primary',
      execute: async () => {
        setAutoReplyDrawerOpen(true);
        await runGmailAutoReplySweep(token, profile?.emailAddress);
      },
    });
  };

  if (needsAuth || !token) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm max-w-2xl mx-auto space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0">
            <Mail className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#D6A83E]">
              GMG Dispatch · Google Workspace
            </p>
            <h2 className="font-display font-bold text-xl text-[#10243A]">
              Connect Your Gmail Mailbox
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to read customer quote requests, search container dispatch threads,
              manage labels and drafts, and send dispatch replies directly from GMG Transport LLC.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {notice}
          </div>
        )}

        <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-4 space-y-2 text-xs text-slate-700">
          <p className="font-semibold text-[#10243A] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Protected Gmail Session Controls
          </p>
          <ul className="list-disc pl-5 space-y-1 text-slate-600">
            <li>Access tokens are held strictly in active browser memory and cleared on sign-out.</li>
            <li>Every email send, draft creation, label change, and delete requires your explicit confirmation.</li>
            <li>Incoming HTML emails are rendered safely as structured text without active script execution.</li>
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
      {/* Top Connected Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-base text-[#10243A]">
                {embedded ? 'Dispatch Gmail Mailbox' : 'GMG Dispatch Gmail'}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                Connected
              </span>
            </div>
            <p className="text-xs text-slate-500 font-mono">
              {profile?.emailAddress || 'Loading profile...'}
              {typeof profile?.messagesTotal === 'number'
                ? ` · ${profile.messagesTotal.toLocaleString()} total messages`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoReplyDrawerOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              autoReplyEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : autoReplyDrawerOpen
                ? 'border-[#10243A] bg-[#10243A] text-white'
                : 'border-slate-300 text-[#10243A] hover:border-[#D6A83E]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-[#D6A83E]" />
            <span>
              Auto-Reply:{' '}
              {autoReplyEnabled
                ? autoReplySweeping
                  ? 'Scanning...'
                  : 'Active (30s)'
                : 'Paused'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setRateDrawerOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              rateDrawerOpen
                ? 'border-[#10243A] bg-[#10243A] text-white'
                : 'border-slate-300 text-[#10243A] hover:border-[#D6A83E]'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 text-[#D6A83E]" />
            2026 Rate Card
          </button>
          <button
            type="button"
            onClick={openBlankCompose}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#D6A83E] text-[#10243A] text-xs font-bold rounded-md hover:bg-[#e3b74d] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Compose Email
          </button>
          <button
            type="button"
            disabled={loadingMailbox}
            onClick={() => void loadMailbox(token, activeFolder, appliedQuery)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingMailbox ? 'animate-spin' : ''}`} />
            Refresh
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

      {autoReplyDrawerOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B68924]">
                Universal Enquiry Confirmation Automation
              </p>
              <h3 className="font-display font-bold text-base text-[#10243A]">
                Inbox Auto-Reply to Any External Sender
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Automatically replies from your connected business Gmail to any external sender with your exact &ldquo;Dear [Sender Name], Thank you for contacting GMG Transport...&rdquo; confirmation (including Name, Email, Subject, and first 300 characters of Message), keeps the original enquiry in Inbox, and skips no-reply senders, mailing lists, bounces, and already-replied threads.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={requestToggleAutoReply}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  autoReplyEnabled
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                }`}
              >
                {autoReplyEnabled ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause Automation
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Enable Auto-Reply (30s)
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={autoReplySweeping}
                onClick={requestManualAutoReplySweep}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#10243A] text-[#10243A] rounded-md text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${autoReplySweeping ? 'animate-spin' : ''}`} />
                {autoReplySweeping ? 'Sweeping...' : 'Run Sweep Now'}
              </button>
              <button
                type="button"
                onClick={() => setAutoReplyDrawerOpen(false)}
                aria-label="Close auto-reply panel"
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-3">
              <p className="text-[11px] text-slate-500 uppercase font-semibold">Auto-Replies Sent</p>
              <p className="font-mono font-bold text-lg text-emerald-700 tabular-nums">
                {autoReplyStats.sent}
              </p>
            </div>
            <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-3">
              <p className="text-[11px] text-slate-500 uppercase font-semibold">Skipped / Guarded</p>
              <p className="font-mono font-bold text-lg text-[#10243A] tabular-nums">
                {autoReplyStats.skipped}
              </p>
            </div>
            <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-3">
              <p className="text-[11px] text-slate-500 uppercase font-semibold">Failures</p>
              <p className="font-mono font-bold text-lg text-rose-700 tabular-nums">
                {autoReplyStats.failed}
              </p>
            </div>
            <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-3">
              <p className="text-[11px] text-slate-500 uppercase font-semibold">Last Inbox Scan</p>
              <p className="font-mono font-semibold text-xs text-slate-700 mt-1">
                {lastSweepAt || 'Not run yet'}
              </p>
            </div>
          </div>

          {autoReplyLogs.length > 0 && (
            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
              {autoReplyLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase mr-2 ${
                        entry.status === 'sent'
                          ? 'bg-emerald-100 text-emerald-800'
                          : entry.status === 'failed'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {entry.status}
                    </span>
                    <span className="font-mono font-medium text-[#10243A]">{entry.senderEmail}</span>
                    <span className="text-slate-500"> · {entry.detail}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {entry.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {rateDrawerOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B68924]">
                GMG Transport Services · Verified Reference
              </p>
              <h3 className="font-display font-bold text-base text-[#10243A]">
                Rate Card 2026 (From Jebel Ali, AED)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={rateSearch}
                onChange={(e) => setRateSearch(e.target.value)}
                placeholder="Filter area (e.g. KIZAD, Sharjah, RAK)..."
                className="px-3 py-1.5 border border-slate-300 rounded-md text-xs w-56 focus:outline-none focus:border-[#10243A]"
              />
              <button
                type="button"
                onClick={() => setRateDrawerOpen(false)}
                aria-label="Close rate card panel"
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs bg-[#F2F5F8] border border-slate-200 rounded-lg p-3">
            {RATE_CARD_TERMS_2026.map((term) => (
              <div key={term.label}>
                <span className="font-semibold text-[#10243A]">{term.label}:</span>{' '}
                <span className="text-slate-700">{term.value}</span>
              </div>
            ))}
          </div>

          <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[#10243A]">
                <tr>
                  <th className="py-2 px-3 font-semibold">Destination (From Jebel Ali)</th>
                  <th className="py-2 px-3 font-semibold">Rate (AED)</th>
                  <th className="py-2 px-3 font-semibold">Tool Charges Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRateCard.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-[#10243A]">{row.destination}</td>
                    <td className="py-2 px-3 font-mono font-bold text-[#10243A] tabular-nums">
                      AED {row.rateAed.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      {row.toolChargeRule === 'fixed' && row.toolChargeAed
                        ? `+ Tool Charges AED ${row.toolChargeAed}`
                        : row.toolChargeRule === 'team_confirm'
                        ? '+ Tool Charges (confirm via team)'
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split Mailbox Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Labels & Search Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedQuery(searchInput.trim());
            }}
            className="space-y-2"
          >
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
              Search Mailbox
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="from:, subject:, 40ft..."
                  className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:outline-none focus:border-[#10243A]"
                />
              </div>
              <button
                type="submit"
                className="px-2.5 py-1.5 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                Go
              </button>
            </div>
            {appliedQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedQuery('');
                }}
                className="text-[11px] text-[#10243A] underline cursor-pointer"
              >
                Clear search: "{appliedQuery}"
              </button>
            )}
          </form>

          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pb-1">
              Folders
            </p>
            {SYSTEM_FOLDERS.map((folder) => {
              const Icon = folder.icon;
              const isSelected = activeFolder === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setActiveFolder(folder.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#10243A] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5" />
                    {folder.label}
                  </span>
                </button>
              );
            })}
          </div>

          {customLabels.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pb-1">
                Custom Labels
              </p>
              {customLabels.map((lbl) => (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => setActiveFolder(lbl.id)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs text-left cursor-pointer ${
                    activeFolder === lbl.id
                      ? 'bg-[#D6A83E]/20 text-[#10243A] font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Tag className="w-3 h-3 shrink-0" />
                  <span className="truncate">{lbl.name}</span>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Thread List */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[640px]">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-[#10243A]">
              {activeFolder} ({messages.length})
            </span>
            {loadingMailbox && <span className="text-[11px] text-slate-500">Syncing...</span>}
          </div>

          <div className="divide-y divide-slate-200 overflow-y-auto flex-1">
            {messages.length === 0 && !loadingMailbox ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No messages matched this folder or search query.
              </div>
            ) : (
              messages.map((msg) => {
                const isSelected = msg.id === selectedId;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => setSelectedId(msg.id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? 'bg-[#10243A]/5 border-l-4 border-l-[#D6A83E]'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          msg.isUnread ? 'font-bold text-[#10243A]' : 'font-medium text-slate-700'
                        }`}
                      >
                        {msg.from.replace(/<[^>]+>/g, '').trim() || msg.from}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {msg.isStarred && <Star className="w-3 h-3 text-[#D6A83E] fill-[#D6A83E]" />}
                        {msg.isUnread && (
                          <span className="w-2 h-2 rounded-full bg-[#D6A83E]" title="Unread" />
                        )}
                      </div>
                    </div>
                    <p
                      className={`text-xs truncate ${
                        msg.isUnread ? 'font-semibold text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      {msg.subject}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-2">{msg.snippet}</p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Message Reading Pane */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col max-h-[640px]">
          {!selectedMessage ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 p-8 space-y-2">
              <MailOpen className="w-8 h-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">Select a message to read</p>
              <p className="text-xs text-slate-500">
                Choose an email from the list or compose a new dispatch update.
              </p>
            </div>
          ) : (
            <div className="flex flex-col h-full space-y-4">
              <div className="border-b border-slate-200 pb-3 space-y-2">
                <h3 className="font-display font-bold text-base text-[#10243A]">
                  {selectedMessage.subject}
                </h3>
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p>
                    <strong>From:</strong> {selectedMessage.from}
                  </p>
                  {selectedMessage.to && (
                    <p>
                      <strong>To:</strong> {selectedMessage.to}
                    </p>
                  )}
                  {selectedMessage.date && (
                    <p className="font-mono text-[11px] text-slate-500">{selectedMessage.date}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  <button
                    type="button"
                    onClick={() => openReply(selectedMessage)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#10243A] text-white text-[11px] font-semibold rounded cursor-pointer"
                  >
                    <Reply className="w-3 h-3" />
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => requestToggleRead(selectedMessage)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 text-slate-700 text-[11px] font-semibold rounded hover:bg-slate-50 cursor-pointer"
                  >
                    <MailOpen className="w-3 h-3" />
                    {selectedMessage.isUnread ? 'Mark Read' : 'Mark Unread'}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestToggleStar(selectedMessage)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 text-slate-700 text-[11px] font-semibold rounded hover:bg-slate-50 cursor-pointer"
                  >
                    <Star
                      className={`w-3 h-3 ${
                        selectedMessage.isStarred ? 'text-[#D6A83E] fill-[#D6A83E]' : ''
                      }`}
                    />
                    {selectedMessage.isStarred ? 'Unstar' : 'Star'}
                  </button>
                  {activeFolder !== 'TRASH' ? (
                    <button
                      type="button"
                      onClick={() => requestTrashMessage(selectedMessage)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-amber-300 text-amber-800 text-[11px] font-semibold rounded hover:bg-amber-50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Trash
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => requestPermanentDelete(selectedMessage)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-700 text-white text-[11px] font-semibold rounded hover:bg-rose-800 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Forever
                    </button>
                  )}
                </div>
              </div>

              {selectedMessage.attachments.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                    <Paperclip className="w-3 h-3" />
                    Attachments ({selectedMessage.attachments.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMessage.attachments.map((att, idx) => (
                      <span
                        key={`${att.filename}-${idx}`}
                        className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-700"
                      >
                        {att.filename} ({Math.max(1, Math.round(att.size / 1024))} KB)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedRateAnalysis && (
                <div
                  className={`rounded-lg border p-3.5 space-y-2.5 text-xs ${
                    selectedRateAnalysis.status === 'flagged_for_human_review'
                      ? 'bg-rose-50/70 border-rose-200'
                      : selectedRateAnalysis.status === 'clarify_missing_destination'
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-emerald-50/70 border-emerald-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-[#10243A]">
                      <Calculator className="w-3.5 h-3.5 text-[#10243A]" />
                      <span>
                        Rate Inquiry Assistant ·{' '}
                        {selectedRateAnalysis.status === 'flagged_for_human_review'
                          ? 'Flagged for Human Review'
                          : selectedRateAnalysis.status === 'clarify_missing_destination'
                          ? 'Destination Clarification Needed'
                          : 'Rate Card 2026 Match'}
                      </span>
                    </div>
                    {selectedRateAnalysis.matchedRoute && (
                      <span className="font-mono font-bold text-[#10243A] tabular-nums">
                        AED {selectedRateAnalysis.matchedRoute.rateAed.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {selectedRateAnalysis.status === 'flagged_for_human_review' ? (
                    <div className="space-y-1 text-rose-900">
                      <p className="font-medium">
                        Do not auto-quote. Team review is required before issuing a rate:
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                        {selectedRateAnalysis.flagReasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  ) : selectedRateAnalysis.status === 'clarify_missing_destination' ? (
                    <p className="text-[11px] text-amber-900">
                      No listed Jebel Ali rate destination detected. Ask customer for delivery
                      destination and container size (20ft or 40ft) before quoting.
                    </p>
                  ) : (
                    selectedRateAnalysis.matchedRoute && (
                      <div className="text-[11px] text-emerald-950 space-y-1">
                        <p>
                          <strong>Route:</strong> Jebel Ali →{' '}
                          {selectedRateAnalysis.matchedRoute.destination}{' '}
                          {selectedRateAnalysis.matchType === 'alias_or_nearby' &&
                          selectedRateAnalysis.matchedKeyword
                            ? `(matched via "${selectedRateAnalysis.matchedKeyword}" — ask customer to confirm)`
                            : ''}
                        </p>
                        {formatToolChargesNote(selectedRateAnalysis.matchedRoute, 'en') && (
                          <p>
                            <strong>Note:</strong>{' '}
                            {formatToolChargesNote(selectedRateAnalysis.matchedRoute, 'en')}
                          </p>
                        )}
                        <p className="text-slate-600">
                          Includes 30d credit, 4–6h free time, AED 500/day waiting, AED 100 inspection.
                        </p>
                      </div>
                    )
                  )}

                  {aiDraftError && (
                    <p className="text-[11px] text-rose-700 font-medium">{aiDraftError}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        openRateReplyInComposer(selectedMessage, selectedRateAnalysis)
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#10243A] hover:bg-[#193555] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Reply className="w-3 h-3" />
                      <span>
                        {selectedRateAnalysis.status === 'flagged_for_human_review'
                          ? 'Load Review-Hold Reply'
                          : 'Draft Rate Card Reply'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={aiDrafting}
                      onClick={() => void handleGenerateAiRateDraft(selectedMessage)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:border-[#D6A83E] text-[#10243A] text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {aiDrafting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Languages className="w-3 h-3 text-[#B68924]" />
                      )}
                      <span>
                        {aiDrafting ? 'Generating Draft...' : 'AI Multilingual Draft (Gemini)'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto bg-[#F9FBFD] border border-slate-200 rounded-lg p-4 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
                {selectedMessage.bodyText || '(Empty message body)'}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Compose / Reply Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
                  Gmail Compose
                </p>
                <h3 className="font-display font-bold text-lg text-[#10243A]">
                  {replyThreadId ? 'Reply to Thread' : 'New Dispatch Email'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">Templates:</span>
              {DISPATCH_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setComposeSubject(tpl.subject);
                    setComposeBody(tpl.body);
                  }}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-slate-50 text-[11px] font-medium text-[#10243A] hover:bg-slate-100 cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <form onSubmit={requestSendEmail} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Recipient (To) *</label>
                <input
                  type="email"
                  required
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="client@company.ae"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Container Dispatch / Quote Update"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message Body *</label>
                <textarea
                  required
                  rows={8}
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-sans"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={requestSaveDraft}
                  className="px-4 py-2 border border-[#10243A] text-[#10243A] font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Save as Draft
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#10243A] text-white font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Email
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
