import ApiError from '../../../utils/ApiError.js';
import {
  serializeAdapterMetadata,
  validateAdapterShape,
} from './provider-adapter.interface.js';

export const createProviderRegistry = ({ adapters = [] } = {}) => {
  const adapterMap = new Map();

  const register = (adapter) => {
    validateAdapterShape(adapter);

    if (adapterMap.has(adapter.code)) {
      throw new Error(`Provider adapter "${adapter.code}" is already registered`);
    }

    adapterMap.set(adapter.code, adapter);
    return adapter;
  };

  const has = (code) =>
    typeof code === 'string' && adapterMap.has(code.trim().toLowerCase());

  const get = (code) => {
    if (typeof code !== 'string') {
      throw ApiError.badRequest('Provider code is required');
    }

    const normalized = code.trim().toLowerCase();
    const adapter = adapterMap.get(normalized);
    if (!adapter) {
      throw ApiError.notFound(`Unsupported payment provider "${code}"`);
    }

    return adapter;
  };

  const listCatalog = ({ includeSimulated = true } = {}) => {
    const items = [];
    for (const adapter of adapterMap.values()) {
      if (!includeSimulated && adapter.isSimulated) {
        continue;
      }
      items.push(serializeAdapterMetadata(adapter));
    }
    return items;
  };

  for (const adapter of adapters) {
    register(adapter);
  }

  return {
    register,
    has,
    get,
    listCatalog,
  };
};
