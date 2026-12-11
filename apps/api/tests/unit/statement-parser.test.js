import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatementCsv } from '../../src/modules/reconciliation/statement-parser.js';

describe('statement-parser', () => {
  it('parses Chapa/gateway CSV statements with major amounts and quoted fields', () => {
    const csv = [
      'tx_ref,amount,currency,status,note',
      '"jop_chapa_1001",250.50,ETB,success,"Coffee, washed"',
      'jop_chapa_1002,100,ETB,failed,Declined',
      'jop_chapa_1003,0.00,ETB,pending,Awaiting',
    ].join('\n');

    const records = parseStatementCsv(csv);
    assert.deepEqual(records, [
      {
        providerReference: 'jop_chapa_1001',
        amountMinor: 25050,
        currency: 'ETB',
        status: 'succeeded',
      },
      {
        providerReference: 'jop_chapa_1002',
        amountMinor: 10000,
        currency: 'ETB',
        status: 'failed',
      },
      {
        providerReference: 'jop_chapa_1003',
        amountMinor: 0,
        currency: 'ETB',
        status: 'pending',
      },
    ]);
  });

  it('parses integer amountMinor CSV columns', () => {
    const csv = [
      'providerReference,amountMinor,status',
      'mock_pay_1,50000,succeeded',
    ].join('\n');

    const records = parseStatementCsv(csv);
    assert.deepEqual(records, [
      {
        providerReference: 'mock_pay_1',
        amountMinor: 50000,
        currency: 'ETB',
        status: 'succeeded',
      },
    ]);
  });

  it('rejects missing columns or malformed rows with 400 ApiError', () => {
    assert.throws(
      () => parseStatementCsv('reference,status\nref_1,success'),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /amountMinor or amount/i);
        return true;
      }
    );

    assert.throws(
      () =>
        parseStatementCsv(
          'tx_ref,amount,status\nref_1,not-a-number,success'
        ),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /CSV line 2/i);
        return true;
      }
    );
  });
});
