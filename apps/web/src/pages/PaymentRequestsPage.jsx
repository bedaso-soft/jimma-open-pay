import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { QrCodePreview } from '../components/QrCodePreview.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';
import {
  formatDateTime,
  formatMinorAmount,
  parseMajorInputToMinor,
} from '../lib/format.js';

export const PaymentRequestsPage = ({ accounts = [], navigate }) => {
  const [requests, setRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [accountId, setAccountId] = useState('');
  const activeAccountId = accountId || accounts[0]?.id || '';
  const [connections, setConnections] = useState([]);
  const [selectedConnectionIds, setSelectedConnectionIds] = useState(null);
  const [mode, setMode] = useState('dynamic');
  const [purpose, setPurpose] = useState('checkout');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [majorAmount, setMajorAmount] = useState('');
  const [majorTargetAmount, setMajorTargetAmount] = useState('');

  const activeConnections = connections.filter((conn) => conn.status === 'active');
  const effectiveAllowedIds =
    selectedConnectionIds === null
      ? activeConnections.map((conn) => conn.id)
      : selectedConnectionIds.filter((id) =>
          activeConnections.some((conn) => conn.id === id)
        );

  useEffect(() => {
    if (!activeAccountId) {
      return undefined;
    }

    let active = true;
    apiRequest(
      `/providers/connections?accountId=${encodeURIComponent(activeAccountId)}`
    )
      .then((data) => {
        if (active) {
          setConnections(data.connections || []);
        }
      })
      .catch(() => {
        if (active) {
          setConnections([]);
        }
      });

    return () => {
      active = false;
    };
  }, [activeAccountId]);

  const loadRequests = useCallback(async () => {
    try {
      const data = await apiRequest('/payment-requests');
      const list = data.paymentRequests || [];
      setRequests(list);
      setSelectedRequest((prev) => prev || list[0] || null);
    } catch (err) {
      setError(err.message || 'Failed to load payment requests');
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/payment-requests')
      .then((data) => {
        if (!active) return;
        const list = data.paymentRequests || [];
        setRequests(list);
        setSelectedRequest((prev) => prev || list[0] || null);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load payment requests');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const loadAttempts = async (requestId) => {
    try {
      const data = await apiRequest(`/payment-requests/${requestId}/attempts`);
      setAttempts(data.attempts || []);
    } catch (err) {
      setError(err.message || 'Failed to load attempts');
    }
  };

  const handleSelectRequest = (item) => {
    setSelectedRequest(item);
    void loadAttempts(item.id);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    let amountMinor = null;
    if (mode === 'dynamic' && majorAmount.trim()) {
      amountMinor = parseMajorInputToMinor(majorAmount);
      if (!amountMinor) {
        setError('Enter a valid amount in ETB (e.g. 250.00)');
        return;
      }
    } else if (mode === 'dynamic' && purpose === 'checkout') {
      setError('Dynamic checkout requests require an amount in ETB');
      return;
    }

    let targetAmountMinor = null;
    if (majorTargetAmount.trim()) {
      targetAmountMinor = parseMajorInputToMinor(majorTargetAmount);
      if (!targetAmountMinor) {
        setError('Enter a valid target amount in ETB');
        return;
      }
    }

    if (activeConnections.length > 0 && effectiveAllowedIds.length === 0) {
      setError('Select at least one receiving provider destination.');
      return;
    }

    try {
      const data = await apiRequest('/payment-requests', {
        method: 'POST',
        body: {
          accountId: activeAccountId,
          mode,
          purpose,
          title,
          description,
          currency: 'ETB',
          ...(amountMinor !== null ? { amountMinor } : {}),
          ...(targetAmountMinor !== null ? { targetAmountMinor } : {}),
          ...(activeConnections.length > 0
            ? { allowedConnectionIds: effectiveAllowedIds }
            : {}),
        },
      });
      setTitle('');
      setDescription('');
      setMajorAmount('');
      setMajorTargetAmount('');
      setSelectedConnectionIds(null);
      setSelectedRequest(data.paymentRequest);
      setAttempts([]);
      setSuccess('Payment request and QR code created.');
      await loadRequests();
    } catch (err) {
      setError(err.message || 'Could not create payment request');
    }
  };

  const handleCancel = async (requestId) => {
    setError('');
    setSuccess('');
    try {
      const data = await apiRequest(`/payment-requests/${requestId}`, {
        method: 'PATCH',
        body: { status: 'cancelled' },
      });
      setSelectedRequest(data.paymentRequest);
      setSuccess('Payment request cancelled.');
      await loadRequests();
    } catch (err) {
      setError(err.message || 'Could not cancel request');
    }
  };

  const handleCopyLink = async (publicCode) => {
    const localUrl = `${window.location.origin}/pay/${publicCode}`;
    try {
      await navigator.clipboard.writeText(localUrl);
      setSuccess(`Copied checkout link: ${localUrl}`);
    } catch {
      setSuccess(`Checkout URL: ${localUrl}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Payment Requests & QR Collection
        </h1>
        <p className="text-sm text-slate-500">
          Generate static QR codes, dynamic invoices, Care Funds, and Iqub Pot links.
        </p>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />
      <AlertBanner
        type="success"
        message={success}
        onDismiss={() => setSuccess('')}
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Create Request / QR
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Receiving Account
            </label>
            <select
              required
              value={activeAccountId}
              onChange={(e) => {
                setAccountId(e.target.value);
                setSelectedConnectionIds(null);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Receiving Provider Destinations
            </label>
            {activeConnections.length === 0 ? (
              <p className="mt-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                No active receiving providers connected to this account yet.
                Connect one in Providers so senders can pay.
              </p>
            ) : (
              <div className="mt-1 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                {activeConnections.map((conn) => {
                  const checked = effectiveAllowedIds.includes(conn.id);
                  return (
                    <label
                      key={conn.id}
                      className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            setSelectedConnectionIds((prev) => {
                              const current =
                                prev === null
                                  ? activeConnections.map((item) => item.id)
                                  : prev;
                              if (nextChecked) {
                                return current.includes(conn.id)
                                  ? current
                                  : [...current, conn.id];
                              }
                              return current.filter((id) => id !== conn.id);
                            });
                          }}
                        />
                        <span className="font-medium text-slate-900">
                          {conn.label}
                        </span>
                      </span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                        {conn.providerCode}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="dynamic">Dynamic Request</option>
                <option value="static">Static QR</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Use Case
              </label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="checkout">Market Checkout</option>
                <option value="care_fund">Care Fund</option>
                <option value="iqub_pot">Iqub Pot</option>
                <option value="personal_request">Personal Request</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Title
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Espresso & Roasted Beans"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {mode === 'dynamic' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Amount (ETB){purpose !== 'checkout' ? ' — optional' : ''}
              </label>
              <input
                type="text"
                inputMode="decimal"
                required={purpose === 'checkout'}
                value={majorAmount}
                onChange={(e) => setMajorAmount(e.target.value)}
                placeholder="250.00"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          {(purpose === 'care_fund' || purpose === 'iqub_pot') && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Collection Target (ETB, optional)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={majorTargetAmount}
                onChange={(e) => setMajorTargetAmount(e.target.value)}
                placeholder="5000.00"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Generate Payment Request & QR
          </button>
        </form>

        <div className="space-y-4 lg:col-span-3">
          {selectedRequest && (
            <div className="flex flex-wrap items-start justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="min-w-[220px] flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <StatusBadge value={selectedRequest.mode} />
                  <StatusBadge value={selectedRequest.purpose} />
                  <StatusBadge value={selectedRequest.status} />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedRequest.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Code: {selectedRequest.publicCode} • Collected:{' '}
                  <span className="font-semibold text-slate-900">
                    {formatMinorAmount(
                      selectedRequest.collectedAmountMinor,
                      selectedRequest.currency
                    )}
                  </span>{' '}
                  ({selectedRequest.successfulPaymentCount} paid)
                </p>
                <p className="text-xs text-slate-500">
                  Destinations:{' '}
                  {selectedRequest.allowedConnectionIds?.length > 0
                    ? selectedRequest.allowedConnectionIds
                        .map(
                          (id) =>
                            connections.find((conn) => conn.id === id)?.label ||
                            id
                        )
                        .join(', ')
                    : 'All active receiving providers for account'}
                </p>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/pay/${selectedRequest.publicCode}`)}
                    className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Open Guest Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyLink(selectedRequest.publicCode)
                    }
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Copy Checkout Link
                  </button>
                  {selectedRequest.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => void handleCancel(selectedRequest.id)}
                      className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {attempts.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-700">
                      Recent Payment Attempts ({attempts.length})
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {attempts.slice(0, 4).map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                        >
                          <span>
                            {att.payerLabel || att.providerCode} •{' '}
                            {formatMinorAmount(att.amountMinor, att.currency)}
                          </span>
                          <StatusBadge value={att.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <QrCodePreview
                value={`${window.location.origin}/pay/${selectedRequest.publicCode}`}
                size={165}
                label={selectedRequest.publicCode}
              />
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              All Payment Requests
            </h3>
            {requests.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No payment requests created yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {requests.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectRequest(item)}
                    className={`flex w-full items-center justify-between gap-3 py-3 text-left text-sm transition hover:bg-slate-50 ${
                      selectedRequest?.id === item.id ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.mode} • {item.purpose} •{' '}
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">
                        {item.amountMinor !== null
                          ? formatMinorAmount(item.amountMinor, item.currency)
                          : 'Payer Enters Amount'}
                      </p>
                      <StatusBadge value={item.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
