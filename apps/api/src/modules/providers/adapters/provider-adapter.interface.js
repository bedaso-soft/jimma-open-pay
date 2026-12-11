import ApiError from '../../../utils/ApiError.js';

export const PROVIDER_KINDS = Object.freeze([
  'mock',
  'open_payments',
  'bank',
  'mobile_money',
]);

export const PROVIDER_CAPABILITY_KEYS = Object.freeze([
  'paymentInitiation',
  'paymentVerification',
  'statusLookup',
  'balanceRetrieval',
  'refunds',
  'webhooks',
]);

const CAPABILITY_REQUIRED_METHODS = Object.freeze({
  paymentInitiation: 'initiatePayment',
  paymentVerification: 'verifyPayment',
  statusLookup: 'lookupPaymentStatus',
  balanceRetrieval: 'getBalance',
  refunds: 'refundPayment',
  webhooks: 'parseWebhook',
});

export const validateAdapterShape = (adapter) => {
  if (!adapter || typeof adapter !== 'object') {
    throw new Error('Provider adapter must be an object');
  }

  if (typeof adapter.code !== 'string' || !/^[a-z0-9_]+$/.test(adapter.code)) {
    throw new Error('Provider adapter must define a lowercase alphanumeric/underscore code');
  }

  if (typeof adapter.displayName !== 'string' || adapter.displayName.trim().length === 0) {
    throw new Error(`Provider adapter "${adapter.code}" must define a displayName`);
  }

  if (!PROVIDER_KINDS.includes(adapter.kind)) {
    throw new Error(`Provider adapter "${adapter.code}" has invalid kind "${adapter.kind}"`);
  }

  if (typeof adapter.isSimulated !== 'boolean') {
    throw new Error(`Provider adapter "${adapter.code}" must explicitly declare boolean isSimulated`);
  }

  if (!Array.isArray(adapter.supportedCurrencies) || adapter.supportedCurrencies.length === 0) {
    throw new Error(`Provider adapter "${adapter.code}" must declare supportedCurrencies`);
  }

  if (!adapter.capabilities || typeof adapter.capabilities !== 'object') {
    throw new Error(`Provider adapter "${adapter.code}" must declare capabilities`);
  }

  for (const key of PROVIDER_CAPABILITY_KEYS) {
    if (typeof adapter.capabilities[key] !== 'boolean') {
      throw new Error(
        `Provider adapter "${adapter.code}" must explicitly declare boolean capability "${key}"`
      );
    }

    if (adapter.capabilities[key]) {
      const methodName = CAPABILITY_REQUIRED_METHODS[key];
      if (typeof adapter[methodName] !== 'function') {
        throw new Error(
          `Provider adapter "${adapter.code}" declares "${key}" but does not implement ${methodName}()`
        );
      }
    }
  }

  if (typeof adapter.validateConnectionConfig !== 'function') {
    throw new Error(
      `Provider adapter "${adapter.code}" must implement validateConnectionConfig()`
    );
  }

  if (typeof adapter.testConnection !== 'function') {
    throw new Error(
      `Provider adapter "${adapter.code}" must implement testConnection()`
    );
  }
};

export const assertAdapterCapability = (adapter, capability) => {
  if (!PROVIDER_CAPABILITY_KEYS.includes(capability)) {
    throw ApiError.badRequest(`Unknown provider capability "${capability}"`);
  }

  if (!adapter.capabilities?.[capability]) {
    throw ApiError.badRequest(
      `Provider "${adapter.code}" does not support "${capability}"`
    );
  }
};

export const serializeAdapterMetadata = (adapter) => ({
  code: adapter.code,
  displayName: adapter.displayName,
  kind: adapter.kind,
  isSimulated: adapter.isSimulated,
  supportedCurrencies: [...adapter.supportedCurrencies],
  capabilities: { ...adapter.capabilities },
});
