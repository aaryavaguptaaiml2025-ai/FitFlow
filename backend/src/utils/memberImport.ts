import { parseCsv } from './csv.js';
import { computeMembershipStatus, getTodayDateString } from './dates.js';
import { AppError } from './errors.js';
import {
  canonicalizePhoneForMatch,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
  normalizeMemberName,
} from './validation.js';

export const MAX_CSV_IMPORT_ROWS = 1000;

export interface ImportPlanCandidate {
  id: string;
  name: string;
  price: number;
  is_active: boolean;
}

export interface ImportExistingMember {
  id: string;
  full_name: string;
  phone: string;
}

export type CsvImportRowAction = 'import' | 'skip_duplicate' | 'error';

export interface CsvImportPreviewRow {
  row_number: number;
  full_name: string;
  phone: string;
  plan_name: string;
  start_date: string;
  end_date: string;
  plan_id: string | null;
  plan_price: number | null;
  computed_status: 'active' | 'expiring_soon' | 'expired' | null;
  action: CsvImportRowAction;
  error: string | null;
}

export interface CsvImportPreviewResult {
  summary: {
    total_rows: number;
    valid_count: number;
    duplicate_count: number;
    error_count: number;
  };
  rows: CsvImportPreviewRow[];
}

export interface CsvImportRepo {
  generateMemberCode(gymId: string): Promise<string>;
  insertMember(payload: {
    gym_id: string;
    member_code: string;
    full_name: string;
    phone: string;
    is_active: true;
    current_status: string;
  }): Promise<{ id: string; member_code: string; full_name: string; phone: string }>;
  deleteMember(memberId: string): Promise<void>;
  insertMembership(payload: {
    gym_id: string;
    member_id: string;
    plan_id: string;
    plan_name_snapshot: string;
    fee_snapshot: number;
    start_date: string;
    end_date: string;
    status: string;
    is_renewal: false;
  }): Promise<{ id: string }>;
  syncGymStatuses(gymId: string): Promise<void>;
}

const HEADER_ALIASES: Record<string, 'full_name' | 'phone' | 'plan' | 'start_date' | 'end_date'> = {
  name: 'full_name',
  fullname: 'full_name',
  membername: 'full_name',
  phone: 'phone',
  phonenumber: 'phone',
  mobile: 'phone',
  mobilenumber: 'phone',
  contact: 'phone',
  contactnumber: 'phone',
  plan: 'plan',
  planname: 'plan',
  membershipplan: 'plan',
  latestplan: 'plan',
  startdate: 'start_date',
  start: 'start_date',
  enddate: 'end_date',
  end: 'end_date',
  expirydate: 'end_date',
  expiry: 'end_date',
};

function normalizeHeaderKey(header: string): string {
  return header.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Parses YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, or DD-MM-YYYY into YYYY-MM-DD.
 */
export function parseImportDate(raw: string): string | null {
  const trimmed = raw.trim().replace(/^'+/, '');
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return null;
}

function makeDuplicateKey(name: string, phone: string): string {
  return `${normalizeMemberName(name)}::${canonicalizePhoneForMatch(phone)}`;
}

/**
 * Parses, validates, and deduplicates CSV rows against the gym's plans and existing members.
 */
export function buildCsvImportPreview(params: {
  csvText: string;
  plans: ImportPlanCandidate[];
  existingMembers: ImportExistingMember[];
  expiringSoonDays?: number | null;
  today?: string;
}): CsvImportPreviewResult {
  let matrix: string[][];
  try {
    matrix = parseCsv(params.csvText);
  } catch (err) {
    throw new AppError(
      err instanceof Error ? err.message : 'Unable to parse CSV file.',
      400
    );
  }

  if (matrix.length < 2) {
    throw new AppError(
      'CSV must include a header row and at least one member row.',
      400
    );
  }

  const headers = matrix[0];
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_CSV_IMPORT_ROWS) {
    throw new AppError(
      `CSV import is limited to ${MAX_CSV_IMPORT_ROWS} rows per upload.`,
      400
    );
  }

  const colIndex: Partial<Record<'full_name' | 'phone' | 'plan' | 'start_date' | 'end_date', number>> = {};
  headers.forEach((h, idx) => {
    const mapped = HEADER_ALIASES[normalizeHeaderKey(h)];
    if (mapped && colIndex[mapped] === undefined) {
      colIndex[mapped] = idx;
    }
  });

  const requiredCols: Array<{ key: keyof typeof colIndex; label: string }> = [
    { key: 'full_name', label: 'name' },
    { key: 'phone', label: 'phone' },
    { key: 'plan', label: 'plan' },
    { key: 'start_date', label: 'start date' },
    { key: 'end_date', label: 'end date' },
  ];

  const missing = requiredCols.filter((c) => colIndex[c.key] === undefined).map((c) => c.label);
  if (missing.length > 0) {
    throw new AppError(
      `CSV is missing required column(s): ${missing.join(', ')}. Expected: name, phone, plan, start date, end date.`,
      400
    );
  }

  // Prefer active plans when matching by case-insensitive name
  const planByName = new Map<string, ImportPlanCandidate>();
  const sortedPlans = [...params.plans].sort((a, b) => Number(b.is_active) - Number(a.is_active));
  for (const plan of sortedPlans) {
    const key = plan.name.trim().toLowerCase();
    if (!planByName.has(key)) {
      planByName.set(key, plan);
    }
  }

  const existingKeys = new Set<string>();
  for (const m of params.existingMembers) {
    existingKeys.add(makeDuplicateKey(m.full_name, m.phone));
  }
  const seenCsvKeys = new Set<string>();

  const today = params.today ?? getTodayDateString();
  const expiringSoonDays = params.expiringSoonDays ?? 3;

  const rows: CsvImportPreviewRow[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;

  dataRows.forEach((cells, idx) => {
    const rowNumber = idx + 2; // 1-based line counting header row
    const rawName = (cells[colIndex.full_name!] ?? '').trim().replace(/\s+/g, ' ');
    const rawPhoneCell = (cells[colIndex.phone!] ?? '').trim().replace(/^'+/, '');
    const normalizedPhone = normalizeIndianPhone(rawPhoneCell);
    const rawPlan = (cells[colIndex.plan!] ?? '').trim();
    const rawStart = (cells[colIndex.start_date!] ?? '').trim();
    const rawEnd = (cells[colIndex.end_date!] ?? '').trim();

    const errors: string[] = [];

    if (rawName.length < 2 || rawName.length > 120) {
      errors.push('Name must be 2–120 characters');
    }

    if (!isValidIndianMobile(rawPhoneCell)) {
      errors.push(INDIAN_MOBILE_ERROR);
    }

    const matchedPlan = rawPlan ? planByName.get(rawPlan.toLowerCase()) ?? null : null;
    if (!rawPlan) {
      errors.push('Plan is required');
    } else if (!matchedPlan) {
      errors.push(`Plan "${rawPlan}" not found`);
    }

    const parsedStart = parseImportDate(rawStart);
    if (!parsedStart) {
      errors.push('Invalid start date (use YYYY-MM-DD or DD/MM/YYYY)');
    }

    const parsedEnd = parseImportDate(rawEnd);
    if (!parsedEnd) {
      errors.push('Invalid end date (use YYYY-MM-DD or DD/MM/YYYY)');
    }

    if (parsedStart && parsedEnd && parsedEnd < parsedStart) {
      errors.push('End date cannot be before start date');
    }

    if (errors.length > 0) {
      errorCount++;
      rows.push({
        row_number: rowNumber,
        full_name: rawName,
        phone: normalizedPhone || rawPhoneCell,
        plan_name: matchedPlan?.name ?? rawPlan,
        start_date: parsedStart ?? rawStart,
        end_date: parsedEnd ?? rawEnd,
        plan_id: matchedPlan?.id ?? null,
        plan_price: matchedPlan ? Number(matchedPlan.price) : null,
        computed_status: null,
        action: 'error',
        error: errors.join('; '),
      });
      return;
    }

    const dupKey = makeDuplicateKey(rawName, normalizedPhone);
    if (existingKeys.has(dupKey)) {
      duplicateCount++;
      rows.push({
        row_number: rowNumber,
        full_name: rawName,
        phone: normalizedPhone,
        plan_name: matchedPlan!.name,
        start_date: parsedStart!,
        end_date: parsedEnd!,
        plan_id: matchedPlan!.id,
        plan_price: Number(matchedPlan!.price),
        computed_status: null,
        action: 'skip_duplicate',
        error: 'Skipped: member with same phone and name already exists',
      });
      return;
    }

    if (seenCsvKeys.has(dupKey)) {
      duplicateCount++;
      rows.push({
        row_number: rowNumber,
        full_name: rawName,
        phone: normalizedPhone,
        plan_name: matchedPlan!.name,
        start_date: parsedStart!,
        end_date: parsedEnd!,
        plan_id: matchedPlan!.id,
        plan_price: Number(matchedPlan!.price),
        computed_status: null,
        action: 'skip_duplicate',
        error: 'Skipped: duplicate phone and name in CSV',
      });
      return;
    }

    seenCsvKeys.add(dupKey);
    validCount++;
    const computedStatus = computeMembershipStatus(parsedEnd!, today, expiringSoonDays);

    rows.push({
      row_number: rowNumber,
      full_name: rawName,
      phone: normalizedPhone,
      plan_name: matchedPlan!.name,
      start_date: parsedStart!,
      end_date: parsedEnd!,
      plan_id: matchedPlan!.id,
      plan_price: Number(matchedPlan!.price),
      computed_status: computedStatus,
      action: 'import',
      error: null,
    });
  });

  return {
    summary: {
      total_rows: rows.length,
      valid_count: validCount,
      duplicate_count: duplicateCount,
      error_count: errorCount,
    },
    rows,
  };
}

/**
 * Executes a validated CSV import: creates members and memberships for valid rows,
 * skips phone+name duplicates (and errored rows), and creates ZERO payment records.
 */
export async function executeCsvImport(
  repo: CsvImportRepo,
  params: {
    gymId: string;
    csvText: string;
    plans: ImportPlanCandidate[];
    existingMembers: ImportExistingMember[];
    expiringSoonDays?: number | null;
    today?: string;
  }
): Promise<{
  imported_count: number;
  skipped_duplicates: number;
  skipped_errors: number;
  members: Array<{ id: string; member_code: string; full_name: string; phone: string }>;
}> {
  const preview = buildCsvImportPreview(params);
  const rowsToImport = preview.rows.filter((r) => r.action === 'import');

  if (rowsToImport.length === 0) {
    throw new AppError('No valid non-duplicate rows to import.', 400);
  }

  const importedMembers: Array<{ id: string; member_code: string; full_name: string; phone: string }> = [];

  for (const row of rowsToImport) {
    const memberCode = await repo.generateMemberCode(params.gymId);
    const status = row.computed_status ?? 'active';

    const member = await repo.insertMember({
      gym_id: params.gymId,
      member_code: memberCode,
      full_name: row.full_name,
      phone: row.phone,
      is_active: true,
      current_status: status,
    });

    try {
      await repo.insertMembership({
        gym_id: params.gymId,
        member_id: member.id,
        plan_id: row.plan_id!,
        plan_name_snapshot: row.plan_name,
        fee_snapshot: row.plan_price!,
        start_date: row.start_date,
        end_date: row.end_date,
        status,
        is_renewal: false,
      });
    } catch (err) {
      await repo.deleteMember(member.id);
      throw err;
    }

    importedMembers.push(member);
  }

  await repo.syncGymStatuses(params.gymId);

  return {
    imported_count: importedMembers.length,
    skipped_duplicates: preview.summary.duplicate_count,
    skipped_errors: preview.summary.error_count,
    members: importedMembers,
  };
}
