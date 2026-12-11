# Jimma Open Pay (JOP) — Platform Documentation

## 1. Architecture Overview

Jimma Open Pay separates **sender payment method**, **receiver destination account**, and **payment route** across two primary web workspaces:

- `apps/api/` — Node.js + Express 5 + Mongoose backend API
- `apps/web/` — React 19 + Vite + Tailwind CSS v4 frontend

### Decoupled Payment Model

1. **Receiver Destinations (`ProviderConnection`)**: Account owners and workspace Admins connect receiving destinations (`mock`, `open_payments`, `chapa`, `cbe`, `telebirr`) with AES-256-GCM encrypted credentials (`PROVIDER_CREDENTIALS_KEY`).
2. **Payment Requests (`PaymentRequest`)**: Supports `dynamic` single-use invoices and `static` reusable QR/link pots (`care_fund`, `iqub_pot`, `donation`). Merchants may restrict eligible destinations via `allowedConnectionIds`.
3. **Payment Routing (`payment-router.js`)**:
   - `GET /api/checkout/:publicCode` exposes computed `paymentOptions` (`routeKey`, `routeType`, `senderProviderCode`, `destinationConnectionId`).
   - `POST /api/checkout/:publicCode/attempts` resolves valid routes (`direct`, `interledger_open_payments`, `chapa_gateway`) and rejects unsupported cross-provider combinations (`400`).
4. **Ledger & Audit Trail**:
   - Authoritative verification (`POST /api/checkout/:publicCode/attempts/:attemptId/verify` or signed `POST /api/webhooks/:providerCode`) creates one immutable `Transaction` and one scoped `Receipt`.
   - Refunds (`POST /api/transactions/:transactionId/refund`) enforce capability checks (`adapter.capabilities.refunds`), RBAC (`reconciliation:manage`), partial/full balance bounds, and audit logging.
   - Reconciliation (`POST /api/reconciliation/runs`) supports live `provider_check` and `statement_import` (JSON `providerRecords` or CSV `csvText`).

## 2. Local Development

```bash
npm ci
npm run dev:api
npm run dev:web
```

### Verification Commands

```bash
npm run lint --workspace=web
npm run build --workspace=web
npm run lint --workspace=api
npm test --workspace=api
```

## 3. Docker Compose Runbook

```bash
docker compose up --build
```

- Web UI: `http://localhost:8080`
- API Health: `http://localhost:5000/api/health`

## 4. Production Environment Checklist

- Set `NODE_ENV=production`
- Set strong 32+ char `JWT_SECRET` and `JWT_REFRESH_SECRET`
- Set 64-hex (32-byte) `PROVIDER_CREDENTIALS_KEY`
- Set `ALLOW_MOCK_PROVIDER=false` (disables `mock`, `cbe` sandbox, and `telebirr` sandbox)
- Set explicit origin(s) in `CLIENT_URL` (no wildcards in production)
- Configure HTTPS callback URLs for `POST /api/webhooks/chapa` with matching `webhookSecret`
