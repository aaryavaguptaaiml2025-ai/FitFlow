import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSchemaChecker,
  REQUIRED_SCHEMA_CHECKS,
  SCHEMA_CHECK_CACHE_TTL_MS,
  type SchemaCheckClient,
} from '../src/utils/schemaCheck.js';

function makeMockClient(missing: Set<string> = new Set()) {
  const calls: Array<{ table: string; select: string; limit: number }> = [];

  const client: SchemaCheckClient = {
    from(table: string) {
      return {
        select(columns: string) {
          return {
            async limit(count: number) {
              calls.push({ table, select: columns, limit: count });
              const key = REQUIRED_SCHEMA_CHECKS.find(
                (c) => c.table === table && c.select === columns
              )?.label;
              if (key && missing.has(key)) {
                return { error: { message: 'missing', code: '42703' } };
              }
              return { error: null };
            },
          };
        },
      };
    },
  };

  return { client, calls };
}

describe('Database schema health checker', () => {
  it('checks all required columns and tables with limit(0) and returns true when present', async () => {
    const { client, calls } = makeMockClient();
    const warnings: string[] = [];
    const check = createSchemaChecker(client, { warn: (m) => warnings.push(m) });

    const ok = await check();
    assert.equal(ok, true);
    assert.equal(calls.length, REQUIRED_SCHEMA_CHECKS.length);
    for (const c of calls) {
      assert.equal(c.limit, 0);
    }
    assert.equal(warnings.length, 0);
  });

  it('returns false and logs missing items server-side when any column or table is missing', async () => {
    const missing = new Set(['members.photo_path', 'access_qr_tokens']);
    const { client } = makeMockClient(missing);
    const warnings: string[] = [];
    const check = createSchemaChecker(client, { warn: (m) => warnings.push(m) });

    const ok = await check();
    assert.equal(ok, false);
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes('members.photo_path'));
    assert.ok(warnings[0].includes('access_qr_tokens'));
    assert.ok(!warnings[0].includes('access_devices'));
  });

  it('caches the result for 60 seconds and re-checks after expiry', async () => {
    let nowMs = 1_000_000;
    const missing = new Set(['access_logs.scan_type']);
    const { client, calls } = makeMockClient(missing);
    const warnings: string[] = [];
    const check = createSchemaChecker(client, {
      now: () => nowMs,
      warn: (m) => warnings.push(m),
    });

    assert.equal(await check(), false);
    assert.equal(calls.length, REQUIRED_SCHEMA_CHECKS.length);

    // Within 60s TTL -> uses cached result, no extra queries or warnings
    nowMs += SCHEMA_CHECK_CACHE_TTL_MS - 1;
    assert.equal(await check(), false);
    assert.equal(calls.length, REQUIRED_SCHEMA_CHECKS.length);
    assert.equal(warnings.length, 1);

    // After migration applied & TTL expired -> re-checks and returns true
    missing.clear();
    nowMs += 1;
    assert.equal(await check(), true);
    assert.equal(calls.length, REQUIRED_SCHEMA_CHECKS.length * 2);
  });
});
