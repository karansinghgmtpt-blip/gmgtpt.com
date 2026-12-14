export interface AutoReplyEvaluationInput {
  from?: string | null;
  replyTo?: string | null;
  subject?: string | null;
  headers?: {
    autoSubmitted?: string | null;
    precedence?: string | null;
    xAutoreply?: string | null;
    xAutorespond?: string | null;
    xAutoResponseSuppress?: string | null;
    listId?: string | null;
    listUnsubscribe?: string | null;
    returnPath?: string | null;
  };
  receivingMailboxEmails?: Array<string | null | undefined>;
  mode: 'website_form' | 'inbound_email';
}

export interface AutoReplyEvaluationResult {
  shouldReply: boolean;
  recipientEmail: string;
  recipientName: string;
  skipReason?:
    | 'invalid_sender'
    | 'automated_sender'
    | 'self_sender_loop'
    | 'auto_submitted_header'
    | 'bulk_or_list_header'
    | 'auto_reply_subject';
  skipDetail?: string;
}

const EMAIL_VALIDATION_RE =
  /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/i;

const AUTOMATED_LOCAL_PART_RE =
  /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster|bounce[s]?|auto[-_.]?(reply|responder|mated)|daemon|null|devnull|notification[s]?|newsletter[s]?|unsubscribe)($|[+._-])|(^|[+._-])(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster)($|[+._-])/i;

const AUTOMATED_DOMAIN_PREFIX_RE = /^(bounce[s]?|mailer|noreply|no-reply)\./i;

const AUTO_REPLY_OR_BOUNCE_SUBJECT_RE =
  /^(re:\s*)?(automatic reply|auto[- ]?reply|out of office|oof:|away:|vacation:|undeliverable|delivery status notification|mail delivery failed|returned mail|failure notice|we have received your enquiry\s*[–-]\s*gmg transport|gmg transport llc\s*[–-]\s*booking request received)/i;

export function extractEmailAddress(raw?: string | null): string {
  const input = String(raw || '').trim();
  if (!input) return '';

  const angleMatches = [...input.matchAll(/<([^<>@\s]+@[^<>@\s]+)>/g)];
  if (angleMatches.length > 0) {
    const last = angleMatches[angleMatches.length - 1]?.[1]?.trim().toLowerCase() || '';
    if (EMAIL_VALIDATION_RE.test(last) && last.length <= 254) {
      return last;
    }
  }

  const tokenMatches = input.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  if (tokenMatches && tokenMatches.length > 0) {
    const candidate = tokenMatches[0].trim().toLowerCase();
    if (EMAIL_VALIDATION_RE.test(candidate) && candidate.length <= 254) {
      return candidate;
    }
  }

  return '';
}

export function cleanRepeatedSurname(raw?: string | null): string {
  const collapsed = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const words = collapsed.split(' ');
  while (
    words.length >= 2 &&
    words[words.length - 1].toLowerCase() === words[words.length - 2].toLowerCase()
  ) {
    words.pop();
  }
  return words.join(' ').slice(0, 120);
}

export function extractDisplayName(raw?: string | null): string {
  const input = String(raw || '').trim();
  if (!input) return 'Customer';

  const withoutAngle = input.replace(/<[^>]*>/g, '').replace(/["']/g, '').trim();
  if (withoutAngle && !withoutAngle.includes('@')) {
    return cleanRepeatedSurname(withoutAngle) || 'Customer';
  }

  const email = extractEmailAddress(input);
  if (email) {
    const local = email.split('@')[0] || '';
    const cleaned = local
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim();
    if (cleaned.length >= 2) {
      return cleanRepeatedSurname(cleaned) || 'Customer';
    }
  }

  return 'Customer';
}

export function isAutomatedOrNoReplyAddress(email: string): boolean {
  const clean = extractEmailAddress(email);
  if (!clean) return false;
  const atIndex = clean.lastIndexOf('@');
  if (atIndex <= 0) return false;
  const localPart = clean.slice(0, atIndex);
  const domainPart = clean.slice(atIndex + 1);
  if (AUTOMATED_LOCAL_PART_RE.test(localPart)) {
    return true;
  }
  if (AUTOMATED_DOMAIN_PREFIX_RE.test(domainPart)) {
    return true;
  }
  return false;
}

export function evaluateAutoReplyCandidate(
  input: AutoReplyEvaluationInput
): AutoReplyEvaluationResult {
  const replyToEmail = extractEmailAddress(input.replyTo);
  const fromEmail = extractEmailAddress(input.from);
  const recipientEmail = replyToEmail || fromEmail;
  const recipientName = extractDisplayName(input.replyTo || input.from);

  if (!recipientEmail || !EMAIL_VALIDATION_RE.test(recipientEmail)) {
    return {
      shouldReply: false,
      recipientEmail: '',
      recipientName: 'Customer',
      skipReason: 'invalid_sender',
      skipDetail: 'Sender email address is missing or invalid.',
    };
  }

  if (
    isAutomatedOrNoReplyAddress(recipientEmail) ||
    (fromEmail && isAutomatedOrNoReplyAddress(fromEmail))
  ) {
    return {
      shouldReply: false,
      recipientEmail,
      recipientName,
      skipReason: 'automated_sender',
      skipDetail: `Skipped automated or no-reply address (${recipientEmail}).`,
    };
  }

  if (input.mode === 'inbound_email') {
    const ownSet = new Set(
      (input.receivingMailboxEmails || [])
        .map((addr) => extractEmailAddress(addr))
        .filter(Boolean)
    );
    if (ownSet.has(recipientEmail) || (fromEmail && ownSet.has(fromEmail))) {
      return {
        shouldReply: false,
        recipientEmail,
        recipientName,
        skipReason: 'self_sender_loop',
        skipDetail: `Skipped own mailbox address (${recipientEmail}) to prevent a reply loop.`,
      };
    }

    const headers = input.headers || {};
    const autoSubmitted = String(headers.autoSubmitted || '').trim().toLowerCase();
    if (autoSubmitted && autoSubmitted !== 'no') {
      return {
        shouldReply: false,
        recipientEmail,
        recipientName,
        skipReason: 'auto_submitted_header',
        skipDetail: `Skipped message with Auto-Submitted: ${autoSubmitted}.`,
      };
    }

    if (
      String(headers.xAutoreply || '').trim() ||
      String(headers.xAutorespond || '').trim() ||
      String(headers.xAutoResponseSuppress || '').trim()
    ) {
      return {
        shouldReply: false,
        recipientEmail,
        recipientName,
        skipReason: 'auto_submitted_header',
        skipDetail: 'Skipped automated reply header (X-Autoreply / X-Auto-Response-Suppress).',
      };
    }

    const precedence = String(headers.precedence || '').trim().toLowerCase();
    if (
      ['bulk', 'junk', 'list', 'auto_reply', 'auto-reply'].includes(precedence) ||
      String(headers.listId || '').trim() ||
      String(headers.listUnsubscribe || '').trim()
    ) {
      return {
        shouldReply: false,
        recipientEmail,
        recipientName,
        skipReason: 'bulk_or_list_header',
        skipDetail: 'Skipped bulk, automated, or mailing-list message.',
      };
    }

    const returnPath = String(headers.returnPath || '').trim();
    if (returnPath === '<>') {
      return {
        shouldReply: false,
        recipientEmail,
        recipientName,
        skipReason: 'automated_sender',
        skipDetail: 'Skipped null Return-Path (<>) bounce notification.',
      };
    }

    const subject = String(input.subject || '').trim();
    if (subject && AUTO_REPLY_OR_BOUNCE_SUBJECT_RE.test(subject)) {
      return {
        shouldReply: false,
        recipientEmail,
        recipientName,
        skipReason: 'auto_reply_subject',
        skipDetail: `Skipped auto-reply/bounce subject: "${subject.slice(0, 80)}".`,
      };
    }
  }

  return {
    shouldReply: true,
    recipientEmail,
    recipientName,
  };
}
