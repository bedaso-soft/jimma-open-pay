export const JopLogo = ({ variant = 'dark', compact = false }) => {
  const isLight = variant === 'light';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="jopBrandMark" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2457D6" />
            <stop offset="55%" stopColor="#8739D8" />
            <stop offset="100%" stopColor="#FF655E" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill={isLight ? '#FFFFFF' : 'url(#jopBrandMark)'} />
        <path
          d="M11 13.5C11 11.8431 12.3431 10.5 14 10.5H23.5C24.3284 10.5 25 11.1716 25 12C25 12.8284 24.3284 13.5 23.5 13.5H14.5C14.2239 13.5 14 13.7239 14 14V16.5H22C23.6569 16.5 25 17.8431 25 19.5V22.5C25 24.1569 23.6569 25.5 22 25.5H12.5C11.6716 25.5 11 24.8284 11 24C11 23.1716 11.6716 22.5 12.5 22.5H21.5C21.7761 22.5 22 22.2761 22 22V19.5H14C12.3431 19.5 11 18.1569 11 16.5V13.5Z"
          fill={isLight ? '#101B4B' : '#FFFFFF'}
        />
        <circle cx="23.5" cy="12" r="2.2" fill="#70D9F5" />
      </svg>

      {!compact && (
        <span className="flex items-baseline gap-1.5">
          <span
            className={`text-base font-extrabold tracking-tight ${
              isLight ? 'text-white' : 'text-[#101B4B]'
            }`}
          >
            Jimma Open Pay
          </span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
              isLight
                ? 'bg-white/20 text-white'
                : 'bg-[#101B4B]/8 text-[#2457D6]'
            }`}
          >
            JOP
          </span>
        </span>
      )}
    </span>
  );
};
