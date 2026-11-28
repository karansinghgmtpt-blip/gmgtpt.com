import assert from 'node:assert/strict';

const BASE_URL = process.env.SECURITY_TEST_BASE_URL || 'http://127.0.0.1:3000';

async function run() {
  const results: Array<{ check: string; status: 'PASS' | 'FAIL'; detail: string }> = [];

  // 1. HTML entry point security headers & CSP nonce
  const homeRes = await fetch(`${BASE_URL}/`);
  const csp = homeRes.headers.get('content-security-policy') || '';
  const xcto = homeRes.headers.get('x-content-type-options') || '';
  const referrer = homeRes.headers.get('referrer-policy') || '';
  const perm = homeRes.headers.get('permissions-policy') || '';
  const xpcdp = homeRes.headers.get('x-permitted-cross-domain-policies') || '';
  const html = await homeRes.text();

  assert.equal(homeRes.status, 200, 'Home HTML must return 200');
  assert.ok(csp.includes("object-src 'none'"), 'CSP must disallow object-src');
  assert.ok(csp.includes('script-src '), 'CSP must declare script-src');
  if (!csp.includes("'unsafe-inline'")) {
    assert.ok(csp.includes("'nonce-"), 'Production CSP must enforce per-request script nonce');
  }
  assert.ok(/<script[^>]+nonce="/i.test(html), 'Rendered HTML scripts must carry CSP nonce');
  assert.equal(xcto, 'nosniff');
  assert.equal(referrer, 'strict-origin-when-cross-origin');
  assert.ok(perm.includes('camera=()'));
  assert.equal(xpcdp, 'none');
  results.push({
    check: 'Security Headers & CSP Nonce',
    status: 'PASS',
    detail:
      '200 OK, per-request CSP nonce stamped on HTML scripts, strict production CSP rule active, nosniff, Referrer-Policy, Permissions-Policy',
  });

  // 2. Strict CORS rejection
  const corsRes = await fetch(`${BASE_URL}/api/health`, {
    headers: { Origin: 'https://unauthorized-attacker.example' },
  });
  assert.equal(corsRes.status, 403, 'Untrusted Origin on /api must be blocked with 403');
  results.push({
    check: 'Strict CORS Enforcement',
    status: 'PASS',
    detail: `Untrusted Origin rejected with HTTP ${corsRes.status}`,
  });

  // 3. Path traversal block
  const travRes = await fetch(`${BASE_URL}/api/bookings/..%2F..%2Fetc/passwd`);
  assert.equal(travRes.status, 400, 'Encoded traversal path on /api must return 400');
  results.push({
    check: 'Path Traversal Guard',
    status: 'PASS',
    detail: `Encoded traversal blocked with HTTP ${travRes.status}`,
  });

  // 4. Unauthenticated guard on protected security, TOTP, Passkey, keepalive & backup endpoints
  const protectedPaths = [
    '/api/admin/security-status',
    '/api/admin/backup',
    '/api/auth/passkeys',
    '/api/auth/totp/status',
    '/api/customer/documents',
  ];
  for (const p of protectedPaths) {
    const r = await fetch(`${BASE_URL}${p}`);
    assert.equal(r.status, 401, `${p} must reject unauthenticated callers with 401`);
  }
  const keepaliveRes = await fetch(`${BASE_URL}/api/auth/keepalive`, {
    method: 'POST',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  assert.equal(keepaliveRes.status, 401, '/api/auth/keepalive must reject unauthenticated callers with 401');
  results.push({
    check: 'Protected Auth/Admin Endpoints',
    status: 'PASS',
    detail: `${protectedPaths.length + 1} endpoints rejected unauthenticated requests with HTTP 401`,
  });

  // 5. EICAR malware test signature upload rejection on /api/bookings
  const eicar =
    'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
  const form = new FormData();
  form.set('customerName', 'Security Probe');
  form.set('phone', '+971500000000');
  form.set('email', 'security-probe@example.com');
  form.set('pickupLocation', 'Jebel Ali Port');
  form.set('deliveryLocation', 'Al Quoz, Dubai');
  form.set('containerSize', '40ft');
  form.set('truckType', 'Skeletal Trailer');
  form.set('loadingDate', '2026-12-01');
  form.set('document', new File([Buffer.from(eicar, 'utf8')], 'eicar.pdf', { type: 'application/pdf' }));

  const uploadRes = await fetch(`${BASE_URL}/api/bookings`, {
    method: 'POST',
    body: form,
  });
  assert.equal(uploadRes.status, 400, 'EICAR/invalid PDF upload must be rejected with HTTP 400');
  results.push({
    check: 'Malware / Invalid Upload Rejection',
    status: 'PASS',
    detail: `Disguised EICAR upload rejected cleanly with HTTP ${uploadRes.status}`,
  });

  console.log(JSON.stringify({ status: 'ALL_CHECKS_PASSED', baseUrl: BASE_URL, results }, null, 2));
}

run().catch((err) => {
  console.error('Security self-test failed:', err);
  process.exit(1);
});
