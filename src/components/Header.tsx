type HeaderProps = {
  versionNumber: string;
};

export default function Header({ versionNumber }: HeaderProps) {
  return (
    <header className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
      <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
        Mixtape
      </span>
      <span className="text-[11px] font-medium text-[var(--text-muted)]">
        v{versionNumber}
      </span>
    </header>
  );
}
