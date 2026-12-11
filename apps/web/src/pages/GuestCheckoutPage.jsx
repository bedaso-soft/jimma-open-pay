import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';
import {
  formatDateTime,
  formatMinorAmount,
  parseMajorInputToMinor,
} from '../lib/format.js';

const attemptStorageKey = (publicCode) => `jop_checkout_${publicCode}`;

const readSavedAttempt = (publicCode) => {
  try {
    const raw = sessionStorage.getItem(attemptStorageKey(publicCode));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeSavedAttempt = (publicCode, value) => {
  try {
    if (!value) {
      sessionStorage.removeItem(attemptStorageKey(publicCode));
      return;
    }
    sessionStorage.setItem(attemptStorageKey(publicCode), JSON.stringify(value));
  } catch {
    // Ignore sessionStorage restrictions in private browsing modes.
  }
};

export const GuestCheckoutPage = ({ publicCode, navigate }) => {
  const [checkout, setCheckout] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedRouteKey, setSelectedRouteKey] = useState('');
  const [senderWalletAddress, setSenderWalletAddress] = useState('');
  const [majorAmount, setMajorAmount] = useState('');
  const [payerLabel, setPayerLabel] = useState('');
  const [attempt, setAttempt] = useState(null);
  const [attemptToken, setAttemptToken] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const paymentOptions =
    checkout?.paymentOptions?.length > 0
      ? checkout.paymentOptions
      : (checkout?.availableProviders || []).map((provider) => ({
          routeKey: `${provider.providerCode}:${provider.connectionId}`,
          routeType:
            provider.providerCode === 'open_payments'
              ? 'interledger_open_payments'
              : 'direct',
          senderProviderCode: provider.providerCode,
          senderDisplayName:
            provider.providerCode === 'open_payments'
              ? 'Open Payments Wallet (Interledger)'
              : provider.label,
          supportsSenderWalletInput:
            provider.providerCode === 'open_payments',
          destinationConnectionId: provider.connectionId,
          destinationProviderCode: provider.providerCode,
          destinationLabel: provider.label,
          isSimulated: provider.isSimulated,
        }));

  const selectedOption =
    paymentOptions.find((option) => option.routeKey === selectedRouteKey) ||
    paymentOptions[0] ||
    null;

  const loadCheckout = useCallback(async () => {
    const data = await apiRequest(`/checkout/${publicCode}`, { auth: false });
    setCheckout(data.checkout);
  }, [publicCode]);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const data = await apiRequest(`/checkout/${publicCode}`, { auth: false });
        if (!active) return;

        setCheckout(data.checkout);

        const saved = readSavedAttempt(publicCode);
        if (saved?.attemptId && saved?.attemptToken) {
          try {
            const attRes = await apiRequest(
              `/checkout/${publicCode}/attempts/${saved.attemptId}`,
              {
                auth: false,
                headers: { 'X-Attempt-Token': saved.attemptToken },
              }
            );
            if (!active) return;
            setAttempt(attRes.attempt);
            setAttemptToken(saved.attemptToken);

            if (attRes.attempt?.status === 'succeeded') {
              const rcRes = await apiRequest(
                `/checkout/${publicCode}/attempts/${saved.attemptId}/receipt`,
                {
                  auth: false,
                  headers: { 'X-Attempt-Token': saved.attemptToken },
                }
              );
              if (active) {
                setReceipt(rcRes.receipt);
              }
            }
          } catch {
            writeSavedAttempt(publicCode, null);
          }
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Payment link not found');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [publicCode]);

  const fetchReceipt = async (targetAttemptId, token) => {
    const data = await apiRequest(
      `/checkout/${publicCode}/attempts/${targetAttemptId}/receipt`,
      {
        auth: false,
        headers: { 'X-Attempt-Token': token },
      }
    );
    setReceipt(data.receipt);
  };

  const handleInitiate = async (e) => {
    e.preventDefault();
    setError('');

    const isStaticOrFlexible =
      checkout.mode === 'static' || checkout.amountMinor === null;

    let amountMinor;
    if (isStaticOrFlexible) {
      amountMinor = parseMajorInputToMinor(majorAmount);
      if (!amountMinor) {
        setError('Enter a valid amount in ETB (up to 2 decimal places)');
        return;
      }
    }

    if (!selectedOption) {
      setError('No active payment route is available for this request');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `web-${crypto.randomUUID()}`;
      const data = await apiRequest(`/checkout/${publicCode}/attempts`, {
        method: 'POST',
        auth: false,
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          routeKey: selectedOption.routeKey,
          senderProviderCode: selectedOption.senderProviderCode,
          destinationConnectionId: selectedOption.destinationConnectionId,
          ...(selectedOption.supportsSenderWalletInput &&
          senderWalletAddress.trim()
            ? { senderWalletAddress: senderWalletAddress.trim() }
            : {}),
          ...(isStaticOrFlexible ? { amountMinor } : {}),
          ...(payerLabel.trim() ? { payerLabel: payerLabel.trim() } : {}),
        },
      });

      setAttempt(data.attempt);
      if (data.attemptAccessToken) {
        setAttemptToken(data.attemptAccessToken);
        writeSavedAttempt(publicCode, {
          attemptId: data.attempt.id,
          attemptToken: data.attemptAccessToken,
        });
      }
    } catch (err) {
      setError(err.message || 'Could not initiate payment attempt');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (mockOutcome) => {
    if (!attempt || !attemptToken) {
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest(
        `/checkout/${publicCode}/attempts/${attempt.id}/verify`,
        {
          method: 'POST',
          auth: false,
          headers: { 'X-Attempt-Token': attemptToken },
          body: mockOutcome ? { mockOutcome } : {},
        }
      );

      setAttempt(data.attempt);
      if (data.receipt) {
        setReceipt(data.receipt);
      } else if (data.attempt.status === 'succeeded') {
        await fetchReceipt(data.attempt.id, attemptToken);
      }
      await loadCheckout();
    } catch (err) {
      setError(err.message || 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="rounded-2xl bg-white px-6 py-5 text-sm text-slate-600 shadow-sm">
          Loading checkout details...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-xs font-bold text-white">
              JOP
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Jimma Open Pay</p>
              <p className="text-xs text-slate-500">Guest Checkout</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/login')}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Merchant Sign In
          </button>
        </div>

        <AlertBanner message={error} onDismiss={() => setError('')} />

        {checkout && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  {checkout.receiverDisplayName}
                </p>
                <h1 className="mt-1 text-xl font-bold text-slate-900">
                  {checkout.title}
                </h1>
                {checkout.description && (
                  <p className="mt-1 text-sm text-slate-600">
                    {checkout.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge value={checkout.purpose} />
                <StatusBadge value={checkout.status} />
              </div>
            </div>

            {checkout.amountMinor !== null && (
              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Requested Amount</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatMinorAmount(checkout.amountMinor, checkout.currency)}
                </p>
              </div>
            )}

            {!attempt && checkout.status === 'active' && (
              <form onSubmit={handleInitiate} className="mt-5 space-y-4">
                {(checkout.mode === 'static' || checkout.amountMinor === null) && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Amount ({checkout.currency})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={majorAmount}
                      onChange={(e) => setMajorAmount(e.target.value)}
                      placeholder="150.00"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Your Name / Reference (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={payerLabel}
                    onChange={(e) => setPayerLabel(e.target.value)}
                    placeholder="e.g. Chaltu G."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Select Payment Method & Route
                  </label>
                  {paymentOptions.length === 0 ? (
                    <p className="mt-2 text-sm text-rose-600">
                      No active payment providers are available for this request.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {paymentOptions.map((option) => (
                        <label
                          key={option.routeKey}
                          className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 transition ${
                            selectedOption?.routeKey === option.routeKey
                              ? 'border-emerald-500 bg-emerald-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="paymentOption"
                              value={option.routeKey}
                              checked={
                                selectedOption?.routeKey === option.routeKey
                              }
                              onChange={() =>
                                setSelectedRouteKey(option.routeKey)
                              }
                            />
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                Pay with {option.senderDisplayName}
                              </p>
                              <p className="text-xs text-slate-500">
                                Receiver destination: {option.destinationLabel} (
                                {option.destinationProviderCode}) • Route:{' '}
                                {option.routeType === 'interledger_open_payments'
                                  ? 'Interledger Open Payments'
                                  : option.routeType === 'chapa_gateway'
                                    ? 'Chapa Gateway'
                                    : 'Direct'}
                              </p>
                            </div>
                          </div>

                          {option.isSimulated && (
                            <StatusBadge
                              value="simulated"
                              label="Simulated / Dev Only"
                            />
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {selectedOption?.supportsSenderWalletInput && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Your Wallet Address (optional)
                    </label>
                    <input
                      type="url"
                      value={senderWalletAddress}
                      onChange={(e) => setSenderWalletAddress(e.target.value)}
                      placeholder="https://wallet.interledger-test.dev/your-wallet"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || paymentOptions.length === 0}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Initiating...' : 'Proceed to Pay'}
                </button>
              </form>
            )}

            {!attempt && checkout.status !== 'active' && (
              <p className="mt-5 text-sm text-slate-600">
                This payment request is currently{' '}
                <span className="font-semibold">{checkout.status}</span> and
                cannot accept new attempts.
              </p>
            )}

            {attempt && !receipt && (
              <div className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">
                    Payment Attempt Status
                  </span>
                  <div className="flex items-center gap-2">
                    {attempt.isSimulated && (
                      <StatusBadge value="simulated" label="Simulated" />
                    )}
                    <StatusBadge value={attempt.status} />
                  </div>
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <p>
                    Amount:{' '}
                    <span className="font-semibold text-slate-900">
                      {formatMinorAmount(attempt.amountMinor, attempt.currency)}
                    </span>
                  </p>
                  <p>
                    Sender Method:{' '}
                    {attempt.senderMethod?.providerCode || attempt.providerCode}
                    {attempt.senderMethod?.walletAddress
                      ? ` (${attempt.senderMethod.walletAddress})`
                      : ''}
                  </p>
                  <p>
                    Destination:{' '}
                    {attempt.destination?.label ||
                      attempt.destination?.providerCode ||
                      attempt.providerCode}
                    {attempt.destination?.providerCode
                      ? ` (${attempt.destination.providerCode})`
                      : ''}
                  </p>
                  <p>Route: {attempt.routeType || 'direct'}</p>
                  <p className="break-all">
                    Reference: {attempt.providerReference}
                  </p>
                  {attempt.instructions && (
                    <p className="pt-1 text-slate-700">{attempt.instructions}</p>
                  )}
                  {attempt.checkoutUrl && (
                    <p className="pt-1">
                      <a
                        href={attempt.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                      >
                        Open Provider Checkout Page
                      </a>
                    </p>
                  )}
                </div>

                {attempt.status === 'pending' && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleVerify()}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      Verify Authoritative Status
                    </button>

                    {attempt.isSimulated && (
                      <>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleVerify('succeeded')}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Simulate Paid (Mock)
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleVerify('failed')}
                          className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          Simulate Declined (Mock)
                        </button>
                      </>
                    )}
                  </div>
                )}

                {attempt.status === 'failed' && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-rose-700">
                      {attempt.failureReason || 'Payment attempt failed'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        writeSavedAttempt(publicCode, null);
                        setAttempt(null);
                        setAttemptToken('');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Try Another Payment
                    </button>
                  </div>
                )}
              </div>
            )}

            {receipt && (
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                      Digital Receipt
                    </p>
                    <p className="text-base font-bold text-slate-900">
                      {receipt.receiptNumber}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {receipt.isSimulated && (
                      <StatusBadge value="simulated" label="Simulated Test" />
                    )}
                    <StatusBadge value={receipt.status} />
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Paid Amount</dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-900">
                      {formatMinorAmount(receipt.amountMinor, receipt.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Verified At</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {formatDateTime(receipt.verifiedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Receiver</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {receipt.receiverDisplayName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Sender Method</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {receipt.senderMethod?.providerCode ||
                        receipt.providerCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Destination</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {receipt.destination?.label ||
                        receipt.destination?.providerCode ||
                        receipt.providerCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Route</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {receipt.routeType || 'direct'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">Provider Reference</dt>
                    <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-700">
                      {receipt.providerReference}
                    </dd>
                  </div>
                </dl>

                {checkout.allowMultiplePayments && (
                  <button
                    type="button"
                    onClick={() => {
                      writeSavedAttempt(publicCode, null);
                      setAttempt(null);
                      setAttemptToken('');
                      setReceipt(null);
                    }}
                    className="mt-4 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    Make Another Contribution
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
