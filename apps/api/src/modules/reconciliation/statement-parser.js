import ApiError from '../../utils/ApiError.js';
import {
  assertSupportedCurrency,
  parseMajorDecimalToMinor,
} from '../../utils/money.js';

const MAX_STATEMENT_RECORDS = 500;

const STATUS_ALIASES = Object.freeze({
  succeeded: 'succeeded',
  success: 'succeeded',
  paid: 'succeeded',
  completed: 'succeeded',
  pending: 'pending',
  processing: 'pending',
  failed: 'failed',
  declined: 'failed',
  cancelled: 'failed',
  canceled: 'failed',
  reversed: 'reversed',
  refunded: 'refunded',
});

const parseCsvRows = (csvText) => {
  const cleaned = String(csvText ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw ApiError.badRequest('Malformed CSV: unclosed quoted field');
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
};

const normalizeHeaderKey = (header) =>
  String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

const findColumnIndex = (headers, candidates) => {
  for (const name of candidates) {
    const idx = headers.indexOf(name);
    if (idx !== -1) return idx;
  }
  return -1;
};

/**
 * Parses a provider statement CSV (Chapa/CBE/Telebirr/generic formats) into
 * normalized minor-unit records for reconciliation comparison.
 */
export const parseStatementCsv = (csvText) => {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw ApiError.badRequest(
      'CSV statement must include a header row and at least one data row'
    );
  }

  if (rows.length - 1 > MAX_STATEMENT_RECORDS) {
    throw ApiError.badRequest(
      `CSV statement exceeds maximum of ${MAX_STATEMENT_RECORDS} rows`
    );
  }

  const headers = rows[0].map(normalizeHeaderKey);
  const refIdx = findColumnIndex(headers, [
    'providerreference',
    'provider_reference',
    'tx_ref',
    'trx_ref',
    'reference',
  ]);
  const amountMinorIdx = findColumnIndex(headers, [
    'amountminor',
    'amount_minor',
  ]);
  const amountMajorIdx = findColumnIndex(headers, [
    'amount',
    'gross_amount',
    'amount_etb',
  ]);
  const statusIdx = findColumnIndex(headers, ['status', 'state']);
  const currencyIdx = findColumnIndex(headers, ['currency', 'curr']);

  if (refIdx === -1) {
    throw ApiError.badRequest(
      'CSV statement must contain a reference column (providerReference, tx_ref, or reference)'
    );
  }
  if (amountMinorIdx === -1 && amountMajorIdx === -1) {
    throw ApiError.badRequest(
      'CSV statement must contain either amountMinor or amount column'
    );
  }
  if (statusIdx === -1) {
    throw ApiError.badRequest('CSV statement must contain a status column');
  }

  const records = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const lineNum = i + 1;
    const providerReference = String(row[refIdx] ?? '').trim();
    if (!providerReference) {
      throw ApiError.badRequest(`CSV line ${lineNum}: missing provider reference`);
    }

    let amountMinor;
    if (amountMinorIdx !== -1 && String(row[amountMinorIdx] ?? '').trim() !== '') {
      const parsedMinor = Number(row[amountMinorIdx]);
      if (!Number.isSafeInteger(parsedMinor) || parsedMinor < 0) {
        throw ApiError.badRequest(
          `CSV line ${lineNum}: invalid integer amountMinor "${row[amountMinorIdx]}"`
        );
      }
      amountMinor = parsedMinor;
    } else {
      const rawMajor = row[amountMajorIdx];
      if (String(rawMajor ?? '').trim() === '0' || String(rawMajor ?? '').trim() === '0.00') {
        amountMinor = 0;
      } else {
        amountMinor = parseMajorDecimalToMinor(rawMajor);
      }
      if (amountMinor === null) {
        throw ApiError.badRequest(
          `CSV line ${lineNum}: invalid major amount "${rawMajor}"`
        );
      }
    }

    const rawStatus = String(row[statusIdx] ?? '').trim().toLowerCase();
    const status = STATUS_ALIASES[rawStatus];
    if (!status) {
      throw ApiError.badRequest(
        `CSV line ${lineNum}: unsupported status "${row[statusIdx]}"`
      );
    }

    const currency =
      currencyIdx !== -1 && String(row[currencyIdx] ?? '').trim()
        ? assertSupportedCurrency(row[currencyIdx])
        : 'ETB';

    records.push({
      providerReference,
      amountMinor,
      currency,
      status,
    });
  }

  return records;
};
