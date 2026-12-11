import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime, formatMinorAmount } from '../lib/format.js';

export const ReconciliationPage = ({ accounts = [] }) => {
  const [runs, setRuns] = useState([]);
  const [selectedRun, setSelectedRun] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [catalogProviders, setCatalogProviders] = useState([]);
  const [runMode, setRunMode] = useState('provider_check');
  const [accountId, setAccountId] = useState('');
  const activeAccountId = accountId || accounts[0]?.id || '';
  const [providerCode, setProviderCode] = useState('');
  const [importProviderCode, setImportProviderCode] = useState('chapa');
  const [csvText, setCsvText] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const providerChoices =
    catalogProviders.length > 0
      ? catalogProviders.map((item) => item.code)
      : ['chapa', 'cbe', 'telebirr', 'open_payments', 'mock'];

  const loadRuns = useCallback(async () => {
    setError('');
    try {
      const [runsRes, auditRes] = await Promise.all([
        apiRequest('/reconciliation/runs'),
        apiRequest('/audit-logs?limit=25').catch(() => ({ events: [] })),
      ]);
      const list = runsRes.runs || [];
      setRuns(list);
      setAuditEvents(auditRes.events || []);
      setSelectedRun((prev) => {
        if (!prev) return list[0] || null;
        return list.find((item) => item.id === prev.id) || list[0] || null;
      });
    } catch (err) {
      setError(err.message || 'Failed to load reconciliation runs');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/reconciliation/runs'),
      apiRequest('/providers/catalog').catch(() => ({ providers: [] })),
      apiRequest('/audit-logs?limit=25').catch(() => ({ events: [] })),
    ])
      .then(([runsRes, catRes, auditRes]) => {
        if (!active) return;
        const list = runsRes.runs || [];
        setRuns(list);
        setCatalogProviders(catRes.providers || []);
        setAuditEvents(auditRes.events || []);
        setSelectedRun((prev) => prev || list[0] || null);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load reconciliation runs');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCsvFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setCsvText(content);
      setError('');
    } catch {
      setError('Could not read the selected CSV file');
    }
  };

  const handleRunReconciliation = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (runMode === 'statement_import' && !csvText.trim()) {
      setError('Upload or paste a provider CSV statement before running import');
      return;
    }

    try {
      const data = await apiRequest('/reconciliation/runs', {
        method: 'POST',
        body:
          runMode === 'statement_import'
            ? {
                accountId: activeAccountId,
                mode: 'statement_import',
                providerCode: importProviderCode,
                csvText,
              }
            : {
                accountId: activeAccountId,
                mode: 'provider_check',
                ...(providerCode ? { providerCode } : {}),
              },
      });
      setSelectedRun(data.run);
      setSuccess(
        runMode === 'statement_import'
          ? 'CSV statement reconciliation completed.'
          : 'Reconciliation run completed.'
      );
      await loadRuns();
    } catch (err) {
      setError(err.message || 'Could not execute reconciliation run');
    }
  };

  const handleResolveItem = async (itemId, resolutionStatus) => {
    if (!selectedRun) return;
    const note = resolutionNotes[itemId]?.trim();
    if (!note || note.length < 3) {
      setError('Enter an audit resolution note (at least 3 characters)');
      return;
    }

    setError('');
    setSuccess('');
    try {
      const data = await apiRequest(
        `/reconciliation/runs/${selectedRun.id}/items/${itemId}`,
        {
          method: 'PATCH',
          body: {
            resolutionStatus,
            resolutionNote: note,
          },
        }
      );
      setSelectedRun(data.run);
      setSuccess('Discrepancy resolution recorded.');
      await loadRuns();
    } catch (err) {
      setError(err.message || 'Failed to resolve item');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Reconciliation & Audit Trail
        </h1>
        <p className="text-sm text-slate-500">
          Compare recorded ledger transactions against authoritative provider statuses without silently altering financial records.
        </p>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />
      <AlertBanner
        type="success"
        message={success}
        onDismiss={() => setSuccess('')}
      />

      <form
        onSubmit={handleRunReconciliation}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
          <button
            type="button"
            onClick={() => setRunMode('provider_check')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              runMode === 'provider_check'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Live Provider Audit Check
          </button>
          <button
            type="button"
            onClick={() => setRunMode('statement_import')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              runMode === 'statement_import'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            CSV Statement Import
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="block text-xs font-medium text-slate-700">
              Account
            </label>
            <select
              required
              value={activeAccountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type})
                </option>
              ))}
            </select>
          </div>

          {runMode === 'provider_check' ? (
            <div className="w-48">
              <label className="block text-xs font-medium text-slate-700">
                Provider Filter
              </label>
              <select
                value={providerCode}
                onChange={(e) => setProviderCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Providers</option>
                {providerChoices.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="w-48">
              <label className="block text-xs font-medium text-slate-700">
                Statement Provider
              </label>
              <select
                value={importProviderCode}
                onChange={(e) => setImportProviderCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {providerChoices.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {runMode === 'statement_import'
              ? 'Run CSV Statement Audit'
              : 'Run Provider Audit Check'}
          </button>
        </div>

        {runMode === 'statement_import' && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700">
                Provider Statement CSV (columns: tx_ref/providerReference,
                amount/amountMinor, currency, status)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => void handleCsvFileChange(e)}
                  className="text-xs text-slate-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCsvText(
                      'tx_ref,amount,currency,status\njop_chapa_sample_1,250.00,ETB,success'
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                >
                  Load Sample CSV
                </button>
              </div>
            </div>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'tx_ref,amount,currency,status\njop_chapa_...,500.00,ETB,success'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
            />
          </div>
        )}
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Reconciliation Runs
          </h2>
          {runs.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No runs yet.</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {runs.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedRun(run)}
                  className={`flex w-full items-center justify-between py-3 text-left text-xs ${
                    selectedRun?.id === run.id ? 'bg-emerald-50/40' : ''
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {run.mode} ({run.summary.totalChecked} checked)
                    </p>
                    <p className="text-slate-500">
                      {formatDateTime(run.createdAt)}
                    </p>
                  </div>
                  <StatusBadge
                    value={
                      run.summary.needsInvestigation > 0 ? 'open' : 'matched'
                    }
                    label={`${run.summary.needsInvestigation} open`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          {!selectedRun ? (
            <p className="text-sm text-slate-500">
              Select or run a reconciliation audit to inspect items.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <StatusBadge
                  value="matched"
                  label={`Matched: ${selectedRun.summary.matched}`}
                />
                <StatusBadge
                  value="open"
                  label={`Open: ${selectedRun.summary.needsInvestigation}`}
                />
                <StatusBadge
                  value="amount_mismatch"
                  label={`Mismatches: ${selectedRun.summary.amountMismatches}`}
                />
                <StatusBadge
                  value="missing_in_ledger"
                  label={`Missing Ledger: ${selectedRun.summary.missingInLedger}`}
                />
              </div>

              {selectedRun.items.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No payment attempts or transactions found in this scope.
                </p>
              ) : (
                <div className="space-y-3">
                  {selectedRun.items.map((item) => (
                    <div
                      key={item.itemId}
                      className="rounded-xl border border-slate-200 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge value={item.classification} />
                          <span className="font-mono text-slate-700">
                            {item.providerReference || 'no-ref'}
                          </span>
                        </div>
                        <StatusBadge value={item.resolutionStatus} />
                      </div>

                      <p className="mt-2 text-slate-600">{item.notes}</p>
                      {item.expectedAmountMinor !== null && (
                        <p className="mt-1 text-slate-700">
                          Ledger:{' '}
                          {formatMinorAmount(
                            item.expectedAmountMinor,
                            item.currency
                          )}{' '}
                          {item.providerAmountMinor !== null &&
                            `• Provider: ${formatMinorAmount(
                              item.providerAmountMinor,
                              item.currency
                            )}`}
                        </p>
                      )}

                      {item.resolutionStatus === 'open' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={resolutionNotes[item.itemId] || ''}
                            onChange={(e) =>
                              setResolutionNotes((prev) => ({
                                ...prev,
                                [item.itemId]: e.target.value,
                              }))
                            }
                            placeholder="Audit note..."
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleResolveItem(item.itemId, 'resolved')
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white"
                          >
                            Mark Resolved
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleResolveItem(item.itemId, 'ignored')
                            }
                            className="rounded-lg border border-slate-300 px-3 py-1 font-semibold text-slate-700"
                          >
                            Ignore
                          </button>
                        </div>
                      )}

                      {item.resolutionNote && (
                        <p className="mt-2 text-[11px] text-slate-500">
                          Resolution note: {item.resolutionNote}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Security & Financial Audit Log
          </h2>
          <span className="text-xs text-slate-500">
            Latest {auditEvents.length} events
          </span>
        </div>

        {auditEvents.length === 0 ? (
          <p className="text-sm text-slate-500">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Timestamp</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                  <th className="px-3 py-2 font-semibold">Resource</th>
                  <th className="px-3 py-2 font-semibold">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditEvents.map((evt) => (
                  <tr key={evt.id}>
                    <td className="px-3 py-2 text-slate-500">
                      {formatDateTime(evt.createdAt)}
                    </td>
                    <td className="px-3 py-2 font-mono font-medium text-slate-900">
                      {evt.action}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {evt.resourceType}
                      {evt.resourceId ? ` (${evt.resourceId})` : ''}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{evt.actorType}</td>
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
