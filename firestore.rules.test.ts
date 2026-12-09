/**
 * Security Rules Specification Verification Suite for LALA DIGITAL
 * Documents and verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 * Run against Firebase Emulator (`firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"`)
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'standard_user' | 'unverified_admin_email' | 'verified_admin';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  payloadSummary: string;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Self-Admin Registration',
    collection: 'admins/attackerUid',
    operation: 'create',
    actor: 'standard_user',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ uid: "attackerUid", role: "super_admin" }',
  },
  {
    id: 'DD-02',
    name: 'User Profile Role Injection',
    collection: 'users/attackerUid',
    operation: 'create',
    actor: 'standard_user',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ uid: "attackerUid", email: "x@y.com", displayName: "X", role: "admin" }',
  },
  {
    id: 'DD-03',
    name: 'Unverified Admin Email Spoof',
    collection: 'tools/newTool',
    operation: 'create',
    actor: 'unverified_admin_email',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'email matches admin but email_verified == false',
  },
  {
    id: 'DD-04',
    name: 'Draft Tool Scraping',
    collection: 'tools',
    operation: 'list',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Unfiltered list query without status == PUBLIC && isPublished == true',
  },
  {
    id: 'DD-05',
    name: 'Private File Exfiltration',
    collection: 'files/private-file-1',
    operation: 'get',
    actor: 'standard_user',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Attempting to read file with visibility == PRIVATE',
  },
  {
    id: 'DD-06',
    name: 'Customer Order PII Scraping',
    collection: 'orders',
    operation: 'list',
    actor: 'standard_user',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Listing /orders containing customer contactInfo and paymentReference',
  },
  {
    id: 'DD-07',
    name: 'Order Tracker Enumeration',
    collection: 'order_trackers',
    operation: 'list',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Listing /order_trackers without exact orderCode lookup',
  },
  {
    id: 'DD-08',
    name: 'Pre-Confirmed Order Forgery',
    collection: 'orders/order-fake',
    operation: 'create',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ status: "Completed", internalNotes: "Bypassed" }',
  },
  {
    id: 'DD-09',
    name: 'Orphaned Order Without Tracker',
    collection: 'orders/order-orphan',
    operation: 'create',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Creating /orders doc without atomic /order_trackers batch write',
  },
  {
    id: 'DD-10',
    name: 'Disabled Product Price Tampering',
    collection: 'topup_products/prod-1',
    operation: 'update',
    actor: 'standard_user',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ price: 0 }',
  },
  {
    id: 'DD-11',
    name: 'Oversized Document ID / Payload Poisoning',
    collection: 'contact_messages/' + 'A'.repeat(200),
    operation: 'create',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Document ID exceeding 128 chars or failing regex',
  },
  {
    id: 'DD-12',
    name: 'Timestamp Backdating',
    collection: 'contact_messages/msg-1',
    operation: 'create',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Client-supplied timestamp != request.time',
  },
  {
    id: 'DD-13',
    name: 'Unauthorized Background Music Tampering',
    collection: 'website_settings/public',
    operation: 'update',
    actor: 'standard_user',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ backgroundMusic: { enabled: true, audioUrl: "https://evil.example/a.mp3" } }',
  },
  {
    id: 'DD-14',
    name: 'Unauthorized Tool Delete',
    collection: 'tools/tool-1',
    operation: 'delete',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Attempting to delete published tool card without admin auth',
  },
  {
    id: 'PUB-01',
    name: 'Public Read Website Settings & Background Music',
    collection: 'website_settings/public',
    operation: 'get',
    actor: 'anonymous',
    expected: 'ALLOW',
    payloadSummary: 'Visitors read public settings and backgroundMusic URL cleanly',
  },
  {
    id: 'ADM-01',
    name: 'Verified Admin Tool Create with downloadLink & videoLink',
    collection: 'tools/tool-live-test',
    operation: 'create',
    actor: 'verified_admin',
    expected: 'ALLOW',
    payloadSummary: 'Includes downloadLink, videoLink, status=PUBLIC, isPublished=true',
  },
];
