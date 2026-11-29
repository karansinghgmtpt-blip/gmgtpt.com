# Firestore Security Specification (`security_spec.md`)

## Data Invariants
1. **Owner Isolation (PII & Workspace Records)**:
   - `/users/{userId}` contains user PII (`email`, `displayName`). Only the verified owner (`request.auth.uid == userId && email_verified`) or an administrator may read or mutate it. List queries are forbidden on `/users`.
   - `/formsWorkspaces/{workspaceId}` records belong strictly to `ownerId == request.auth.uid`. Reads, queries (`list`), updates, and deletes are restricted to the owner or an administrator.
2. **Self-Assigned Privilege Prevention**:
   - Creating a `/users/{userId}` document restricts `role` strictly to `'user'`. Only an administrator may promote `role` to `'admin'`.
3. **Immutable Ownership & Timestamps**:
   - `uid`, `ownerId`, and `createdAt` cannot be modified after creation.
   - `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **Terminal State Locking**:
   - Once `formsWorkspaces/{workspaceId}.status` becomes `'archived'`, standard users cannot unarchive or mutate fields (admin override only).
5. **Strict Input & Path Bounds**:
   - Document IDs (`userId`, `workspaceId`) and `formId` must match `^[a-zA-Z0-9_-]+$` and stay within `128` characters.
   - `responderUri` must start with `https://docs.google.com/forms/` and stay within `500` characters.

## Dirty Dozen Attack Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read on `/users/user_1` -> `PERMISSION_DENIED`
2. Unauthenticated write on `/formsWorkspaces/ws_1` -> `PERMISSION_DENIED`
3. Authenticated user with `email_verified: false` creating `/formsWorkspaces/ws_1` -> `PERMISSION_DENIED`
4. Cross-user read (`user_B` reading `/users/user_A`) -> `PERMISSION_DENIED`
5. Self-escalation on create (`/users/user_A` with `"role": "admin"`) -> `PERMISSION_DENIED`
6. Shadow field injection (`/formsWorkspaces/ws_1` with extra `"isVerified": true`) -> `PERMISSION_DENIED`
7. Owner spoofing (`/formsWorkspaces/ws_1` created by `user_A` with `"ownerId": "user_B"`) -> `PERMISSION_DENIED`
8. Client-forged timestamp (`/formsWorkspaces/ws_1` with past `"createdAt"`) -> `PERMISSION_DENIED`
9. Invalid `formId` path traversal (`"formId": "../secrets"`) -> `PERMISSION_DENIED`
10. `javascript:` URI injection in `"responderUri": "javascript:alert(1)"` -> `PERMISSION_DENIED`
11. Unconstrained list query on `/formsWorkspaces` by non-owner without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`
12. Mutating an `'archived'` workspace document as non-admin -> `PERMISSION_DENIED`
