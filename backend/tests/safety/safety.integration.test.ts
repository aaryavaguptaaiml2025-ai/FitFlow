import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

/**
 * End-to-end safety integration tests against a SEPARATE test Supabase project.
 *
 * Required environment variables:
 *   TEST_SUPABASE_URL
 *   TEST_SUPABASE_SERVICE_ROLE_KEY
 * Optional (recommended to verify direct PostgREST lockdown from migration 004):
 *   TEST_SUPABASE_ANON_KEY
 *
 * Safety guard: refuses to run if TEST_SUPABASE_URL is missing or matches
 * SUPABASE_URL in backend/.env.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../..');

function readBackendDotEnvUrl(): string | null {
  const envPath = path.join(backendDir, '.env');
  if (!fs.existsSync(envPath)) return null;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = /^SUPABASE_URL\s*=\s*(.+)$/.exec(trimmed);
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
    }
  }
  return null;
}

const testSupabaseUrl = process.env.TEST_SUPABASE_URL?.trim().replace(/\/+$/, '');
const testServiceRoleKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY?.trim();
const testAnonKey = process.env.TEST_SUPABASE_ANON_KEY?.trim();

if (!testSupabaseUrl || !testServiceRoleKey) {
  throw new Error(
    'Safety tests require TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY pointing to a SEPARATE test Supabase project.'
  );
}

const liveDotEnvUrl = readBackendDotEnvUrl();
if (liveDotEnvUrl && liveDotEnvUrl === testSupabaseUrl) {
  throw new Error(
    'REFUSING TO RUN: TEST_SUPABASE_URL matches SUPABASE_URL in backend/.env. Use a separate test Supabase project.'
  );
}

// Inject test Supabase config BEFORE importing app/env modules so dotenv does not load live creds.
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = testSupabaseUrl;
process.env.SUPABASE_SERVICE_ROLE_KEY = testServiceRoleKey;
if (testAnonKey) {
  process.env.SUPABASE_ANON_KEY = testAnonKey;
} else {
  delete process.env.SUPABASE_ANON_KEY;
}
process.env.FRONTEND_URL = 'http://localhost:5173';

const [{ createApp }, { supabaseAdmin }] = await Promise.all([
  import('../../src/app.js'),
  import('../../src/config/supabase.js'),
]);

interface ApiResponse {
  status: number;
  body: Record<string, any>;
}

async function apiCall(
  baseUrl: string,
  reqPath: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { status: res.status, body };
}

describe('FitFlow multi-tenant, suspension, and payment safety integration tests', () => {
  const runId = crypto.randomBytes(4).toString('hex');
  const password = `TestPass!${runId}99`;

  let server: http.Server;
  let baseUrl = '';

  let ownerAId = '';
  let ownerBId = '';
  let tokenA = '';
  let tokenB = '';

  let gymAId = '';
  let gymBId = '';
  const slugA = `test-gym-a-${runId}`;
  const slugB = `test-gym-b-${runId}`;

  let planAId = '';
  let planBId = '';
  let planBName = '';

  let memberAId = '';
  let memberBId = '';
  let paymentAId = '';
  let paymentA2Id = '';
  let paymentBId = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind test HTTP server');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const emailA = `owner-a-${runId}@fitflow-test.local`;
    const emailB = `owner-b-${runId}@fitflow-test.local`;

    const [{ data: authA, error: errAuthA }, { data: authB, error: errAuthB }] = await Promise.all([
      supabaseAdmin.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
        user_metadata: { full_name: 'Owner Alpha', role: 'owner' },
      }),
      supabaseAdmin.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
        user_metadata: { full_name: 'Owner Beta', role: 'owner' },
      }),
    ]);

    if (errAuthA || !authA.user) throw errAuthA ?? new Error('Failed to create ownerA auth user');
    if (errAuthB || !authB.user) throw errAuthB ?? new Error('Failed to create ownerB auth user');
    ownerAId = authA.user.id;
    ownerBId = authB.user.id;

    const [{ data: gymA, error: errGymA }, { data: gymB, error: errGymB }] = await Promise.all([
      supabaseAdmin
        .from('gyms')
        .insert({
          name: `Test Gym Alpha ${runId}`,
          slug: slugA,
          owner_email: emailA,
          is_active: true,
          status: 'active',
        })
        .select('id')
        .single(),
      supabaseAdmin
        .from('gyms')
        .insert({
          name: `Test Gym Beta ${runId}`,
          slug: slugB,
          owner_email: emailB,
          is_active: true,
          status: 'active',
        })
        .select('id')
        .single(),
    ]);

    if (errGymA || !gymA) throw errGymA ?? new Error('Failed to create gymA');
    if (errGymB || !gymB) throw errGymB ?? new Error('Failed to create gymB');
    gymAId = gymA.id;
    gymBId = gymB.id;

    await Promise.all([
      supabaseAdmin.from('users').insert([
        { id: ownerAId, gym_id: gymAId, full_name: 'Owner Alpha', email: emailA, role: 'owner' },
        { id: ownerBId, gym_id: gymBId, full_name: 'Owner Beta', email: emailB, role: 'owner' },
      ]),
      supabaseAdmin.from('gym_settings').insert([
        { gym_id: gymAId, member_id_prefix: 'GYMA' },
        { gym_id: gymBId, member_id_prefix: 'GYMB' },
      ]),
    ]);

    planBName = `Beta Secret Plan ${runId}`;
    const [{ data: pA, error: errPA }, { data: pB, error: errPB }] = await Promise.all([
      supabaseAdmin
        .from('membership_plans')
        .insert({
          gym_id: gymAId,
          name: `Alpha Plan ${runId}`,
          plan_type: 'monthly',
          duration_months: 1,
          price: 1000,
          is_active: true,
        })
        .select('id')
        .single(),
      supabaseAdmin
        .from('membership_plans')
        .insert({
          gym_id: gymBId,
          name: planBName,
          plan_type: 'monthly',
          duration_months: 1,
          price: 1500,
          is_active: true,
        })
        .select('id')
        .single(),
    ]);

    if (errPA || !pA) throw errPA ?? new Error('Failed to create planA');
    if (errPB || !pB) throw errPB ?? new Error('Failed to create planB');
    planAId = pA.id;
    planBId = pB.id;

    // Sign in both owners using anon or service key auth client to obtain real JWTs
    const authClient = createClient(testSupabaseUrl!, testAnonKey || testServiceRoleKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [{ data: sessA, error: signErrA }, { data: sessB, error: signErrB }] = await Promise.all([
      authClient.auth.signInWithPassword({ email: emailA, password }),
      authClient.auth.signInWithPassword({ email: emailB, password }),
    ]);

    if (signErrA || !sessA.session) throw signErrA ?? new Error('Failed to sign in ownerA');
    if (signErrB || !sessB.session) throw signErrB ?? new Error('Failed to sign in ownerB');
    tokenA = sessA.session.access_token;
    tokenB = sessB.session.access_token;

    // Register members via public QR endpoint and submit UTRs so payments are pending_verification
    const { getTodayDateString } = await import('../../src/utils/dates.js');
    const today = getTodayDateString();
    const numericSuffix = String(parseInt(runId, 16) % 1000000000).padStart(9, '0');

    const regA1 = await apiCall(baseUrl, `/api/public/gyms/${slugA}/register`, {
      method: 'POST',
      body: { full_name: 'Alice Member', phone: '9000000001', plan_id: planAId, start_date: today },
    });
    assert.equal(regA1.status, 201);
    memberAId = regA1.body.member.id;
    paymentAId = regA1.body.payment.id;

    const subA1 = await apiCall(baseUrl, `/api/public/payments/${regA1.body.submission_token}/submit`, {
      method: 'POST',
      body: { utr_number: `411${numericSuffix}` },
    });
    assert.equal(subA1.status, 200);

    const regA2 = await apiCall(baseUrl, `/api/public/gyms/${slugA}/register`, {
      method: 'POST',
      body: { full_name: 'Alice Two', phone: '9000000002', plan_id: planAId, start_date: today },
    });
    assert.equal(regA2.status, 201);
    paymentA2Id = regA2.body.payment.id;

    const subA2 = await apiCall(baseUrl, `/api/public/payments/${regA2.body.submission_token}/submit`, {
      method: 'POST',
      body: { utr_number: `422${numericSuffix}` },
    });
    assert.equal(subA2.status, 200);

    const regB = await apiCall(baseUrl, `/api/public/gyms/${slugB}/register`, {
      method: 'POST',
      body: { full_name: 'Bob Member', phone: '9000000003', plan_id: planBId, start_date: today },
    });
    assert.equal(regB.status, 201);
    memberBId = regB.body.member.id;
    paymentBId = regB.body.payment.id;

    const subB = await apiCall(baseUrl, `/api/public/payments/${regB.body.submission_token}/submit`, {
      method: 'POST',
      body: { utr_number: `433${numericSuffix}` },
    });
    assert.equal(subB.status, 200);
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    // Delete test gyms (cascades to users, settings, plans, members, memberships, payments)
    const gymIds = [gymAId, gymBId].filter(Boolean);
    if (gymIds.length > 0) {
      await supabaseAdmin.from('gyms').delete().in('id', gymIds);
    }
    for (const uid of [ownerAId, ownerBId].filter(Boolean)) {
      await supabaseAdmin.auth.admin.deleteUser(uid);
    }
  });

  it('proves Gym A cannot read or mutate any of Gym B data', async () => {
    // Members list & single member read
    const listA = await apiCall(baseUrl, '/api/members', { token: tokenA });
    assert.equal(listA.status, 200);
    const idsInA = (listA.body.members as Array<{ id: string }>).map((m) => m.id);
    assert.ok(idsInA.includes(memberAId));
    assert.ok(!idsInA.includes(memberBId));

    const getBAsA = await apiCall(baseUrl, `/api/members/${memberBId}`, { token: tokenA });
    assert.equal(getBAsA.status, 404);

    // Mutate / renew / delete Gym B member as Gym A
    const patchBAsA = await apiCall(baseUrl, `/api/members/${memberBId}`, {
      method: 'PATCH',
      token: tokenA,
      body: { full_name: 'Hacked Name' },
    });
    assert.equal(patchBAsA.status, 404);

    const renewBAsA = await apiCall(baseUrl, `/api/members/${memberBId}/renew`, {
      method: 'POST',
      token: tokenA,
      body: { plan_id: planAId, start_date: '2026-12-21', payment_status: 'paid', payment_method: 'cash' },
    });
    assert.equal(renewBAsA.status, 404);

    const delBAsA = await apiCall(baseUrl, `/api/members/${memberBId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delBAsA.status, 404);

    // Verify memberB is untouched in DB
    const { data: dbMemberB } = await supabaseAdmin
      .from('members')
      .select('full_name')
      .eq('id', memberBId)
      .single();
    assert.equal(dbMemberB?.full_name, 'Bob Member');

    // CSV import cannot resolve Gym B's plan
    const importBPlan = await apiCall(baseUrl, '/api/members/import/preview', {
      method: 'POST',
      token: tokenA,
      body: {
        csv: `name,phone,plan,start date,end date\nCross Tenant,9111111111,${planBName},2026-12-01,2026-12-31`,
      },
    });
    assert.equal(importBPlan.status, 200);
    assert.equal(importBPlan.body.summary.error_count, 1);

    // Plans isolation
    const patchPlanB = await apiCall(baseUrl, `/api/plans/${planBId}`, {
      method: 'PATCH',
      token: tokenA,
      body: { price: 1 },
    });
    assert.equal(patchPlanB.status, 404);

    // Payments isolation & cross-tenant approve/reject blocked
    const payListA = await apiCall(baseUrl, '/api/payments', { token: tokenA });
    assert.equal(payListA.status, 200);
    const payIdsA = (payListA.body.payments as Array<{ id: string }>).map((p) => p.id);
    assert.ok(!payIdsA.includes(paymentBId));

    const approveBAsA = await apiCall(baseUrl, `/api/payments/${paymentBId}/approve`, {
      method: 'POST',
      token: tokenA,
      body: {},
    });
    assert.equal(approveBAsA.status, 404);

    const rejectBAsA = await apiCall(baseUrl, `/api/payments/${paymentBId}/reject`, {
      method: 'POST',
      token: tokenA,
      body: { reason: 'Cross-tenant attempt' },
    });
    assert.equal(rejectBAsA.status, 404);

    const { data: dbPaymentB } = await supabaseAdmin
      .from('payments')
      .select('status')
      .eq('id', paymentBId)
      .single();
    assert.equal(dbPaymentB?.status, 'pending_verification');

    // Settings isolation
    const settingsA = await apiCall(baseUrl, '/api/settings', { token: tokenA });
    assert.equal(settingsA.status, 200);
    assert.equal(settingsA.body.gym.id, gymAId);
  });

  it('proves a payment cannot be approved twice (sequentially or concurrently)', async () => {
    // 1. Sequential double-approval check
    const firstApprove = await apiCall(baseUrl, `/api/payments/${paymentAId}/approve`, {
      method: 'POST',
      token: tokenA,
      body: {},
    });
    assert.equal(firstApprove.status, 200);
    assert.equal(firstApprove.body.result.payment_status, 'paid');

    const secondApprove = await apiCall(baseUrl, `/api/payments/${paymentAId}/approve`, {
      method: 'POST',
      token: tokenA,
      body: {},
    });
    assert.equal(secondApprove.status, 409);

    const rejectAfterPaid = await apiCall(baseUrl, `/api/payments/${paymentAId}/reject`, {
      method: 'POST',
      token: tokenA,
      body: { reason: 'Late rejection attempt' },
    });
    assert.equal(rejectAfterPaid.status, 400);

    // 2. Concurrent double-approval check (row lock FOR UPDATE)
    const [r1, r2] = await Promise.all([
      apiCall(baseUrl, `/api/payments/${paymentA2Id}/approve`, {
        method: 'POST',
        token: tokenA,
        body: {},
      }),
      apiCall(baseUrl, `/api/payments/${paymentA2Id}/approve`, {
        method: 'POST',
        token: tokenA,
        body: {},
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
  });

  it('proves suspended gyms are blocked on owner API, public QR routes, and direct PostgREST', async () => {
    const { error: suspendErr } = await supabaseAdmin
      .from('gyms')
      .update({
        status: 'suspended',
        is_active: false,
        suspended_reason: 'Safety test suspension',
      })
      .eq('id', gymBId);
    assert.equal(suspendErr, null);

    // Owner API routes must reject suspended gym with 403
    const ownerChecks = await Promise.all([
      apiCall(baseUrl, '/api/dashboard/overview', { token: tokenB }),
      apiCall(baseUrl, '/api/members', { token: tokenB }),
      apiCall(baseUrl, '/api/payments', { token: tokenB }),
      apiCall(baseUrl, '/api/settings', { token: tokenB }),
      apiCall(baseUrl, `/api/payments/${paymentBId}/approve`, {
        method: 'POST',
        token: tokenB,
        body: {},
      }),
    ]);

    for (const res of ownerChecks) {
      assert.equal(res.status, 403);
      assert.equal(res.body.details?.code, 'GYM_NOT_ACTIVE');
    }

    // Public QR page and registration must block suspended gym with 404
    const pubGet = await apiCall(baseUrl, `/api/public/gyms/${slugB}`);
    assert.equal(pubGet.status, 404);

    const pubPost = await apiCall(baseUrl, `/api/public/gyms/${slugB}/register`, {
      method: 'POST',
      body: {
        full_name: 'New Person',
        phone: '9000000099',
        plan_id: planBId,
        start_date: '2026-12-21',
      },
    });
    assert.equal(pubPost.status, 404);

    // If TEST_SUPABASE_ANON_KEY is provided, verify migration 004 blocks direct PostgREST bypass
    if (testAnonKey) {
      const restRes = await fetch(`${testSupabaseUrl}/rest/v1/gyms?id=eq.${gymBId}`, {
        method: 'PATCH',
        headers: {
          apikey: testAnonKey,
          Authorization: `Bearer ${tokenB}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'active', is_active: true }),
      });
      assert.ok(restRes.status === 401 || restRes.status === 403);

      const { data: stillSuspended } = await supabaseAdmin
        .from('gyms')
        .select('status, is_active')
        .eq('id', gymBId)
        .single();
      assert.equal(stillSuspended?.status, 'suspended');
      assert.equal(stillSuspended?.is_active, false);
    }
  });
});
