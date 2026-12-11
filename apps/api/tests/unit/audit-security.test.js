import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../../src/utils/ApiError.js';
import { createCredentialCipher } from '../../src/utils/encryption.js';
import { createAuditService } from '../../src/modules/audit/audit.service.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

describe('security hardening and auditService unit tests', () => {
  it('refuses credential cipher initialization in production without PROVIDER_CREDENTIALS_KEY', () => {
    assert.throws(
      () =>
        createCredentialCipher({
          env: {
            NODE_ENV: 'production',
            JWT_SECRET: 'some-jwt-secret-that-must-not-be-reused',
            PROVIDER_CREDENTIALS_KEY: null,
          },
        }),
      /PROVIDER_CREDENTIALS_KEY is required in production/
    );
  });

  it('redacts sensitive metadata keys and enforces workspace audit permissions', async () => {
    const repos = createInMemoryRepositories();
    const auditService = createAuditService({
      auditLogRepository: repos.auditLogRepository,
      accountRepository: repos.accountRepository,
      membershipRepository: repos.membershipRepository,
      logger: silentLogger,
    });

    const owner = await repos.userRepository.create({
      fullName: 'Owner',
      email: 'owner@jimma.et',
      passwordHash: 'hash',
    });
    const cashier = await repos.userRepository.create({
      fullName: 'Cashier',
      email: 'cashier@jimma.et',
      passwordHash: 'hash',
    });
    const workspace = await repos.workspaceRepository.create({
      name: 'Jimma Shop',
      slug: 'jimma-shop',
      createdByUserId: owner._id,
    });

    await repos.membershipRepository.create({
      workspaceId: workspace._id,
      userId: owner._id,
      role: 'owner',
      status: 'active',
    });
    await repos.membershipRepository.create({
      workspaceId: workspace._id,
      userId: cashier._id,
      role: 'cashier',
      status: 'active',
    });

    const recorded = await auditService.recordEvent({
      action: 'provider.connection_created',
      actorType: 'user',
      actorUserId: owner._id,
      workspaceId: workspace._id,
      resourceType: 'provider_connection',
      resourceId: 'conn_1',
      metadata: {
        providerCode: 'open_payments',
        privateKeyPem: 'SECRET-PEM',
        nested: { apiKey: 'raw-key' },
      },
    });

    assert.equal(recorded.metadata.providerCode, 'open_payments');
    assert.equal(recorded.metadata.privateKeyPem, '[REDACTED]');
    assert.equal(recorded.metadata.nested.apiKey, '[REDACTED]');

    await assert.rejects(
      () =>
        auditService.listEvents({
          userId: cashier._id,
          workspaceId: workspace._id,
        }),
      (err) => err instanceof ApiError && err.statusCode === 403
    );

    const ownerEvents = await auditService.listEvents({
      userId: owner._id,
      workspaceId: workspace._id,
    });
    assert.equal(ownerEvents.length, 1);
  });
});
