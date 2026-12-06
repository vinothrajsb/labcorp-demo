export function StatusPill({ lifecycle, availability, version }: { lifecycle: string; availability: string; version?: string }) {
  let tone = "var(--color-reuse)", label = "Active";
  if (["DRAFT", "CHANGES_REQUESTED"].includes(lifecycle)) { tone = "var(--color-create)"; label = "Draft"; }
  else if (["IN_SME_REVIEW", "IN_QA_REVIEW"].includes(lifecycle)) { tone = "var(--color-teal)"; label = "In review"; }
  else if (lifecycle === "WITHDRAWN") { tone = "var(--color-muted)"; label = "Withdrawn"; }
  else if (lifecycle === "SUPERSEDED") { tone = "var(--color-muted)"; label = "Superseded"; }
  else if (lifecycle === "RETIRED" || availability === "INACTIVE") { tone = "var(--color-block)"; label = "Retired"; }
  else if (availability === "NOT_AVAILABLE_FOR_NEW_USE") { tone = "var(--color-warn)"; label = "Existing studies only"; }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]" style={{ color: tone }}>
      <span className="h-2 w-2 rounded-full" style={{ background: tone }} aria-hidden />
      {label}{version ? <span className="text-muted">v{version}</span> : null}
    </span>
  );
}
