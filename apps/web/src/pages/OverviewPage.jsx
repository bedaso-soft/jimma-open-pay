import { useEffect, useMemo, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime, formatMinorAmount } from '../lib/format.js';

export const OverviewPage = ({
  accounts = [],
  selectedScope,
  navigate,
}) => {
  const [transactions, setTransactions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [connections, setConnections] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const scopeQuery = useMemo(() => {
    if (selectedScope.startsWith('workspace:')) {
      return `?workspaceId=${selectedScope.split(':')[1]}`;
    }
    if (selectedScope === 'personal') {
      const personal = accounts.find((acc) => acc.type === 'personal');
      return personal ? `?accountId=${personal.id}` : '';
    }
    return '';
  }, [selectedScope, accounts]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest(`/transactions${scopeQuery}`),
      apiRequest(`/payment-requests${scopeQuery}`),
      apiRequest(`/providers/connections${scopeQuery}`),
      apiRequest(`/reconciliation/runs${scopeQuery}`).catch(() => ({ runs: [] })),
    ])
      .then(([txRes, reqRes, connRes, reconRes]) => {
        if (!active) return;
        setTransactions(txRes.transactions || []);
        setRequests(reqRes.paymentRequests || []);
        setConnections(connRes.connections || []);
        setRuns(reconRes.runs || []);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load dashboard overview');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [scopeQuery]);

  const realCollectedMinor = transactions
    .filter((tx) => tx.status === 'verified' && !tx.isSimulated)
    .reduce((sum, tx) => sum + tx.amountMinor, 0);

  const simulatedCollectedMinor = transactions
    .filter((tx) => tx.status === 'verified' && tx.isSimulated)
    .reduce((sum, tx) => sum + tx.amountMinor, 0);

  const activeRequestsCount = requests.filter((r) => r.status === 'active').length;
  const openInvestigations = runs[0]?.summary?.needsInvestigation ?? 0;

  const destinationBreakdown = useMemo(() => {
    const map = new Map();
    for (const tx of transactions) {
      if (tx.status !== 'verified') continue;
      const destCode = tx.destination?.providerCode || tx.providerCode;
      const entry = map.get(destCode) || {
        providerCode: destCode,
        count: 0,
        realMinor: 0,
        simulatedMinor: 0,
      };
      entry.count += 1;
      if (tx.isSimulated) {
        entry.simulatedMinor += tx.amountMinor;
      } else {
        entry.realMinor += tx.amountMinor;
      }
      map.set(destCode, entry);
    }
    return [...map.values()];
  }, [transactions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Unified Payment Overview
          </h1>
          <p className="text-sm text-slate-500">
            Track verified collections, payment links, connected providers, and reconciliation status.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/payment-requests')}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            New Payment Request / QR
          </button>
          <button
            type="button"
            onClick={() => navigate('/providers')}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Connect Provider
          </button>
        </div>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Verified Collections (Real)
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatMinorAmount(realCollectedMinor, 'ETB')}
          </p>
          {simulatedCollectedMinor > 0 && (
            <p className="mt-1 text-xs text-violet-700">
              + {formatMinorAmount(simulatedCollectedMinor, 'ETB')} simulated test
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Active Payment Requests
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {activeRequestsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {requests.length} total created
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Connected Providers
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {connections.filter((c) => c.status === 'active').length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {connections.length} total connections
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Open Reconciliation Items
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {openInvestigations}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {runs.length} audit runs recorded
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Verified Transactions
            </h2>
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View all
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : transactions.length === 0 ? (
            <p className="text-sm text-slate-500">
              No verified transactions yet. Share a payment link or QR code to start collecting.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {tx.transactionReference}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tx.senderMethod?.providerCode || tx.providerCode} →{' '}
                      {tx.destination?.label ||
                        tx.destination?.providerCode ||
                        tx.providerCode}{' '}
                      • {formatDateTime(tx.verifiedAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-slate-900">
                      {formatMinorAmount(tx.amountMinor, tx.currency)}
                    </p>
                    <div className="mt-0.5 flex justify-end gap-1">
                      {tx.isSimulated && (
                        <StatusBadge value="simulated" label="Simulated" />
                      )}
                      <StatusBadge value={tx.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Accounts in Scope
            </h2>
            <button
              type="button"
              onClick={() => navigate('/workspaces')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Manage workspaces
            </button>
          </div>

          {accounts.length === 0 ? (
            <p className="text-sm text-slate-500">No accounts found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{acc.name}</p>
                    <p className="text-xs capitalize text-slate-500">
                      {acc.type} account • {acc.defaultCurrency}
                    </p>
                  </div>
                  <StatusBadge value={acc.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {destinationBreakdown.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Verified Collections by Receiver Provider
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {destinationBreakdown.map((item) => (
              <div
                key={item.providerCode}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {item.providerCode} ({item.count})
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatMinorAmount(item.realMinor, 'ETB')}
                </p>
                {item.simulatedMinor > 0 && (
                  <p className="mt-0.5 text-[11px] text-violet-700">
                    + {formatMinorAmount(item.simulatedMinor, 'ETB')} simulated
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
