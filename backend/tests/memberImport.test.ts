import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/utils/csv.js';
import { AppError } from '../src/utils/errors.js';
import {
  buildCsvImportPreview,
  executeCsvImport,
  parseImportDate,
  type CsvImportRepo,
} from '../src/utils/memberImport.js';

const plans = [
  { id: 'plan-monthly', name: 'Monthly Basic', price: 1200, is_active: true },
  { id: 'plan-yearly', name: 'Yearly Pro', price: 10000, is_active: true },
];

const existingMembers = [
  { id: 'm-existing', full_name: 'Rahul Sharma', phone: '+91 98765-43210' },
];

describe('CSV import parsing, validation, and duplicate skipping', () => {
  it('parses RFC 4180 CSV with BOM, quoted commas, and CRLF', () => {
    const rows = parseCsv('\uFEFFname,phone,plan\r\n"Sharma, Rahul",9876543210,Monthly Basic\r\n');
    assert.deepEqual(rows, [
      ['name', 'phone', 'plan'],
      ['Sharma, Rahul', '9876543210', 'Monthly Basic'],
    ]);
  });

  it('parses ISO and DD/MM/YYYY dates and rejects invalid calendar dates', () => {
    assert.equal(parseImportDate('2026-12-01'), '2026-12-01');
    assert.equal(parseImportDate('01/12/2026'), '2026-12-01');
    assert.equal(parseImportDate('15-02-2026'), '2026-02-15');
    assert.equal(parseImportDate('2026-02-30'), null);
    assert.equal(parseImportDate('not-a-date'), null);
  });

  it('requires name, phone, plan, start date, and end date columns', () => {
    assert.throws(
      () =>
        buildCsvImportPreview({
          csvText: 'name,phone,plan\nAmit,9876543211,Monthly Basic',
          plans,
          existingMembers: [],
          today: '2026-12-21',
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 400
    );
  });

  it('previews per-row errors and skips phone+name duplicates without skipping family members', () => {
    const csvText = [
      'name,phone,plan,start date,end date',
      'rahul sharma,9876543210,Monthly Basic,2026-12-01,2026-12-31', // duplicate of existing member
      'Priya Sharma,+91 98765-43210,Monthly Basic,2026-12-01,2026-12-31', // same phone, different name -> valid, stored as 10-digit!
      'Priya Sharma,+919876543210,Monthly Basic,2026-12-01,2026-12-31', // duplicate inside CSV
      'Broken User,5123456789,Unknown Plan,2026-12-20,2026-12-10', // invalid Indian prefix + unknown plan + date order
      'Expired Member,9988776655,yearly pro,01/11/2026,30/11/2026', // valid expired
    ].join('\n');

    const preview = buildCsvImportPreview({
      csvText,
      plans,
      existingMembers,
      expiringSoonDays: 3,
      today: '2026-12-21',
    });

    assert.deepEqual(preview.summary, {
      total_rows: 5,
      valid_count: 2,
      duplicate_count: 2,
      error_count: 1,
    });

    assert.equal(preview.rows[0].action, 'skip_duplicate');
    assert.equal(preview.rows[1].action, 'import');
    assert.equal(preview.rows[1].phone, '9876543210');
    assert.equal(preview.rows[1].computed_status, 'active');
    assert.equal(preview.rows[2].action, 'skip_duplicate');
    assert.equal(preview.rows[3].action, 'error');
    assert.match(preview.rows[3].error!, /Indian mobile/i);
    assert.match(preview.rows[3].error!, /Plan "Unknown Plan" not found/);
    assert.match(preview.rows[3].error!, /End date cannot be before start date/);
    assert.equal(preview.rows[4].action, 'import');
    assert.equal(preview.rows[4].computed_status, 'expired');
  });

  it('imports valid members and memberships while creating zero payment records', async () => {
    const insertedMembers: Array<Record<string, unknown>> = [];
    const insertedMemberships: Array<Record<string, unknown>> = [];
    let syncedGymId: string | null = null;
    let seq = 0;

    const repo: CsvImportRepo = {
      async generateMemberCode() {
        seq++;
        return `GYM-000${seq}`;
      },
      async insertMember(payload) {
        insertedMembers.push(payload);
        return {
          id: `mem-${seq}`,
          member_code: payload.member_code,
          full_name: payload.full_name,
          phone: payload.phone,
        };
      },
      async deleteMember() {},
      async insertMembership(payload) {
        insertedMemberships.push(payload);
        return { id: `ms-${seq}` };
      },
      async syncGymStatuses(gymId) {
        syncedGymId = gymId;
      },
    };

    const csvText = [
      'Name,Phone,Plan,Start Date,End Date',
      'Rahul Sharma,9876543210,Monthly Basic,2026-12-01,2026-12-31',
      'Anita Verma,9123456789,Monthly Basic,2026-12-15,2027-01-14',
      'Bad Row,9123456780,Missing Plan,2026-12-15,2027-01-14',
    ].join('\n');

    const res = await executeCsvImport(repo, {
      gymId: 'gym-1',
      csvText,
      plans,
      existingMembers,
      today: '2026-12-21',
    });

    assert.equal(res.imported_count, 1);
    assert.equal(res.skipped_duplicates, 1);
    assert.equal(res.skipped_errors, 1);
    assert.equal(insertedMembers.length, 1);
    assert.equal(insertedMembers[0].full_name, 'Anita Verma');
    assert.equal(insertedMemberships.length, 1);
    assert.equal(insertedMemberships[0].plan_id, 'plan-monthly');
    assert.equal(insertedMemberships[0].is_renewal, false);
    assert.equal(syncedGymId, 'gym-1');
  });
});
