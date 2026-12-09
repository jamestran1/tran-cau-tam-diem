import { describe, expect, it } from "vitest";
import {
  CLUB_HONOURS,
  HONOURS_FULL_POINTS,
  HONOURS_POINTS,
  clubHonoursPoints,
  clubHonoursScore,
} from "./honours";

// Provider ids, as pinned by the rivalries tests and the CL registry.
const REAL_MADRID = 86;
const MILAN = 98;
const BAYERN = 5;
const BARCELONA = 81;
const LIVERPOOL = 64;
const JUVENTUS = 109;
const INTER = 108;
const MAN_UNITED = 66;
const ARSENAL = 57;
const CHELSEA = 61;
const ATLETICO = 78;
const AJAX = 6;
const PSG = 524;
const DORTMUND = 4;
const BRIGHTON = 397;
const BRENTFORD = 402;
const MONZA = 5911;
const UNLISTED = 999999;

describe("CLUB_HONOURS", () => {
  it("keeps every count at zero or above and records every covered club with a full cabinet", () => {
    const covered = Object.keys(CLUB_HONOURS).map(Number);

    expect(covered.length).toBeGreaterThanOrEqual(50);
    for (const clubId of covered) {
      const { ucl, otherEuro, domesticLeague, domesticCup } = CLUB_HONOURS[clubId];
      for (const count of [ucl, otherEuro, domesticLeague, domesticCup]) {
        expect(Number.isInteger(count), `club ${clubId}`).toBe(true);
        expect(count, `club ${clubId}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("covers the Premier League, Serie A, and the clubs of the current Champions League phase", () => {
    for (const clubId of [ARSENAL, CHELSEA, LIVERPOOL, MAN_UNITED, JUVENTUS, INTER, MILAN, DORTMUND, BAYERN, ATLETICO, BARCELONA, PSG]) {
      expect(CLUB_HONOURS[clubId], `club ${clubId}`).toBeDefined();
    }
    // Real Madrid's fifteen European Cups are the ceiling of the registry.
    expect(CLUB_HONOURS[REAL_MADRID].ucl).toBe(15);
    expect(CLUB_HONOURS[REAL_MADRID].ucl).toBeGreaterThanOrEqual(CLUB_HONOURS[MILAN].ucl);
  });
});

describe("clubHonoursPoints", () => {
  it("weights European silverware above domestic silverware above domestic cups", () => {
    expect(HONOURS_POINTS.ucl).toBeGreaterThan(HONOURS_POINTS.otherEuro);
    expect(HONOURS_POINTS.otherEuro).toBeGreaterThan(HONOURS_POINTS.domesticLeague);
    expect(HONOURS_POINTS.domesticLeague).toBeGreaterThan(HONOURS_POINTS.domesticCup);
  });

  it("sums a cabinet as a weighted total, and an unlisted club as nothing", () => {
    expect(clubHonoursPoints(REAL_MADRID)).toBe(15 * HONOURS_POINTS.ucl + 16 * HONOURS_POINTS.otherEuro + 36 * HONOURS_POINTS.domesticLeague + 20 * HONOURS_POINTS.domesticCup);
    expect(clubHonoursPoints(UNLISTED)).toBe(0);
    expect(clubHonoursPoints(REAL_MADRID)).toBeGreaterThanOrEqual(HONOURS_FULL_POINTS);
  });
});

describe("clubHonoursScore", () => {
  it("ranks decorated European giants above mid-table sides and unlisted clubs", () => {
    // Real Madrid first, then the giants' cluster above the decorated domestic sides.
    expect(clubHonoursScore(REAL_MADRID)).toBeGreaterThan(clubHonoursScore(MILAN));
    for (const giant of [BARCELONA, BAYERN, MILAN, LIVERPOOL, JUVENTUS, INTER, MAN_UNITED]) {
      expect(clubHonoursScore(giant)).toBeGreaterThan(clubHonoursScore(ARSENAL));
    }
    expect(clubHonoursScore(ARSENAL)).toBeGreaterThan(clubHonoursScore(BRIGHTON));
    // A bare cabinet scores the same as no listing at all: nothing to weigh.
    expect(clubHonoursScore(BRIGHTON)).toBe(0);
    expect(clubHonoursScore(UNLISTED)).toBe(0);
  });

  it("keeps the giants' order stable across the historic clusters", () => {
    const giants = [REAL_MADRID, BARCELONA, BAYERN, MILAN, LIVERPOOL];
    const cluster = giants.map((clubId) => clubHonoursScore(clubId));

    // Every giant is above the merely decorated sides, and the five are within a band of each other.
    for (const score of cluster) {
      expect(score).toBeGreaterThan(clubHonoursScore(INTER));
    }
    expect(Math.max(...cluster) - Math.min(...cluster)).toBeLessThan(0.2);
  });

  it("never leaves 0–1, however decorated or bare the club", () => {
    for (const clubId of [...Object.keys(CLUB_HONOURS).map(Number), UNLISTED]) {
      const score = clubHonoursScore(clubId);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
    }
    expect(clubHonoursScore(REAL_MADRID)).toBe(1);
  });

  it("gives the same score whenever it is asked, with no input of its own", () => {
    for (const clubId of [REAL_MADRID, AJAX, PSG, MONZA, BRENTFORD, UNLISTED]) {
      expect(clubHonoursScore(clubId)).toBe(clubHonoursScore(clubId));
    }
  });

  it("smooths the ladder, so fifteen European Cups do not crush five-time winners", () => {
    // Real Madrid (15) sits not far above Milan (7): the log curve compresses the top.
    expect(clubHonoursScore(REAL_MADRID) - clubHonoursScore(MILAN)).toBeLessThan(0.2);
    // And a club with a handful of trophies still reaches the higher half of the scale.
    expect(clubHonoursScore(CHELSEA)).toBeGreaterThan(0.5);
  });
});
