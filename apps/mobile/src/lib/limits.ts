// Client-side limits used for quick feedback in forms. The server enforces
// the real limits and always has the final say.
export const MAX_REQUEST_MINOR = 10_000_000; // ETB 100,000.00
export const EXPIRY_OPTIONS_MINUTES = [15, 60, 1440, 10080] as const;
export const DEFAULT_EXPIRY_MINUTES = 60;
export const MAX_DESCRIPTION_LENGTH = 100;
export const MAX_ORDER_REFERENCE_LENGTH = 40;
export const MAX_PAYMENT_MINOR = 10_000_000; // ETB 100,000.00
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 60;
export const MAX_COLLECTION_DESCRIPTION_LENGTH = 200;
export const MAX_IQUB_MEMBERS = 50;
export const IQUB_START_OFFSET_DAYS = [0, 7, 14, 30] as const;
