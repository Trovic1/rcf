/** RCF FUTA wordmark, redrawn: extended black RCF over a solid bar with FUTA knocked out. */
export default function Wordmark({ tone = 'light', className = '' }: { tone?: 'light' | 'navy'; className?: string }) {
  const fg = tone === 'light' ? 'var(--color-on-navy)' : 'var(--color-navy)'
  const knock = tone === 'light' ? 'var(--color-navy)' : 'var(--color-coupon)'
  return (
    <svg viewBox="0 0 120 40" role="img" aria-label="RCF FUTA" className={className}>
      <text x="0" y="27" fill={fg} fontFamily="'Archivo Variable', 'Arial Black', sans-serif" fontWeight="900" fontStretch="125%" fontSize="31" letterSpacing="-0.5">
        RCF
      </text>
      <rect x="1" y="30" width="87" height="9" fill={fg} />
      <text x="44.5" y="37.4" fill={knock} fontFamily="'Archivo Variable', 'Arial Black', sans-serif" fontWeight="800" fontStretch="100%" fontSize="7.4" letterSpacing="4.4" textAnchor="middle">
        FUTA
      </text>
    </svg>
  )
}
