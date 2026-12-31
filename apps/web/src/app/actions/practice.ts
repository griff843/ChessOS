"use server";

import type { ThreatMarks } from "@chess-os/training";
import {
  checkSafetyMarks,
  continueWinIt,
  giveUpWinIt,
  loadSafetyRound,
  playWinItMove,
  submitSafetyMove,
} from "@/lib/practice-server";

export type PracticeResult<T> = { ok: true; data: T } | { ok: false; error: string };

// Errors thrown by an action lose their message in production, so they are returned instead.
async function attempt<T>(job: () => Promise<T>): Promise<PracticeResult<T>> {
  try {
    return { ok: true, data: await job() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
}

export async function newSafetyRound() {
  return attempt(() => loadSafetyRound());
}

export async function checkThreats(id: string, marks: ThreatMarks) {
  return attempt(() => checkSafetyMarks(id, marks));
}

export async function playSafetyMove(args: Parameters<typeof submitSafetyMove>[0]) {
  return attempt(() => submitSafetyMove(args));
}

export async function playWinIt(args: Parameters<typeof playWinItMove>[0]) {
  return attempt(() => playWinItMove(args));
}

export async function keepPlayingWinIt(args: Parameters<typeof continueWinIt>[0]) {
  return attempt(() => continueWinIt(args));
}

export async function stopWinIt(args: Parameters<typeof giveUpWinIt>[0]) {
  return attempt(() => giveUpWinIt(args));
}
