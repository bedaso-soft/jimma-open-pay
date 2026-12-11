import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';
import {
  formatDateTime,
  formatMinorAmount,
  parseMajorInputToMinor,
} from '../lib/format.js';

export const TransactionsPage = () => {
  const [transactions, setTransactions] = useState([]);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundMajorAmount, setRefundMajorAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [providerFilter, setProviderFilter] = useState('');
  const [simulatedFilter, setSimulatedFilter] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const buildFilterQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (providerFilter) params.set('providerCode', providerFilter);
    if (simulatedFilter) params.set('isSimulated', simulatedFilter);
    return params.toString() ? `?${params.toString()}` : '';
  }, [providerFilter, simulatedFilter]);

  const reloadTransactions = useCallback(async () => {
    try {
      const data = await apiRequest(`/transactions${buildFilterQuery()}`);
      setTransactions(data.transactions || []);
    } catch (err) {
      setError(err.message || 'Failed to load transactions');
    }
  }, [buildFilterQuery]);

  useEffect(() => {
    let active = true;
    apiRequest(`/transactions${buildFilterQuery()}`)
      .then((data) => {
        if (active) {
          setTransactions(data.transactions || []);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load transactions');
        }
      });

    return () => {
      active = false;
    };
  }, [buildFilterQuery]);

  const handleOpenRefund = (tx) => {
    const remainingMinor = tx.amountMinor - (tx.refundedAmountMinor ?? 0);
    setRefundTarget(tx);
    setRefundMajorAmount((remainingMinor / 100).toFixed(2));
    setRefundReason('');
    setError('');
    setSuccess('');
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;

    const amountMinor = parseMajorInputToMinor(refundMajorAmount);
    if (!amountMinor) {
      setError('Enter a valid refund amount in ETB');
      return;
    }

    setError('');
    setSuccess('');
    setSubmittingRefund(true);
    try {
      const data = await apiRequest(`/transactions/${refundTarget.id}/refund`, {
        method: 'POST',
        body: {
          amountMinor,
          ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
        },
      });
      setSuccess(
        `Refund ${data.refund?.refundReference || ''} recorded cleanly.`
      );
      setRefundTarget(null);
      await reloadTransactions();
    } catch (err) {
      setError(err.message || 'Could not process refund');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const handleOpenReceipt = async (receiptId) => {
    if (!receiptId) return;
    setError('');
    try {
      const data = await apiRequest(`/receipts/${receiptId}`);
      setSelectedReceipt(data.receipt);
    } catch (err) {
      setError(err.message || 'Could not load receipt');
    }
  };

  const handleDownloadCsv = () => {
    const escapeCell = (value) => {
      const str = String(value ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Transaction Reference',
      'Sender Method',
      'Destination Label',
      'Destination Provider',
      'Route Type',
      'Amount (ETB)',
      'Refunded (ETB)',
      'Currency',
      'Verification Source',
      'Status',
      'Simulated',
      'Verified At',
    ];

    const rows = transactions.map((tx) => [
      tx.transactionReference,
      tx.senderMethod?.providerCode || tx.providerCode,
      tx.destination?.label || '',
      tx.destination?.providerCode || tx.providerCode,
      tx.routeType || 'direct',
      (tx.amountMinor / 100).toFixed(2),
      ((tx.refundedAmountMinor ?? 0) / 100).toFixed(2),
      tx.currency,
      tx.verificationSource,
      tx.status,
      tx.isSimulated ? 'yes' : 'no',
      tx.verifiedAt || '',
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCell).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jimma-open-pay-transactions.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Verified Transactions & Receipts
          </h1>
          <p className="text-sm text-slate-500">
            Immutable ledger entries verified by authoritative providers. Simulated records are explicitly flagged.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="">All Providers</option>
            <option value="chapa">chapa</option>
            <option value="cbe">cbe</option>
            <option value="telebirr">telebirr</option>
            <option value="open_payments">open_payments</option>
            <option value="mock">mock</option>
          </select>

          <select
            value={simulatedFilter}
            onChange={(e) => setSimulatedFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="">Real + Simulated</option>
            <option value="false">Real Only</option>
            <option value="true">Simulated Only</option>
          </select>

          <button
            type="button"
            disabled={transactions.length === 0}
            onClick={handleDownloadCsv}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Download CSV
          </button>
        </div>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />
      <AlertBanner
        type="success"
        message={success}
        onDismiss={() => setSuccess('')}
      />

      {refundTarget && (
        <form
          onSubmit={handleRefundSubmit}
          className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                Issue Provider Refund
              </p>
              <h2 className="text-base font-bold text-slate-900">
                {refundTarget.transactionReference} (
                {formatMinorAmount(
                  refundTarget.amountMinor -
                    (refundTarget.refundedAmountMinor ?? 0),
                  refundTarget.currency
                )}{' '}
                remaining)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setRefundTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Refund Amount ({refundTarget.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={refundMajorAmount}
                onChange={(e) => setRefundMajorAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Reason (optional)
              </label>
              <input
                type="text"
                minLength={3}
                maxLength={300}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Customer cancellation or duplicate payment"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={submittingRefund}
              className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {submittingRefund ? 'Refunding...' : 'Confirm Refund'}
            </button>
          </div>
        </form>
      )}

      {selectedReceipt && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Digital Receipt
              </p>
              <h2 className="text-lg font-bold text-slate-900">
                {selectedReceipt.receiptNumber}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedReceipt(null)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
            >
              Close
            </button>
          </div>

          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Request</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedReceipt.requestTitle}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Amount</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {formatMinorAmount(
                  selectedReceipt.amountMinor,
                  selectedReceipt.currency
                )}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Verification Source</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedReceipt.verificationSource}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Sender Method</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedReceipt.senderMethod?.providerCode ||
                  selectedReceipt.providerCode}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Destination</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedReceipt.destination?.label ||
                  selectedReceipt.destination?.providerCode ||
                  selectedReceipt.providerCode}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Route</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedReceipt.routeType || 'direct'}
              </dd>
            </div>
          </dl>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {transactions.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No verified transactions match the current filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold">
                    Sender → Destination
                  </th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 font-semibold">Verified At</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {tx.transactionReference}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>
                        {tx.senderMethod?.providerCode || tx.providerCode} →{' '}
                        {tx.destination?.label ||
                          tx.destination?.providerCode ||
                          tx.providerCode}
                        {tx.isSimulated && (
                          <span className="ml-1.5">
                            <StatusBadge value="simulated" label="Mock" />
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {tx.routeType || 'direct'}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <div>{formatMinorAmount(tx.amountMinor, tx.currency)}</div>
                      {(tx.refundedAmountMinor ?? 0) > 0 && (
                        <div className="text-[11px] font-medium text-amber-700">
                          Refunded:{' '}
                          {formatMinorAmount(
                            tx.refundedAmountMinor,
                            tx.currency
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {tx.verificationSource}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDateTime(tx.verifiedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={tx.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-3">
                        {tx.receiptId ? (
                          <button
                            type="button"
                            onClick={() => void handleOpenReceipt(tx.receiptId)}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            View Receipt
                          </button>
                        ) : (
                          '—'
                        )}
                        {tx.status === 'verified' && (
                          <button
                            type="button"
                            onClick={() => handleOpenRefund(tx)}
                            className="font-semibold text-amber-700 hover:underline"
                          >
                            Refund
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
