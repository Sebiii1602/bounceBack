import { copy } from '../lib/copy'
import { fmtDayShort, todayKey } from '../lib/dates'
import type { YearCell, YearCellState } from '../lib/metrics'

const FARBE: Record<YearCellState, string> = {
  on: 'bg-track',
  special: 'bg-special',
  off: 'bg-slip',
  paused: 'bg-rest',
  none: 'bg-line',
  // Was noch kommt, ist schon vorgezeichnet: Das Jahr liegt vor einem und
  // füllt sich mit jedem Eintrag.
  future: 'bg-line/40',
}

/**
 * Das Kalenderjahr als Raster: eine Zeile pro Monat, ein Kästchen pro Tag.
 * Monatszeilen statt der üblichen 53 Wochenspalten, weil das auf dem Handy
 * doppelt so große Kästchen erlaubt und man den Monat sofort findet.
 * Die Farben sind dieselben wie im Verlauf-Kalender.
 */
export function YearGrid({
  year,
  months,
  onTrack,
}: {
  year: number
  months: YearCell[][]
  onTrack: number
}) {
  const heute = todayKey()
  return (
    <div role="img" aria-label={copy.trend.yearGridLabel(year, onTrack)} className="space-y-[3px]">
      {months.map((tage, m) => (
        <div key={m} className="flex items-center gap-2">
          <span className="w-7 shrink-0 text-[10px] leading-none text-faint">
            {copy.trend.monthsShort[m]}
          </span>
          <div className="grid flex-1 grid-cols-[repeat(31,minmax(0,1fr))] gap-[2px]">
            {tage.map((t) => (
              <span
                key={t.date}
                title={fmtDayShort(t.date)}
                className={`aspect-square rounded-[2px] ${FARBE[t.state]} ${
                  t.date === heute ? 'ring-1 ring-ink ring-offset-1 ring-offset-card' : ''
                }`}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
