type StorefrontIconProps = { className?: string };

export function SearchIcon({ className }: StorefrontIconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <circle cx="10.8" cy="10.8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m15.6 15.6 4.1 4.1" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

export function AccountIcon({ className }: StorefrontIconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5 20c.45-3.35 2.9-5.25 7-5.25s6.55 1.9 7 5.25" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

export function BagIcon({ className }: StorefrontIconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <path d="M7.8 8V6.4a4.2 4.2 0 0 1 8.4 0V8" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M5.2 8.2h13.6l1 12.3H4.2l1-12.3Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
}

export function HeartIcon({ className }: StorefrontIconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" viewBox="0 0 24 24">
      <path d="M20.2 8.7c0 4.7-8.2 10.2-8.2 10.2S3.8 13.4 3.8 8.7a4.5 4.5 0 0 1 8.2-2.6 4.5 4.5 0 0 1 8.2 2.6Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
}
