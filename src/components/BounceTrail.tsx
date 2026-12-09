import { copy } from '../lib/copy'
import type { Stakes, TrailPoint } from '../lib/metrics'

const W = 340
const PAD_X = 10

/**
 * Momentum als springender Ball statt als Zahl.
 *
 * Jeder eingetragene Tag ist ein Punkt, die Höhe ist das Momentum, der große
 * Ball rechts ist jetzt. Zwischen zwei Einträgen springt der Ball in einem
 * Bogen — nach einem Ausrutscher fällt er, gute Tage holen ihn zurück. Das
 * ist der App-Name als Bild, und anders als „Momentum 76“ braucht es keine
 * Skala, um gelesen zu werden.
 *
 * Die Höhe skaliert auf den gezeigten Ausschnitt (mit Mindestspanne), damit
 * Bewegung sichtbar bleibt: Es geht um die Richtung, nicht um den Pegel.
 * Ausrutscher in Sand, Pausen in Lila — bewusst kein Rot.
 */
export function BounceTrail({
  points,
  slots,
  height = 64,
  everyDay = false,
  label,
}: {
  points: TrailPoint[]
  /** Wie viele Tage die Breite abbildet — die Spur endet immer rechts. */
  slots: number
  height?: number
  /** Ziel-Habits: Der Wert bewegt sich auch ohne Eintrag, also jeden Tag zeichnen. */
  everyDay?: boolean
  label: string
}) {
  if (points.length < 2) return null

  const werte = points.map((p) => p.value)
  let lo = Math.max(0, Math.min(...werte) - 6)
  let hi = Math.min(100, Math.max(...werte) + 6)
  const MIN_SPANNE = 30
  if (hi - lo < MIN_SPANNE) {
    const fehlt = MIN_SPANNE - (hi - lo)
    lo = Math.max(0, lo - fehlt / 2)
    hi = Math.min(100, lo + MIN_SPANNE)
    lo = Math.max(0, hi - MIN_SPANNE)
  }

  const ballR = Math.min(8, height / 8)
  const padY = ballR + 2
  const schritt = (W - 2 * PAD_X) / Math.max(1, slots - 1)
  const versatz = slots - points.length
  const x = (i: number) => PAD_X + (versatz + i) * schritt
  const y = (v: number) => padY + (1 - (v - lo) / (hi - lo)) * (height - 2 * padY)

  const letzter = points.length - 1
  // Knoten = Tage mit Eintrag (bzw. jeder Tag) plus heute als Ball
  const knoten = points
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => everyDay || p.state !== 'none' || i === letzter)

  // Bei 60/90 Tagen wären Bögen nur Rauschen — dann eine ruhige Linie
  const eng = schritt < 7
  const pfad = eng
    ? knoten.map(({ p, i }, k) => `${k === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`).join(' ')
    : knoten
        .slice(1)
        .map(({ p, i }, k) => {
          const a = knoten[k]!
          const x1 = x(a.i)
          const y1 = y(a.p.value)
          const x2 = x(i)
          const y2 = y(p.value)
          const sprung = Math.min(10, (x2 - x1) * 0.45)
          return `M${x1},${y1} Q${(x1 + x2) / 2},${Math.min(y1, y2) - sprung} ${x2},${y2}`
        })
        .join(' ')

  const dotR = eng ? 1.6 : 2.6
  const ball = points[letzter]!

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      className="block w-full overflow-visible"
      role="img"
      aria-label={label}
    >
      <path
        d={pfad}
        fill="none"
        stroke="var(--color-faint)"
        strokeWidth={1.2}
        strokeDasharray={eng ? undefined : '2 2.5'}
        strokeLinecap="round"
        opacity={eng ? 0.6 : 1}
      />
      {points.map((p, i) => {
        if (i === letzter || p.state === 'none') return null
        // Bei engem Raster nur die Ausnahmen zeigen, sonst wird es ein Teppich
        if (eng && p.state === 'on') return null
        const farbe =
          p.state === 'off'
            ? 'var(--color-slip)'
            : p.state === 'paused'
              ? 'var(--color-rest)'
              : 'var(--color-soft)'
        return (
          <circle
            key={p.date}
            cx={x(i)}
            cy={y(p.value)}
            r={p.state === 'off' ? dotR + 0.6 : dotR}
            fill={farbe}
          />
        )
      })}
      {/* Der Ball hüpft beim Eintragen an seine neue Höhe */}
      <g
        className="transition-transform duration-500 ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:transition-none"
        style={{ transform: `translate(${x(letzter)}px, ${y(ball.value)}px)` }}
      >
        <circle r={ballR} fill="var(--color-track)" />
      </g>
    </svg>
  )
}

/**
 * „Nächster guter Tag +4“ — die Gewinnseite groß, der Ausrutscher klein.
 * Weit oben, wo ein guter Tag den Ball kaum noch hebt, zählt stattdessen der
 * Weg zur nächsten perfekten Woche: So bringt jeder gute Tag sichtbar etwas,
 * auch wenn es schon gut läuft.
 */
export function StakesLine({
  stakes,
  goal = false,
  className = '',
}: {
  stakes: Stakes
  /** Ziel-Habits zählen Einheiten statt Tage. */
  goal?: boolean
  className?: string
}) {
  const { week } = stakes
  const [links, rechts] =
    week === null
      ? [copy.today.stakeGain, `+${stakes.gain}`]
      : week.remaining === 0
        ? [copy.today.stakeWeekDone, null]
        : [
            copy.today.stakeWeek(week.next),
            goal ? copy.today.stakeWeekTimes(week.remaining) : copy.today.stakeWeekDays(week.remaining),
          ]
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink">{links}</span>
        {rechts !== null && (
          <span className="shrink-0 text-lg font-semibold tabular-nums text-track-deep">{rechts}</span>
        )}
      </div>
      {stakes.cost !== null && stakes.cost > 0 && (
        <p className="text-xs text-faint">{copy.today.stakeCost(stakes.cost)}</p>
      )}
    </div>
  )
}
