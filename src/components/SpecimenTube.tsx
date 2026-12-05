const CAP: Record<string, string> = {
  SERPL: "var(--color-cap-serpl)",
  SERPLBLD: "var(--color-cap-serpl)",
  BLD: "var(--color-cap-bld)",
  PPP: "var(--color-cap-ppp)",
  UR: "var(--color-cap-ur)",
  CSF: "var(--color-cap-csf)",
  RESP: "var(--color-cap-resp)",
};

export const capColor = (systemKey?: string | null) => CAP[systemKey ?? ""] ?? "var(--color-cap-none)";

/** A collection tube: cap colour = specimen type, fill level = match score. */
export function SpecimenTube({ systemKey, score, tone = "var(--color-teal)", size = 44, label }: {
  systemKey?: string | null; score?: number; tone?: string; size?: number; label?: string;
}) {
  const h = size;
  const w = Math.round(size * 0.36);
  const bodyTop = h * 0.24;
  const bodyH = h - bodyTop - 1;
  const fill = score === undefined ? 0 : Math.max(0.04, Math.min(1, score / 100));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label ?? (score !== undefined ? `${score}% match` : "specimen")}>
      <rect x={0} y={0} width={w} height={bodyTop} rx={2} fill={capColor(systemKey)} />
      <rect x={1} y={bodyTop - 1} width={w - 2} height={2} fill="rgba(0,0,0,.12)" />
      <path d={`M1 ${bodyTop} H${w - 1} V${h - w / 2} A${w / 2 - 1} ${w / 2 - 1} 0 0 1 1 ${h - w / 2} Z`} fill="#fff" stroke="var(--color-line)" />
      {score !== undefined && (
        <g className="tube-fill">
          <clipPath id={`c-${systemKey}-${score}-${size}`}>
            <path d={`M1.5 ${bodyTop} H${w - 1.5} V${h - w / 2} A${w / 2 - 1.5} ${w / 2 - 1.5} 0 0 1 1.5 ${h - w / 2} Z`} />
          </clipPath>
          <rect x={0} y={bodyTop + bodyH * (1 - fill)} width={w} height={bodyH * fill + 1} fill={tone} clipPath={`url(#c-${systemKey}-${score}-${size})`} opacity={0.85} />
        </g>
      )}
    </svg>
  );
}
