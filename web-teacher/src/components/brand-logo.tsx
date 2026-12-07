export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-xs ring-1 ring-blue-700/15">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 5.5C4 4.67157 4.67157 4 5.5 4H14.5C15.3284 4 16 4.67157 16 5.5V18.5C16 19.3284 15.3284 20 14.5 20H5.5C4.67157 20 4 19.3284 4 18.5V5.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <path
            d="M7.5 9H12.5M7.5 12.5H10.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M15.5 14.5L17.8 16.8L21.5 12"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-[#0F172A]">
            Учебный дневник
          </p>
          <p className="truncate text-[11px] font-medium text-[#64748B]">
            Портал преподавателя · УЭТК
          </p>
        </div>
      )}
    </div>
  );
}
