// src/lib/business-hours.js
// Operating hours for a dealer, and the one question a buyer actually asks of
// them: is anyone there right now?
//
// Stored on dealers.openHours as [{ day: 0..6, open: "09:00", close: "18:00",
// closed: false }], day 0 = Sunday (matches Date.getDay so no conversion sits
// between the two). Deliberately not seven columns and not a table: seven rows
// of text with a shape this small is a JSON blob, and the alternative means a
// migration before anyone can say "we open on Saturdays".

export const DAYS = [
  { day: 0, label: "Sunday", short: "Sun" },
  { day: 1, label: "Monday", short: "Mon" },
  { day: 2, label: "Tuesday", short: "Tue" },
  { day: 3, label: "Wednesday", short: "Wed" },
  { day: 4, label: "Thursday", short: "Thu" },
  { day: 5, label: "Friday", short: "Fri" },
  { day: 6, label: "Saturday", short: "Sat" },
];

const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value) {
  return typeof value === "string" && TIME_RE.test(value);
}

// "9:00" is what a person types; "09:00" is what a column and a comparison
// want. Accept the first, store the second.
function padTime(value) {
  if (!isValidTime(value)) return null;
  const [h, m] = value.split(":");
  return `${String(h).padStart(2, "0")}:${m}`;
}

function minutesOf(value) {
  const t = padTime(value);
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Accept whatever the form or an older row sends and return a clean seven-row
 * week. Anything unusable comes back as an explicit closed day rather than
 * being dropped, so "we do not know" never renders as "we are open".
 */
export function normalizeWeek(input) {
  const byDay = new Map();
  const rows = Array.isArray(input) ? input : [];
  for (const row of rows) {
    const day = Number(row?.day);
    if (!Number.isInteger(day) || day < 0 || day > 6) continue;
    const closed = Boolean(row?.closed);
    const open = padTime(row?.open);
    const close = padTime(row?.close);
    const usable = !closed && open && close && minutesOf(close) > minutesOf(open);
    byDay.set(day, {
      day,
      closed: usable ? false : true,
      open: usable ? open : null,
      close: usable ? close : null,
    });
  }
  return DAYS.map(
    ({ day }) => byDay.get(day) || { day, closed: true, open: null, close: null }
  );
}

/** A week counts as filled when at least one day opens and none are half-set. */
export function weekIsComplete(week) {
  const rows = normalizeWeek(week);
  return rows.length === 7 && rows.some((r) => !r.closed);
}

export function formatDayRange(row) {
  if (!row || row.closed || !row.open || !row.close) return "Closed";
  return `${row.open} – ${row.close}`;
}

/** "Mon–Fri 09:00–18:00, Sat 10:00–14:00" — compact for a profile card. */
export function hoursSummary(week) {
  const rows = normalizeWeek(week);
  const open = rows.filter((r) => !r.closed);
  if (!open.length) return "Hours not published";

  // Collapse runs of consecutive days that share the same range.
  const groups = [];
  for (const r of open) {
    const last = groups[groups.length - 1];
    const consecutive =
      last &&
      last.open === r.open &&
      last.close === r.close &&
      r.day === (last.end + 1) % 7;
    if (consecutive) last.end = r.day;
    else groups.push({ start: r.day, end: r.day, open: r.open, close: r.close });
  }

  return groups
    .map((g) => {
      const label =
        g.start === g.end
          ? DAYS[g.start].short
          : `${DAYS[g.start].short}–${DAYS[g.end].short}`;
      return `${label} ${g.open}–${g.close}`;
    })
    .join(", ");
}

/**
 * Is someone there right now? Kenya is UTC+3 with no DST, so the dealer's own
 * clock is what matters — computed in the zone the buyer is reading about, not
 * the reader's browser, which is why the offset is applied by hand.
 */
export function openState(week, at = new Date()) {
  const rows = normalizeWeek(week);
  if (!rows.some((r) => !r.closed)) return { known: false, open: false, label: "Hours not published" };

  // East Africa Time. If a dealer is ever outside KE this is the line to change.
  const eat = new Date(at.getTime() + (3 * 60 + at.getTimezoneOffset()) * 60_000);
  const day = eat.getDay();
  const nowMin = eat.getHours() * 60 + eat.getMinutes();

  const today = rows[day];
  if (!today.closed && nowMin >= minutesOf(today.open) && nowMin < minutesOf(today.close)) {
    const closesIn = minutesOf(today.close) - nowMin;
    return {
      known: true,
      open: true,
      label: closesIn <= 60 ? `Open · closes in ${closesIn} min` : "Open now",
      closesAt: today.close,
    };
  }

  if (!today.closed && nowMin < minutesOf(today.open)) {
    return { known: true, open: false, label: `Opens today at ${today.open}`, opensAt: today.open };
  }

  // Next day that has hours.
  for (let step = 1; step <= 7; step++) {
    const d = (day + step) % 7;
    const row = rows[d];
    if (!row.closed) {
      return {
        known: true,
        open: false,
        label: `Closed · opens ${step === 1 ? "tomorrow" : DAYS[d].label} at ${row.open}`,
      };
    }
  }
  return { known: true, open: false, label: "Closed" };
}

/**
 * Validate what a form posted. Returns the clean week or the first complaint,
 * so the API can answer 400 with a sentence instead of a Prisma stack.
 */
export function parseHoursPayload(input) {
  if (!Array.isArray(input)) return { error: "Send the week as a list of days." };
  if (input.length !== 7) return { error: "All seven days are needed." };
  for (const row of input) {
    if (row?.closed) continue;
    if (!isValidTime(row?.open) || !isValidTime(row?.close)) {
      return { error: "Use 24-hour times, like 09:00 and 18:00." };
    }
    // "9:00" is valid and gets padded on the way in, so no one is rejected for
    // typing it by hand.
    if (minutesOf(row.close) <= minutesOf(row.open)) {
      return { error: "Closing time has to be after opening time." };
    }
  }
  const week = normalizeWeek(input);
  if (!weekIsComplete(week)) return { error: "At least one day has to be open." };
  return { week };
}
