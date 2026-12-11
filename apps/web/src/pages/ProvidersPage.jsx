import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';

export const ProvidersPage = ({ accounts = [] }) => {
  const [catalog, setCatalog] = useState([]);
  const [connections, setConnections] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [accountId, setAccountId] = useState('');
  const activeAccountId = accountId || accounts[0]?.id || '';
  const [providerCode, setProviderCode] = useState('mock');
  const activeProviderCode =
    catalog.length === 0 || catalog.some((item) => item.code === providerCode)
      ? providerCode
      : catalog[0].code;
  const [label, setLabel] = useState('');
  const [mockOutcome, setMockOutcome] = useState('pending');
  const [walletAddress, setWalletAddress] = useState('');
  const [clientWalletAddress, setClientWalletAddress] = useState('');
  const [keyId, setKeyId] = useState('');
  const [privateKeyPem, setPrivateKeyPem] = useState('');
  const [discoveredWallet, setDiscoveredWallet] = useState(null);
  const [chapaSecretKey, setChapaSecretKey] = useState('');
  const [chapaWebhookSecret, setChapaWebhookSecret] = useState('');
  const [chapaApiBaseUrl, setChapaApiBaseUrl] = useState('');
  const [chapaReturnUrl, setChapaReturnUrl] = useState('');
  const [cbeAccountNumber, setCbeAccountNumber] = useState('');
  const [cbeAccountHolderName, setCbeAccountHolderName] = useState('');
  const [telebirrShortCode, setTelebirrShortCode] = useState('');
  const [telebirrMerchantName, setTelebirrMerchantName] = useState('');
  const [telebirrReceivePhone, setTelebirrReceivePhone] = useState('');
  const [sandboxWebhookSecret, setSandboxWebhookSecret] = useState('');

  const loadProviders = useCallback(async () => {
    try {
      const [catRes, connRes] = await Promise.all([
        apiRequest('/providers/catalog'),
        apiRequest('/providers/connections'),
      ]);
      setCatalog(catRes.providers || []);
      setConnections(connRes.connections || []);
    } catch (err) {
      setError(err.message || 'Failed to load providers');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/providers/catalog'),
      apiRequest('/providers/connections'),
    ])
      .then(([catRes, connRes]) => {
        if (!active) return;
        setCatalog(catRes.providers || []);
        setConnections(connRes.connections || []);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load providers');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDiscoverWallet = async () => {
    setError('');
    setDiscoveredWallet(null);
    try {
      const data = await apiRequest('/providers/open-payments/discover', {
        method: 'POST',
        body: { walletAddress },
      });
      setDiscoveredWallet(data.wallet);
    } catch (err) {
      setError(err.message || 'Wallet discovery failed');
    }
  };

  const handleCreateConnection = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    let payload;
    if (activeProviderCode === 'open_payments') {
      payload = {
        accountId: activeAccountId,
        providerCode: activeProviderCode,
        label,
        config: {
          walletAddress,
          ...(clientWalletAddress.trim()
            ? { clientWalletAddress: clientWalletAddress.trim() }
            : {}),
          keyId,
        },
        credentials: {
          privateKeyPem,
        },
      };
    } else if (activeProviderCode === 'chapa') {
      payload = {
        accountId: activeAccountId,
        providerCode: activeProviderCode,
        label,
        config: {
          ...(chapaApiBaseUrl.trim()
            ? { apiBaseUrl: chapaApiBaseUrl.trim() }
            : {}),
          ...(chapaReturnUrl.trim()
            ? { returnUrl: chapaReturnUrl.trim() }
            : {}),
        },
        credentials: {
          secretKey: chapaSecretKey,
          ...(chapaWebhookSecret.trim()
            ? { webhookSecret: chapaWebhookSecret.trim() }
            : {}),
        },
      };
    } else if (activeProviderCode === 'cbe') {
      payload = {
        accountId: activeAccountId,
        providerCode: activeProviderCode,
        label,
        config: {
          accountNumber: cbeAccountNumber.trim(),
          accountHolderName: cbeAccountHolderName.trim(),
          defaultOutcome: mockOutcome,
        },
        credentials: {
          ...(sandboxWebhookSecret.trim()
            ? { webhookSecret: sandboxWebhookSecret.trim() }
            : {}),
        },
      };
    } else if (activeProviderCode === 'telebirr') {
      payload = {
        accountId: activeAccountId,
        providerCode: activeProviderCode,
        label,
        config: {
          merchantShortCode: telebirrShortCode.trim(),
          merchantName: telebirrMerchantName.trim(),
          ...(telebirrReceivePhone.trim()
            ? { receivePhoneNumber: telebirrReceivePhone.trim() }
            : {}),
          defaultOutcome: mockOutcome,
        },
        credentials: {
          ...(sandboxWebhookSecret.trim()
            ? { webhookSecret: sandboxWebhookSecret.trim() }
            : {}),
        },
      };
    } else {
      payload = {
        accountId: activeAccountId,
        providerCode: activeProviderCode,
        label,
        config: {
          defaultOutcome: mockOutcome,
        },
      };
    }

    try {
      await apiRequest('/providers/connections', {
        method: 'POST',
        body: payload,
      });
      setLabel('');
      setPrivateKeyPem('');
      setChapaSecretKey('');
      setChapaWebhookSecret('');
      setSandboxWebhookSecret('');
      setSuccess('Provider connection saved securely.');
      await loadProviders();
    } catch (err) {
      setError(err.message || 'Could not connect provider');
    }
  };

  const handleTest = async (connectionId) => {
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/providers/connections/${connectionId}/test`, {
        method: 'POST',
      });
      setSuccess(res.testResult?.message || 'Connection verified.');
      await loadProviders();
    } catch (err) {
      setError(err.message || 'Connection test failed');
    }
  };

  const handleArchive = async (connectionId) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/providers/connections/${connectionId}`, {
        method: 'DELETE',
      });
      setSuccess('Provider connection archived.');
      await loadProviders();
    } catch (err) {
      setError(err.message || 'Could not archive connection');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Financial Provider Connections
        </h1>
        <p className="text-sm text-slate-500">
          Connect supported adapters behind the unified provider interface. Credentials are encrypted at rest.
        </p>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />
      <AlertBanner
        type="success"
        message={success}
        onDismiss={() => setSuccess('')}
      />

      {/* Catalog */}
      <div className="grid gap-4 md:grid-cols-2">
        {catalog.map((item) => (
          <div
            key={item.code}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {item.displayName}
                </h2>
                <p className="text-xs text-slate-500">
                  Code: {item.code} • Currencies: {item.supportedCurrencies.join(', ')}
                </p>
              </div>
              {item.isSimulated ? (
                <StatusBadge value="simulated" label="Simulated / Dev Only" />
              ) : (
                <StatusBadge value="active" label="Standard Client" />
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(item.capabilities).map(([cap, enabled]) => (
                <span
                  key={cap}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                    enabled
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-400 line-through'
                  }`}
                >
                  {cap}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleCreateConnection}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Connect Provider
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Target Account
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

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Provider Adapter
            </label>
            <select
              value={activeProviderCode}
              onChange={(e) => setProviderCode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {catalog.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.displayName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Connection Label
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Primary Checkout Channel"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {activeProviderCode === 'mock' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Default Simulated Outcome
              </label>
              <select
                value={mockOutcome}
                onChange={(e) => setMockOutcome(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="pending">pending (manual verify)</option>
                <option value="succeeded">succeeded</option>
                <option value="failed">failed</option>
              </select>
            </div>
          )}

          {activeProviderCode === 'chapa' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Chapa Secret Key (Encrypted at Rest)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={chapaSecretKey}
                  onChange={(e) => setChapaSecretKey(e.target.value)}
                  placeholder="CHASECK_TEST-..."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Webhook Secret Hash (optional)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={chapaWebhookSecret}
                  onChange={(e) => setChapaWebhookSecret(e.target.value)}
                  placeholder="Used to verify x-chapa-signature"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  API Base URL (optional)
                </label>
                <input
                  type="url"
                  value={chapaApiBaseUrl}
                  onChange={(e) => setChapaApiBaseUrl(e.target.value)}
                  placeholder="https://api.chapa.co"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Return URL (optional)
                </label>
                <input
                  type="url"
                  value={chapaReturnUrl}
                  onChange={(e) => setChapaReturnUrl(e.target.value)}
                  placeholder="https://your-site.et/checkout/return"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          {activeProviderCode === 'cbe' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  CBE Account Number (10-20 digits)
                </label>
                <input
                  type="text"
                  required
                  pattern="\d{10,20}"
                  value={cbeAccountNumber}
                  onChange={(e) => setCbeAccountNumber(e.target.value)}
                  placeholder="1000123456789"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={cbeAccountHolderName}
                  onChange={(e) => setCbeAccountHolderName(e.target.value)}
                  placeholder="Jimma Coffee Roasters PLC"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Webhook Secret (optional)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={sandboxWebhookSecret}
                  onChange={(e) => setSandboxWebhookSecret(e.target.value)}
                  placeholder="Used to verify x-cbe-signature"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Default Simulated Outcome
                </label>
                <select
                  value={mockOutcome}
                  onChange={(e) => setMockOutcome(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="pending">pending (manual verify)</option>
                  <option value="succeeded">succeeded</option>
                  <option value="failed">failed</option>
                </select>
              </div>
            </div>
          )}

          {activeProviderCode === 'telebirr' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Merchant Short Code
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={16}
                  value={telebirrShortCode}
                  onChange={(e) => setTelebirrShortCode(e.target.value)}
                  placeholder="884422"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Merchant Display Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={telebirrMerchantName}
                  onChange={(e) => setTelebirrMerchantName(e.target.value)}
                  placeholder="Jimma Buna"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Receiving Mobile Number (optional)
                </label>
                <input
                  type="text"
                  value={telebirrReceivePhone}
                  onChange={(e) => setTelebirrReceivePhone(e.target.value)}
                  placeholder="0911223344"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Webhook Secret (optional)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={sandboxWebhookSecret}
                  onChange={(e) => setSandboxWebhookSecret(e.target.value)}
                  placeholder="Used to verify x-telebirr-signature"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Default Simulated Outcome
                </label>
                <select
                  value={mockOutcome}
                  onChange={(e) => setMockOutcome(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="pending">pending (manual verify)</option>
                  <option value="succeeded">succeeded</option>
                  <option value="failed">failed</option>
                </select>
              </div>
            </div>
          )}

          {activeProviderCode === 'open_payments' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Wallet Address (HTTPS or $payment-pointer)
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    required
                    value={walletAddress}
                    onChange={(e) => setWalletAddress(e.target.value)}
                    placeholder="https://ilp.interledger-test.dev/merchant"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDiscoverWallet()}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Discover
                  </button>
                </div>
                {discoveredWallet && (
                  <p className="mt-1 text-[11px] text-emerald-700">
                    Discovered: {discoveredWallet.assetCode} (scale{' '}
                    {discoveredWallet.assetScale})
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Client Wallet Address (optional)
                </label>
                <input
                  type="text"
                  value={clientWalletAddress}
                  onChange={(e) => setClientWalletAddress(e.target.value)}
                  placeholder="Defaults to receiving walletAddress"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Key ID (keyId)
                </label>
                <input
                  type="text"
                  required
                  value={keyId}
                  onChange={(e) => setKeyId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Ed25519 Private Key PEM (Encrypted at Rest)
                </label>
                <textarea
                  required
                  rows={3}
                  value={privateKeyPem}
                  onChange={(e) => setPrivateKeyPem(e.target.value)}
                  placeholder="-----BEGIN PRIVATE KEY-----"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Save Connection
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
          <h2 className="text-base font-semibold text-slate-900">
            Active Provider Connections
          </h2>

          {connections.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No providers connected yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {connections.map((conn) => (
                <div
                  key={conn.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {conn.label}
                      </p>
                      {conn.isSimulated && (
                        <StatusBadge value="simulated" label="Simulated" />
                      )}
                      <StatusBadge value={conn.lastVerificationStatus} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Provider: {conn.providerCode} • Checked:{' '}
                      {formatDateTime(conn.lastVerifiedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTest(conn.id)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleArchive(conn.id)}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
