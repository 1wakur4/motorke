// __tests__/business-hours.test.js
import {
  normalizeWeek,
  weekIsComplete,
  hoursSummary,
  openState,
  parseHoursPayload,
  isValidTime,
} from "@/lib/business-hours";
import { businessReadiness, locationIsExact } from "@/lib/business-verification";
import { defaultCodeForReason, REMOVAL_CODES } from "@/lib/removal-codes";

const OPEN_WEEK = [
  { day: 0, closed: true, open: null, close: null },
  { day: 1, closed: false, open: "08:30", close: "18:00" },
  { day: 2, closed: false, open: "08:30", close: "18:00" },
  { day: 3, closed: false, open: "08:30", close: "18:00" },
  { day: 4, closed: false, open: "08:30", close: "18:00" },
  { day: 5, closed: false, open: "08:30", close: "17:00" },
  { day: 6, closed: false, open: "10:00", close: "14:00" },
];

describe("normalizeWeek", () => {
  it("always returns seven rows in day order", () => {
    const week = normalizeWeek(OPEN_WEEK);
    expect(week).toHaveLength(7);
    expect(week.map((d) => d.day)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("treats a missing or unusable day as closed, never as open", () => {
    const week = normalizeWeek([{ day: 3, open: "9am", close: "17:00" }]);
    expect(week.every((d) => d.closed)).toBe(true);
  });

  it("closes a day whose close is not after its open", () => {
    const week = normalizeWeek([{ day: 2, open: "18:00", close: "08:00" }]);
    expect(week[2].closed).toBe(true);
  });

  it("drops out-of-range day numbers", () => {
    expect(normalizeWeek([{ day: 9, open: "09:00", close: "17:00" }])).toHaveLength(7);
    expect(normalizeWeek([{ day: 9 }]).every((d) => d.closed)).toBe(true);
  });

  it("pads a hand-typed hour into the stored form", () => {
    const week = normalizeWeek([{ day: 2, open: "9:00", close: "17:30" }]);
    expect(week[2]).toEqual({ day: 2, closed: false, open: "09:00", close: "17:30" });
  });

  it("survives null and junk input", () => {
    expect(normalizeWeek(null)).toHaveLength(7);
    expect(normalizeWeek(undefined).every((d) => d.closed)).toBe(true);
    expect(normalizeWeek([null, undefined, "x"])).toHaveLength(7);
  });
});

describe("isValidTime", () => {
  it.each(["00:00", "09:30", "23:59", "9:00"])("accepts %s", (t) => expect(isValidTime(t)).toBe(true));
  it.each(["24:00", "09:60", "9am", "", null, undefined, 9])("rejects %s", (t) =>
    expect(isValidTime(t)).toBe(false)
  );
});

describe("hoursSummary", () => {
  it("collapses consecutive days that share a range", () => {
    expect(hoursSummary(OPEN_WEEK)).toBe("Mon–Thu 08:30–18:00, Fri 08:30–17:00, Sat 10:00–14:00");
  });

  it("says so when nothing is published", () => {
    expect(hoursSummary(null)).toBe("Hours not published");
    expect(hoursSummary(OPEN_WEEK.map((d) => ({ ...d, closed: true })))).toBe("Hours not published");
  });
});

describe("openState", () => {
  // Times are pinned in UTC; the library adds the East Africa offset itself.
  it("is open inside the day's range", () => {
    // Mon 12:00 EAT
    expect(openState(OPEN_WEEK, new Date("2026-12-01T09:00:00Z")).open).toBe(true);
  });

  it("warns when closing within the hour", () => {
    // Mon 17:30 EAT, closes 18:00
    const s = openState(OPEN_WEEK, new Date("2026-12-01T14:30:00Z"));
    expect(s.open).toBe(true);
    expect(s.label).toBe("Open · closes in 30 min");
  });

  it("is closed exactly at closing time", () => {
    // Mon 18:00 EAT
    expect(openState(OPEN_WEEK, new Date("2026-12-01T15:00:00Z")).open).toBe(false);
  });

  it("points at today when it has not opened yet", () => {
    // Mon 07:00 EAT
    const s = openState(OPEN_WEEK, new Date("2026-12-01T04:00:00Z"));
    expect(s.label).toBe("Opens today at 08:30");
  });

  it("points at tomorrow after close", () => {
    // Mon 20:00 EAT
    expect(openState(OPEN_WEEK, new Date("2026-12-01T17:00:00Z")).label).toBe(
      "Closed · opens tomorrow at 08:30"
    );
  });

  it("names the weekday when the next open day is further out", () => {
    // Sat 15:00 EAT (after the short Saturday hours), Sunday closed -> Monday
    const s = openState(OPEN_WEEK, new Date("2026-12-05T12:00:00Z"));
    expect(s.open).toBe(false);
    expect(s.label).toContain("Monday");
  });

  it("refuses to claim anything when hours are unknown", () => {
    const s = openState(null);
    expect(s.known).toBe(false);
    expect(s.open).toBe(false);
  });
});

describe("parseHoursPayload", () => {
  it("accepts a full week", () => {
    const r = parseHoursPayload(OPEN_WEEK);
    expect(r.week).toHaveLength(7);
    expect(r.error).toBeUndefined();
  });

  it("needs all seven days", () => {
    expect(parseHoursPayload(OPEN_WEEK.slice(0, 5)).error).toMatch(/seven/);
  });

  it("rejects a week with no open day", () => {
    expect(parseHoursPayload(OPEN_WEEK.map((d) => ({ ...d, closed: true }))).error).toMatch(
      /at least one day/i
    );
  });

  it("rejects nonsense times", () => {
    const bad = OPEN_WEEK.map((d) => (d.day === 2 ? { ...d, open: "18:00", close: "09:00" } : d));
    expect(parseHoursPayload(bad).error).toMatch(/after opening/);
  });

  it("rejects a non-array", () => {
    expect(parseHoursPayload("09:00").error).toBeTruthy();
  });
});

describe("businessReadiness", () => {
  const located = { lat: -1.31968, lng: 36.7063, address: "Karen Road", location: "Karen" };

  it("needs both an exact pin and a published week", () => {
    expect(businessReadiness({ ...located, openHours: OPEN_WEEK }).complete).toBe(true);
    expect(businessReadiness({ ...located }).complete).toBe(false);
    expect(businessReadiness({ openHours: OPEN_WEEK }).complete).toBe(false);
  });

  it("will not count a pin outside Kenya as a location", () => {
    expect(locationIsExact({ lat: 51.5, lng: -0.12, address: "London" })).toBe(false);
  });

  it("will not count coordinates with no readable address", () => {
    expect(locationIsExact({ lat: -1.3, lng: 36.7 })).toBe(false);
  });

  it("explains what is missing in words a dealer can act on", () => {
    const r = businessReadiness({ location: "Karen", openHours: null });
    expect(r.missing).toHaveLength(2);
    expect(r.missing.join(" ")).toMatch(/maps link/i);
    expect(r.missing.join(" ")).toMatch(/opening hours/i);
  });

  it("survives a null dealer", () => {
    expect(businessReadiness(null).complete).toBe(false);
  });
});

describe("removal codes", () => {
  it("covers every reason a buyer can report with", () => {
    const reasons = [
      "SCAM",
      "STOLEN_PHOTOS",
      "FAKE_LISTING",
      "SELLER_UNRESPONSIVE",
      "PROHIBITED_ITEM",
      "ALREADY_SOLD",
      "OTHER",
    ];
    const codes = new Set(REMOVAL_CODES.map((c) => c.value));
    for (const r of reasons) expect(codes.has(defaultCodeForReason(r))).toBe(true);
  });

  it("maps a stolen-photo report to the photo rule, not to a generic one", () => {
    expect(defaultCodeForReason("STOLEN_PHOTOS")).toBe("PHOTO_THEFT");
    expect(defaultCodeForReason("ALREADY_SOLD")).toBe("DUPLICATE_LISTING");
    expect(defaultCodeForReason("OTHER")).toBe("POLICY_OTHER");
  });

  it("gives every code a label an admin can read", () => {
    for (const c of REMOVAL_CODES) {
      expect(c.label.length).toBeGreaterThan(8);
      expect(c.label).not.toBe(c.value);
    }
  });
});
