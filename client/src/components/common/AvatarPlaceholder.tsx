/** A neutral person silhouette for when a student has no photo (report cards and templates). */
export function AvatarPlaceholder({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" role="img" aria-label="No photo" className={className}>
      <rect width="96" height="96" fill="#e5e7eb" />
      <circle cx="48" cy="38" r="17" fill="#9ca3af" />
      <path d="M14 96c2-19 16-31 34-31s32 12 34 31z" fill="#9ca3af" />
    </svg>
  );
}
