import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, sortHabits } from '../lib/db'
import { copy } from '../lib/copy'
import { todayKey, yesterdayKey } from '../lib/dates'
import { MIN_RELAPSES_FOR_PATTERNS } from '../lib/config'
import { mayShowDetails, useRevealed } from '../lib/privacy'
import {
  currentRollingPct,
  goalSeries,
  momentumDirection,
  momentumTrail,
  nextDayStakes,
  periodPct,
  previousPeriodPct,
  relapseLogs,
  rollingSeries,
  tagStats,
  weekdayStats,
  yearReview,
} from '../lib/metrics'
import type { LogEntry } from '../lib/types'
import { Card, PageTitle, SectionLabel } from '../components/ui'
import { HabitSwitcher } from '../components/HabitSwitcher'
import { TrendChart } from '../components/TrendChart'
import { BounceTrail, StakesLine } from '../components/BounceTrail'
import { MonthReview, Pfeil, Stat } from '../components/MonthReview'
import { YearGrid } from '../components/YearGrid'

const SPANS = [30, 60, 90, 'jahr'] as const
type Span = (typeof SPANS)[number]
type Tage = Exclude<Span, 'jahr'>

function PatternsCard({ logs, showDetails }: { logs: LogEntry[]; showDetails: boolean }) {
  const relapses = relapseLogs(logs)
  const tags = tagStats(logs)
  const weekdays = weekdayStats(logs)
  const maxWeekday = Math.max(...weekdays.map((w) => w.count), 1)

  return (
    <Card className="mt-3">
      <SectionLabel>{copy.trend.patterns}</SectionLabel>
      {relapses.length < MIN_RELAPSES_FOR_PATTERNS ? (
        <p className="text-sm text-soft">{copy.trend.patternsEmpty}</p>
      ) : (
        <div className="space-y-4">
          {/* Trigger-Namen verraten, worum es geht — bei verdecktem Habit bleiben sie zu */}
          {!showDetails ? (
            <p className="text-sm text-soft">{copy.today.hiddenDetails}</p>
          ) : (
            tags.length > 0 && (
              <div>
                <p className="mb-2 text-xs text-faint">{copy.trend.patternTags}</p>
                <div className="space-y-2">
                  {tags.slice(0, 6).map((t) => (
                    <div key={t.label} className="flex items-center gap-2 text-sm">
                      <span className="w-24 truncate text-soft">{t.label}</span>
                      <div className="h-2 flex-1 rounded-full bg-line/60">
                        <div
                          className="h-2 rounded-full bg-slip"
                          style={{ width: `${Math.round(t.share * 100)}%` }}
                        />
                      </div>
                      <span className="w-14 shrink-0 text-right text-xs text-faint">
                        {copy.trend.ofTotal(t.count, relapses.length)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
          <div>
            <p className="mb-2 text-xs text-faint">{copy.trend.patternWeekdays}</p>
            <div className="flex items-end gap-1.5">
              {weekdays.map((w) => (
                <div key={w.weekday} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-12 w-full items-end">
                    <div
                      className="w-full rounded-md bg-slip"
                      style={{
                        height: `${Math.max((w.count / maxWeekday) * 100, w.count > 0 ? 10 : 4)}%`,
                        opacity: w.count > 0 ? 0.85 : 0.2,
                      }}
                    />
                  </div>
                  <span className="text-[10px] text-faint">{w.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}

/** Veränderung gegenüber dem Vergleichszeitraum — Text kommt vom Aufrufer. */
function DeltaChip({ delta, text }: { delta: number | null; text: string }) {
  if (delta === null) return <span className="text-xs text-faint">{text}</span>
  const ton =
    delta > 0
      ? 'bg-track-soft text-track-deep'
      : delta < 0
        ? 'bg-slip-soft text-slip-deep'
        : 'bg-paper text-soft'
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ton}`}>{text}</span>
}

function deltaText(delta: number | null, span: Tage): string {
  if (delta === null) return copy.trend.deltaNone(span)
  if (delta > 0) return copy.trend.deltaUp(delta, span)
  if (delta < 0) return copy.trend.deltaDown(delta, span)
  return copy.trend.deltaFlat(span)
}

function deltaYearText(delta: number | null, vorjahr: number): string {
  if (delta === null) return copy.trend.deltaYearNone(vorjahr)
  if (delta > 0) return copy.trend.deltaYearUp(delta, vorjahr)
  if (delta < 0) return copy.trend.deltaYearDown(delta, vorjahr)
  return copy.trend.deltaYearFlat(vorjahr)
}

const jahrVon = (key: string): number => Number(key.slice(0, 4))

export function Trends() {
  const habits = useLiveQuery(async () => sortHabits(await db.habits.toArray()), [])
  const [habitId, setHabitId] = useState<string | null>(null)
  const selected = habits?.find((h) => h.id === habitId) ?? habits?.[0]
  const logs = useLiveQuery(
    () =>
      selected
        ? db.logs.where('habit_id').equals(selected.id).toArray()
        : Promise.resolve<LogEntry[]>([]),
    [selected?.id],
  )
  const [span, setSpan] = useState<Span>(30)
  const [jahr, setJahr] = useState(() => jahrVon(todayKey()))
  const [momentumInfoOpen, setMomentumInfoOpen] = useState(false)
  const revealed = useRevealed()

  const target = selected?.target_per_week ?? null
  const isGoal = target !== null
  const zeigeDetails = selected ? mayShowDetails(selected, revealed) : true
  // Kurve endet am letzten eintragbaren Tag: heute bei Aktiv-Habits, sonst gestern
  const anchor = selected?.log_same_day || isGoal ? todayKey() : yesterdayKey()
  const istJahr = span === 'jahr'
  const tageSpan: Tage = istJahr ? 30 : span

  const review = useMemo(
    () => yearReview(logs ?? [], jahr, target, anchor),
    [logs, jahr, target, anchor],
  )
  // Das Fenster folgt dem gewählten Zeitraum: „90 Tage" heißt 90-Tage-Quote,
  // nicht 30-Tage-Quote in einem 90-Tage-Ausschnitt. Dadurch ist der letzte
  // Punkt der Kurve immer genau die grosse Zahl darüber.
  const series = useMemo(
    () =>
      isGoal
        ? goalSeries(logs ?? [], target, tageSpan, anchor)
        : rollingSeries(logs ?? [], tageSpan, tageSpan, anchor),
    [logs, tageSpan, anchor, isGoal, target],
  )
  // Im Jahr läuft die Spur vom 1. Januar bis heute (bzw. bis Silvester)
  const trailTage = istJahr ? review.tage : span
  const trailEnde = istJahr ? review.bis : anchor
  const trail = useMemo(
    () => momentumTrail(logs ?? [], target, Math.max(trailTage, 1), trailEnde),
    [logs, target, trailTage, trailEnde],
  )
  const erstesJahr = useMemo(() => {
    const daten = (logs ?? []).map((l) => l.date).sort()
    return daten.length > 0 ? jahrVon(daten[0]!) : jahrVon(todayKey())
  }, [logs])

  if (habits === undefined || logs === undefined) return null

  const pct = periodPct(logs, target, tageSpan, anchor)
  const vorher = previousPeriodPct(logs, target, tageSpan, anchor)
  const delta = pct === null || vorher === null ? null : pct - vorher
  const yearDelta =
    review.pct === null || review.prevPct === null ? null : review.pct - review.prevPct
  // Ein vergangenes Jahr hat kein „morgen" und keine Richtung mehr
  const jetzt = !istJahr || review.laufend
  const momentum = trail.length > 0 ? trail[trail.length - 1]!.value : 50
  // Momentum gegen den 30-Tage-Schnitt — bewusst fest, nicht am Umschalter
  // oben: Die Aussage „zieht gerade an" braucht einen stabilen Bezugspunkt.
  const schnitt30 = isGoal ? periodPct(logs, target, 30, anchor) : currentRollingPct(logs, 30, anchor)
  const richtung = jetzt ? momentumDirection(logs, target, momentum, schnitt30) : null
  const lage =
    richtung === 'up'
      ? copy.trend.momentumAhead
      : richtung === 'down'
        ? copy.trend.momentumBehind
        : richtung === 'even'
          ? copy.trend.momentumEven
          : null
  const stakes = nextDayStakes(logs, target, anchor)
  const trailVon = istJahr ? copy.trend.trailYearFrom : copy.trend.trailFrom(span)
  const trailBis =
    istJahr && !review.laufend
      ? copy.trend.trailYearEnd
      : anchor === todayKey()
        ? copy.trend.trailToday
        : copy.trend.trailYesterday

  return (
    <div>
      <PageTitle title={copy.tabs.trend} />
      <HabitSwitcher habits={habits} value={selected?.id} onChange={setHabitId} />
      {logs.length === 0 ? (
        <Card>
          <p className="text-sm text-soft">{copy.trend.noData}</p>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex gap-1 rounded-full border border-line bg-card p-1">
            {SPANS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSpan(n)}
                className={`flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                  span === n ? 'bg-ink text-card' : 'text-soft'
                }`}
              >
                {n === 'jahr' ? copy.trend.spanYear : copy.trend.spanLabel(n)}
              </button>
            ))}
          </div>

          {istJahr ? (
            <Card>
              {erstesJahr < jahrVon(todayKey()) && (
                <div className="-mt-1 mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={jahr <= erstesJahr}
                    onClick={() => setJahr((j) => j - 1)}
                    aria-label={copy.trend.yearPrev}
                    className="rounded-md p-1.5 text-soft transition hover:bg-paper disabled:opacity-25"
                  >
                    <Pfeil nach="links" />
                  </button>
                  <span className="text-sm font-medium">{jahr}</span>
                  <button
                    type="button"
                    disabled={jahr >= jahrVon(todayKey())}
                    onClick={() => setJahr((j) => j + 1)}
                    aria-label={copy.trend.yearNext}
                    className="rounded-md p-1.5 text-soft transition hover:bg-paper disabled:opacity-25"
                  >
                    <Pfeil nach="rechts" />
                  </button>
                </div>
              )}
              <div className="text-4xl font-semibold tracking-tight">
                {review.pct === null ? '–' : `${review.pct} %`}
              </div>
              <div className="mt-1 text-sm text-soft">
                {isGoal ? copy.trend.headlineYearGoal(jahr) : copy.trend.headlineYear(jahr)}
              </div>
              <div className="mt-2">
                <DeltaChip delta={yearDelta} text={deltaYearText(yearDelta, jahr - 1)} />
              </div>
              <div className="mt-4">
                <YearGrid year={jahr} months={review.months} onTrack={review.onTrack} />
              </div>
              <p className="mt-2 text-xs text-faint">
                {review.tage === 0
                  ? copy.trend.yearNotStarted(jahr)
                  : review.laufend
                    ? copy.trend.yearRunning(review.tage, review.tageGesamt)
                    : null}
              </p>
              {review.tage > 0 && (
                <div className={`mt-3 grid gap-2 ${isGoal ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  <Stat
                    value={String(review.onTrack)}
                    label={isGoal ? copy.month.statSessions : copy.month.statOnTrack}
                  />
                  <Stat
                    value={String(review.perfectWeeks)}
                    label={isGoal ? copy.month.statGoalWeeks : copy.month.statPerfect}
                  />
                  {!isGoal && (
                    <Stat value={copy.month.streakDays(review.bestStreak)} label={copy.month.statStreak} />
                  )}
                </div>
              )}
            </Card>
          ) : (
            <Card>
              <div className="text-4xl font-semibold tracking-tight">
                {pct === null ? '–' : `${pct} %`}
              </div>
              <div className="mt-1 text-sm text-soft">
                {isGoal ? copy.trend.headlineGoal(span) : copy.trend.headlinePct(span)}
              </div>
              <div className="mt-2">
                <DeltaChip delta={delta} text={deltaText(delta, span)} />
              </div>
              <div className="-ml-2 mt-3">
                <TrendChart
                  data={series}
                  tooltipLabel={isGoal ? copy.trend.tooltipGoal : undefined}
                  reference={isGoal ? null : vorher}
                />
              </div>
              <p className="mt-1 text-xs text-faint">
                {isGoal ? copy.trend.curveGoal : copy.trend.curveDaily(span)}
                {!isGoal && vorher !== null && <> {copy.trend.previousLine(vorher)}</>}
              </p>
            </Card>
          )}

          <Card className="mt-3">
            <div className="flex items-start justify-between">
              <SectionLabel>{copy.trend.momentum}</SectionLabel>
              <span className="ml-auto mr-1 text-sm text-soft">
                {richtung === null ? '' : copy.today.direction[richtung]}
              </span>
              <button
                type="button"
                aria-label={copy.trend.momentumInfoLabel}
                onClick={() => setMomentumInfoOpen((open) => !open)}
                className={`-mt-1.5 rounded-full p-1 transition ${
                  momentumInfoOpen ? 'text-track-deep' : 'text-faint hover:text-ink'
                }`}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 11v5" />
                  <circle cx="12" cy="7.5" r="0.6" fill="currentColor" stroke="none" />
                </svg>
              </button>
            </div>
            {momentumInfoOpen && (
              <p className="mb-3 rounded-xl bg-paper px-3.5 py-3 text-sm leading-relaxed text-soft">
                {copy.trend.momentumInfo}
              </p>
            )}
            {trail.length > 1 && (
              <div className="mt-2">
                <BounceTrail
                  points={trail}
                  slots={Math.max(trailTage, 2)}
                  height={110}
                  everyDay={isGoal}
                  label={copy.today.trailLabel(trailTage)}
                />
                <div className="mt-1 flex justify-between text-[11px] text-faint">
                  <span>{trailVon}</span>
                  <span>{trailBis}</span>
                </div>
              </div>
            )}
            {jetzt && (
              <StakesLine stakes={stakes} goal={isGoal} className="mt-3 border-t border-line pt-3" />
            )}
            {lage !== null && <p className="mt-3 text-sm leading-relaxed text-soft">{lage}</p>}
          </Card>

          <MonthReview logs={logs} target={target} showDetails={zeigeDetails} />
          <PatternsCard logs={logs} showDetails={zeigeDetails} />
        </>
      )}
    </div>
  )
}
