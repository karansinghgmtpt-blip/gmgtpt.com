export interface PasskeyEnvironmentStatus {
  supported: boolean;
  inIframe: boolean;
  blockedByIframePolicy: boolean;
}

export function getPasskeyEnvironmentStatus(
  feature: 'publickey-credentials-get' | 'publickey-credentials-create' = 'publickey-credentials-get'
): PasskeyEnvironmentStatus {
  if (typeof window === 'undefined') {
    return { supported: false, inIframe: false, blockedByIframePolicy: false };
  }

  const supported = typeof window.PublicKeyCredential !== 'undefined';
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }

  let blockedByIframePolicy = false;
  try {
    const docAny = document as any;
    const policy = docAny.permissionsPolicy || docAny.featurePolicy;
    if (policy && typeof policy.allowsFeature === 'function') {
      blockedByIframePolicy = policy.allowsFeature(feature) === false;
    }
  } catch {
    // Ignore feature/permissions policy inspection failure
  }

  return { supported, inIframe, blockedByIframePolicy };
}

export class PasskeyIframeBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PasskeyIframeBlockedError';
  }
}

export function formatWebAuthnError(
  err: any,
  mode: 'login' | 'register',
  elapsedMs: number
): Error {
  const feature =
    mode === 'register' ? 'publickey-credentials-create' : 'publickey-credentials-get';
  const env = getPasskeyEnvironmentStatus(feature);
  const name = err?.name || '';
  const msg = String(err?.message || '');

  const looksLikePolicyBlock =
    env.blockedByIframePolicy ||
    (env.inIframe &&
      (name === 'NotAllowedError' || name === 'SecurityError') &&
      (elapsedMs < 400 ||
        /permissions?\s*policy|feature\s*policy|cross-origin|iframe|not allowed|embedded/i.test(msg)));

  if (looksLikePolicyBlock) {
    return new PasskeyIframeBlockedError(
      mode === 'login'
        ? 'Passkeys are blocked inside embedded preview windows by browser security rules. Open this page in a standalone browser tab to use Passkey sign-in, or sign in here with Google or email & password.'
        : 'Passkey registration is blocked inside embedded preview windows by browser security rules. Open this page in a standalone browser tab to register a Passkey.'
    );
  }

  if (name === 'NotAllowedError') {
    return new Error(
      mode === 'login'
        ? 'Passkey sign-in was dismissed or no matching passkey was found on this device. Sign in with Google or your password first, then register a Passkey under Dashboard → Settings.'
        : 'Passkey registration was dismissed or timed out on your device. Please try again.'
    );
  }

  if (name === 'InvalidStateError') {
    return new Error('This device passkey is already registered on your account.');
  }

  return new Error(msg || 'Passkey verification failed.');
}
