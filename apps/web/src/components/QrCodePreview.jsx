import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const QrCodePreview = ({ value, size = 180, label }) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!value) {
      return undefined;
    }

    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
        }
      })
      .catch(() => {
        if (active) {
          setDataUrl('');
        }
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400"
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
      <img
        src={dataUrl}
        width={size}
        height={size}
        alt={label || 'Payment QR code'}
        className="rounded-lg"
      />
      {label && (
        <span className="max-w-[200px] truncate text-xs font-medium text-slate-500">
          {label}
        </span>
      )}
    </div>
  );
};
