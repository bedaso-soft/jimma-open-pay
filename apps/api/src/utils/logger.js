const LOG_LEVELS = {
  silent: -1,
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const SENSITIVE_KEY_PATTERN =
  /pass(word|code)?|pin|secret|token|jwt|auth(orization)?|cookie|api[-_]?key|private[-_]?key|mongodb[-_]?(uri|url)|connection[-_]?string|credential/i;

const sanitizeString = (value) =>
  value
    .replace(/(mongodb(?:\+srv)?:\/\/)([^@\s]+@)/gi, '$1[REDACTED]@')
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]');

const sanitizeValue = (value, seen = new WeakSet(), depth = 0) => {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return sanitizeString(value);
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (depth >= 6) {
    return '[MaxDepth]';
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (value instanceof Error) {
    const serialized = {
      name: value.name,
      message: sanitizeString(value.message || ''),
    };

    if (typeof value.statusCode === 'number') {
      serialized.statusCode = value.statusCode;
    }

    if (typeof value.code === 'string' || typeof value.code === 'number') {
      serialized.code = value.code;
    }

    if (process.env.NODE_ENV !== 'production' && value.stack) {
      serialized.stack = sanitizeString(value.stack);
    }

    return serialized;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen, depth + 1));
  }

  const sanitized = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = sanitizeValue(entry, seen, depth + 1);
    }
  }

  return sanitized;
};

const resolveDefaultLevel = () => {
  if (process.env.LOG_LEVEL && process.env.LOG_LEVEL in LOG_LEVELS) {
    return process.env.LOG_LEVEL;
  }

  if (process.env.NODE_ENV === 'test') {
    return 'silent';
  }

  if (process.env.NODE_ENV === 'production') {
    return 'info';
  }

  return 'debug';
};

export const createLogger = ({ level = resolveDefaultLevel() } = {}) => {
  const threshold = LOG_LEVELS[level] ?? LOG_LEVELS.info;

  const write = (entryLevel, message, meta) => {
    const numericLevel = LOG_LEVELS[entryLevel];
    if (numericLevel > threshold) {
      return;
    }

    const payload = {
      timestamp: new Date().toISOString(),
      level: entryLevel,
      message: typeof message === 'string' ? sanitizeString(message) : String(message),
      ...(meta && typeof meta === 'object' ? sanitizeValue(meta) : {}),
    };

    const line = JSON.stringify(payload);

    if (entryLevel === 'error') {
      console.error(line);
    } else if (entryLevel === 'warn') {
      console.warn(line);
    } else if (entryLevel === 'debug') {
      console.debug(line);
    } else {
      console.info(line);
    }
  };

  return {
    error: (message, meta) => write('error', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    info: (message, meta) => write('info', message, meta),
    debug: (message, meta) => write('debug', message, meta),
  };
};

const logger = createLogger();

export default logger;
