import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { app } from './firebase';

const STORED_PUSH_TOKEN_KEY = 'gmg_fcm_device_token_v1';

export type ApiFetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export function getStoredDeviceToken(): string | null {
  try {
    return window.localStorage.getItem(STORED_PUSH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveStoredDeviceToken(token: string) {
  try {
    window.localStorage.setItem(STORED_PUSH_TOKEN_KEY, token);
  } catch {
    // Ignore storage restriction
  }
}

function clearStoredDeviceToken() {
  try {
    window.localStorage.removeItem(STORED_PUSH_TOKEN_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export function isPushNotificationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  );
}

export function getVapidKey(): string {
  return String((import.meta as any).env?.VITE_FIREBASE_VAPID_KEY || '').trim();
}

export async function registerCustomerPushToken(
  apiFetch: ApiFetchFn,
  options: { requestPermission?: boolean } = {}
): Promise<{ registered: boolean; permission: NotificationPermission | 'unsupported'; reason?: string }> {
  if (!isPushNotificationSupported()) {
    return { registered: false, permission: 'unsupported', reason: 'browser_unsupported' };
  }

  let permission = Notification.permission;
  if (permission === 'default' && options.requestPermission) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { registered: false, permission: Notification.permission, reason: 'permission_error' };
    }
  }

  if (permission !== 'granted') {
    return { registered: false, permission, reason: 'permission_not_granted' };
  }

  const vapidKey = getVapidKey();
  if (!vapidKey) {
    // Browser notifications work in-session via SSE even without an FCM VAPID key
    return { registered: false, permission, reason: 'vapid_key_missing' };
  }

  try {
    const fcmSupported = await isSupported().catch(() => false);
    if (!fcmSupported) {
      return { registered: false, permission, reason: 'fcm_unsupported' };
    }

    const swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      return { registered: false, permission, reason: 'empty_fcm_token' };
    }

    const prevToken = getStoredDeviceToken();
    const res = await apiFetch('/api/notifications/device-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, platform: 'web' }),
    });

    if (!res.ok) {
      return { registered: false, permission, reason: 'backend_save_failed' };
    }

    if (prevToken && prevToken !== token) {
      // Remove stale rotated token from backend
      void apiFetch('/api/notifications/device-token', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: prevToken }),
      }).catch(() => {});
    }

    saveStoredDeviceToken(token);
    return { registered: true, permission };
  } catch (err: any) {
    console.warn('FCM token registration skipped:', err?.message || err);
    return { registered: false, permission, reason: err?.message || 'registration_error' };
  }
}

export async function unregisterDevicePushToken(apiFetch: ApiFetchFn): Promise<void> {
  const token = getStoredDeviceToken();
  if (!token) return;
  clearStoredDeviceToken();
  try {
    await apiFetch('/api/notifications/device-token', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
  } catch {
    // Best-effort cleanup during sign-out
  }
}

export async function subscribeForegroundPush(
  onPayload: (payload: MessagePayload) => void
): Promise<() => void> {
  if (!isPushNotificationSupported() || !getVapidKey()) {
    return () => {};
  }
  try {
    const fcmSupported = await isSupported().catch(() => false);
    if (!fcmSupported) return () => {};
    const messaging = getMessaging(app);
    return onMessage(messaging, onPayload);
  } catch {
    return () => {};
  }
}
