export const formatMinorAmount = (amountMinor, currency = 'ETB') => {
  if (!Number.isInteger(amountMinor)) {
    return `0.00 ${currency}`;
  }

  const sign = amountMinor < 0 ? '-' : '';
  const abs = Math.abs(amountMinor);
  const whole = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, '0');
  const formattedWhole = whole.toLocaleString('en-US');

  return `${sign}${formattedWhole}.${cents} ${currency}`;
};

export const parseMajorInputToMinor = (rawValue) => {
  const trimmed = String(rawValue ?? '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }

  const [wholePart, fracPart = ''] = trimmed.split('.');
  const paddedFrac = fracPart.padEnd(2, '0');
  const minor = Number.parseInt(wholePart, 10) * 100 + Number.parseInt(paddedFrac, 10);

  if (!Number.isSafeInteger(minor) || minor <= 0) {
    return null;
  }

  return minor;
};

export const formatDateTime = (value) => {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};
