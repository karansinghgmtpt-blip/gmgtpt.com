import type express from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, bookings, deviceTokens, notifications, users } from '../db/repository.ts';
import { adminMessaging } from './firebase-admin.ts';

export interface SseNotificationEvent {
  type: 'notification';
  notification: {
    id: number;
    userId: number;
    title: string;
    body: string;
    bookingId: number | null;
    bookingRef: string | null;
    type: string;
    isRead: boolean;
    createdAt: string;
  };
}

// Per-user active SSE connections for instant in-app delivery
const sseClientsByUser = new Map<number, Set<express.Response>>();

export function registerNotificationSseClient(userId: number, res: express.Response): () => void {
  let set = sseClientsByUser.get(userId);
  if (!set) {
    set = new Set();
    sseClientsByUser.set(userId, set);
  }
  set.add(res);

  return () => {
    const existing = sseClientsByUser.get(userId);
    if (!existing) return;
    existing.delete(res);
    if (existing.size === 0) {
      sseClientsByUser.delete(userId);
    }
  };
}

export function broadcastNotificationSse(userId: number, payload: SseNotificationEvent['notification']) {
  const clients = sseClientsByUser.get(userId);
  if (!clients || clients.size === 0) return;

  const serialized = `event: notification\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(serialized);
    } catch {
      clients.delete(res);
    }
  }
}

export function extractLoadingTimeFromBooking(booking: {
  loadingTime?: string | null;
  additionalInstructions?: string | null;
}): string {
  const direct = (booking.loadingTime || '').trim();
  if (direct) return direct;

  const instructions = booking.additionalInstructions || '';
  const match = instructions.match(/\[Dispatch Window:\s*([^|\]]+)/i);
  if (match && match[1]?.trim()) {
    return match[1].trim();
  }
  return 'Scheduled Window';
}

export async function resolveCustomerUserIdForBooking(booking: {
  customerUserId: number | null;
  email: string;
}): Promise<number | null> {
  if (booking.customerUserId) {
    return booking.customerUserId;
  }
  const cleanEmail = (booking.email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const matched = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, cleanEmail), eq(users.role, 'customer'), eq(users.isActive, true)))
    .limit(1);

  return matched[0]?.id ?? null;
}

export interface PushDispatchResult {
  attempted: number;
  sent: number;
  failed: number;
  removedInvalid: number;
  reason?: string;
}

export async function sendPushNotificationToUser(params: {
  userId: number;
  title: string;
  body: string;
  bookingId?: number | null;
  bookingRef?: string | null;
  type: string;
}): Promise<PushDispatchResult> {
  try {
    const tokenRows = await db
      .select({ id: deviceTokens.id, token: deviceTokens.token })
      .from(deviceTokens)
      .where(eq(deviceTokens.userId, params.userId));

    if (tokenRows.length === 0) {
      return {
        attempted: 0,
        sent: 0,
        failed: 0,
        removedInvalid: 0,
        reason: 'no_device_token',
      };
    }

    const tokens = tokenRows.map((r) => r.token).filter(Boolean);
    const bookingIdStr = params.bookingId ? String(params.bookingId) : '';
    const linkPath = params.bookingId
      ? `/customer/dashboard?bookingId=${encodeURIComponent(bookingIdStr)}`
      : '/customer/dashboard';

    const response = await adminMessaging.sendEachForMulticast({
      tokens,
      notification: {
        title: params.title,
        body: params.body,
      },
      data: {
        booking_id: bookingIdStr,
        booking_ref: params.bookingRef || '',
        type: params.type,
        title: params.title,
        body: params.body,
        click_action: linkPath,
      },
      webpush: {
        notification: {
          title: params.title,
          body: params.body,
          icon: '/favicon.svg',
          badge: '/favicon.svg',
          tag: params.bookingId ? `booking-${params.bookingId}-${params.type}` : params.type,
        },
        fcmOptions: {
          link: linkPath,
        },
      },
    });

    const invalidTokens: string[] = [];
    response.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code || '';
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          invalidTokens.push(tokens[idx]);
        } else {
          console.warn(`FCM push failed for user ${params.userId} token[${idx}]:`, code || resp.error?.message);
        }
      }
    });

    if (invalidTokens.length > 0) {
      await db.delete(deviceTokens).where(inArray(deviceTokens.token, invalidTokens));
    }

    return {
      attempted: tokens.length,
      sent: response.successCount,
      failed: response.failureCount,
      removedInvalid: invalidTokens.length,
    };
  } catch (err: any) {
    console.warn(
      `FCM push skipped/unavailable for user ${params.userId}:`,
      err?.message || String(err)
    );
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      removedInvalid: 0,
      reason: err?.message || 'fcm_unavailable',
    };
  }
}

export async function createAndDispatchCustomerNotification(params: {
  userId: number;
  title: string;
  body: string;
  bookingId?: number | null;
  bookingRef?: string | null;
  type: string;
  dedupeAccepted?: boolean;
}): Promise<{
  created: boolean;
  notification: typeof notifications.$inferSelect | null;
  push: PushDispatchResult;
}> {
  let row: typeof notifications.$inferSelect | undefined;

  if (params.dedupeAccepted && params.bookingId && params.type === 'booking_accepted') {
    const inserted = await db
      .insert(notifications)
      .values({
        userId: params.userId,
        title: params.title,
        body: params.body,
        bookingId: params.bookingId,
        bookingRef: params.bookingRef ?? null,
        type: params.type,
        isRead: false,
      })
      .onConflictDoNothing()
      .returning();

    row = inserted[0];
    if (!row) {
      const existing = await db
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, params.userId),
            eq(notifications.bookingId, params.bookingId),
            eq(notifications.type, 'booking_accepted')
          )
        )
        .limit(1);

      return {
        created: false,
        notification: existing[0] ?? null,
        push: {
          attempted: 0,
          sent: 0,
          failed: 0,
          removedInvalid: 0,
          reason: 'duplicate_prevented',
        },
      };
    }
  } else {
    const inserted = await db
      .insert(notifications)
      .values({
        userId: params.userId,
        title: params.title,
        body: params.body,
        bookingId: params.bookingId ?? null,
        bookingRef: params.bookingRef ?? null,
        type: params.type,
        isRead: false,
      })
      .returning();
    row = inserted[0];
  }

  if (row) {
    broadcastNotificationSse(params.userId, {
      id: row.id,
      userId: row.userId,
      title: row.title,
      body: row.body,
      bookingId: row.bookingId,
      bookingRef: row.bookingRef,
      type: row.type,
      isRead: row.isRead,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    });
  }

  const push = await sendPushNotificationToUser({
    userId: params.userId,
    title: params.title,
    body: params.body,
    bookingId: params.bookingId,
    bookingRef: params.bookingRef,
    type: params.type,
  });

  return {
    created: Boolean(row),
    notification: row ?? null,
    push,
  };
}

export async function acceptBookingAtomic(params: {
  bookingId: number;
  providerUserId: number;
  providerName: string;
}): Promise<
  | {
      outcome: 'accepted';
      booking: typeof bookings.$inferSelect;
      notification: typeof notifications.$inferSelect | null;
      push: PushDispatchResult;
      customerUserId: number | null;
    }
  | {
      outcome: 'not_found';
    }
  | {
      outcome: 'already_accepted';
      booking: typeof bookings.$inferSelect;
    }
  | {
      outcome: 'invalid_state';
      booking: typeof bookings.$inferSelect;
    }
> {
  // Atomic state transition: only pending / Pending Review bookings can transition to accepted once
  const [updated] = await db
    .update(bookings)
    .set({
      status: 'accepted',
      providerName: params.providerName,
      acceptedByUserId: params.providerUserId,
      acceptedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(bookings.id, params.bookingId),
        sql`lower(${bookings.status}) IN ('pending', 'pending review')`
      )
    )
    .returning();

  if (!updated) {
    const existingRows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return { outcome: 'not_found' };
    if ((existing.status || '').toLowerCase() === 'accepted') {
      return { outcome: 'already_accepted', booking: existing };
    }
    return { outcome: 'invalid_state', booking: existing };
  }

  const customerUserId = await resolveCustomerUserIdForBooking({
    customerUserId: updated.customerUserId,
    email: updated.email,
  });

  const providerLabel = updated.providerName || params.providerName || 'GMG TRANSPORT LLC';
  const dateStr = updated.loadingDate;
  const timeStr = extractLoadingTimeFromBooking(updated);
  const bookingDisplayId = updated.bookingRef || String(updated.id);

  const title = 'Booking Accepted';
  const body = `Your booking #${bookingDisplayId} with ${providerLabel} on ${dateStr} at ${timeStr} has been accepted.`;

  if (!customerUserId) {
    return {
      outcome: 'accepted',
      booking: updated,
      notification: null,
      push: {
        attempted: 0,
        sent: 0,
        failed: 0,
        removedInvalid: 0,
        reason: 'no_customer_account',
      },
      customerUserId: null,
    };
  }

  const dispatchResult = await createAndDispatchCustomerNotification({
    userId: customerUserId,
    title,
    body,
    bookingId: updated.id,
    bookingRef: updated.bookingRef,
    type: 'booking_accepted',
    dedupeAccepted: true,
  });

  return {
    outcome: 'accepted',
    booking: updated,
    notification: dispatchResult.notification,
    push: dispatchResult.push,
    customerUserId,
  };
}

export async function rejectBookingAtomic(params: {
  bookingId: number;
  providerUserId: number;
  providerName: string;
  reason?: string | null;
}): Promise<
  | {
      outcome: 'rejected';
      booking: typeof bookings.$inferSelect;
      notification: typeof notifications.$inferSelect | null;
      push: PushDispatchResult;
    }
  | { outcome: 'not_found' }
  | { outcome: 'invalid_state'; booking: typeof bookings.$inferSelect }
> {
  const [updated] = await db
    .update(bookings)
    .set({
      status: 'rejected',
      providerName: params.providerName,
      acceptedByUserId: params.providerUserId,
      rejectionReason: params.reason?.trim() || null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(bookings.id, params.bookingId),
        sql`lower(${bookings.status}) IN ('pending', 'pending review')`
      )
    )
    .returning();

  if (!updated) {
    const existingRows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return { outcome: 'not_found' };
    return { outcome: 'invalid_state', booking: existing };
  }

  const customerUserId = await resolveCustomerUserIdForBooking({
    customerUserId: updated.customerUserId,
    email: updated.email,
  });

  let notification: typeof notifications.$inferSelect | null = null;
  let push: PushDispatchResult = {
    attempted: 0,
    sent: 0,
    failed: 0,
    removedInvalid: 0,
    reason: 'no_customer_account',
  };

  if (customerUserId) {
    const reasonSuffix = updated.rejectionReason ? ` Reason: ${updated.rejectionReason}` : '';
    const res = await createAndDispatchCustomerNotification({
      userId: customerUserId,
      title: 'Booking Declined',
      body: `Your booking #${updated.bookingRef || updated.id} with ${params.providerName} on ${updated.loadingDate} was declined.${reasonSuffix}`,
      bookingId: updated.id,
      bookingRef: updated.bookingRef,
      type: 'booking_rejected',
    });
    notification = res.notification;
    push = res.push;
  }

  return { outcome: 'rejected', booking: updated, notification, push };
}

export async function listUserNotifications(userId: number, limit = 40) {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));

  const unreadCount = rows.filter((r) => !r.isRead).length;
  return { notifications: rows, unreadCount };
}
