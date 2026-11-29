// Phase 0 Security Specification Reference Tests for Firestore Rules
// Verifies the 12 adversarial "Dirty Dozen" scenarios against firestore.rules.
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read /users/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unauthenticated create /formsWorkspaces/{id}', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email write to /formsWorkspaces/{id}', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user read on /users/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Self-assigned admin role on /users/{uid} create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow field injection on /formsWorkspaces create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Owner UID spoofing on /formsWorkspaces create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Client-forged createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Invalid formId containing ../ traversal', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Non-HTTPS responderUri injection', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Blanket list query on /formsWorkspaces', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Non-admin update on archived workspace record', expected: 'PERMISSION_DENIED' },
] as const;
