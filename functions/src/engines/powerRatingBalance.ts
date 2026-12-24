import { readFileSync } from "node:fs";
import { eventEconomyDigest } from "./eventEconomy.js";
import { record } from "./eventEconomyBalance.js";

export type PowerRatingRounding = "NEAREST_INTEGER";
export type PowerRatingFfaMode = "WINNER_VS_FIELD_ZERO_SUM";

export interface PowerRatingConfig {
  baseRating: number;
  provisionalMatchCount: number;
  provisionalK: number;
  establishedK: number;
  ratingScale: number;
  teamSizeBonus: number;
  minimumRating: number | null;
  rounding: PowerRatingRounding;
  ffaMode: PowerRatingFfaMode;
}

function finiteNumber(name: string, value: number, minimum: number, maximum: number): void {
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be between ${minimum} and ${maximum}.`);
  }
}

export function validatePowerRatingConfig(config: PowerRatingConfig): PowerRatingConfig {
  finiteNumber("baseRating", config.baseRating, 0, 10000);
  if (!Number.isInteger(config.provisionalMatchCount) || config.provisionalMatchCount < 0 || config.provisionalMatchCount > 100) {
    throw new Error("provisionalMatchCount must be an integer between 0 and 100.");
  }
  finiteNumber("provisionalK", config.provisionalK, 0, 500);
  finiteNumber("establishedK", config.establishedK, 0, 500);
  finiteNumber("ratingScale", config.ratingScale, 1, 5000);
  finiteNumber("teamSizeBonus", config.teamSizeBonus, -2000, 2000);
  if (config.minimumRating != null) finiteNumber("minimumRating", config.minimumRating, 0, 10000);
  if (config.rounding !== "NEAREST_INTEGER") throw new Error("Unsupported Power Rating rounding mode.");
  if (config.ffaMode !== "WINNER_VS_FIELD_ZERO_SUM") throw new Error("Unsupported Power Rating FFA mode.");
  return config;
}

export interface PowerRatingBalance {
  readonly version: string;
  readonly fingerprint: string;
  readonly config: Readonly<PowerRatingConfig>;
}

/** The version in use and the fingerprint of exactly its numbers. Rating records store this version
 * as profile BUILTIN_DEFAULT, version 0, the name it had before the numbers moved to the file. */
const approved: Readonly<Record<string, string>> = Object.freeze({
  AOF_POWER_RATING_V1: "77e5b32dd1da12dfc46cdd7f8686a7059379fcad1d3bededd68ca2f3096e7716",
});
const fields = ["baseRating", "provisionalMatchCount", "provisionalK", "establishedK", "ratingScale",
  "teamSizeBonus", "minimumRating"];

export function preparePowerRatingBalance(input: unknown): PowerRatingBalance {
  const raw = record(input, ["version", ...fields], "Power Rating balance", ["$comment"]);
  const { $comment, version, ...values } = raw;
  if ($comment !== undefined && typeof $comment !== "string") throw new Error("Power Rating comment must be text.");
  if (typeof version !== "string" || !/^[A-Z0-9_]{1,80}$/.test(version)) throw new Error("Power Rating requires a version.");
  // How ratings are rounded and how an FFA is rated are methods, so they stay in code.
  const config = validatePowerRatingConfig({
    ...Object.fromEntries(fields.map((field) => [field, values[field]])),
    rounding: "NEAREST_INTEGER", ffaMode: "WINNER_VS_FIELD_ZERO_SUM",
  } as unknown as PowerRatingConfig);
  return Object.freeze({ version, fingerprint: eventEconomyDigest([version, config]), config: Object.freeze(config) });
}

/** Refuses an unapproved version, and the approved version with other numbers. */
export function approvedPowerRatingBalance(input: unknown): PowerRatingBalance {
  const balance = preparePowerRatingBalance(input);
  if (!Object.hasOwn(approved, balance.version)) throw new Error(`Power Rating version ${balance.version} is not approved.`);
  if (approved[balance.version] !== balance.fingerprint) {
    throw new Error(`Power Rating ${balance.version} differs from the approved numbers; its fingerprint is ${balance.fingerprint}.`);
  }
  return balance;
}

export function loadPowerRatingBalance(): PowerRatingBalance {
  return approvedPowerRatingBalance(JSON.parse(readFileSync(new URL("../../config/power-rating.json", import.meta.url), "utf8")));
}

/** Read once when the Functions load, so a bad file stops the build or the deployment and never a rating. */
export const POWER_RATING_BALANCE: PowerRatingBalance = loadPowerRatingBalance();
export const DEFAULT_POWER_RATING_CONFIG: Readonly<PowerRatingConfig> = POWER_RATING_BALANCE.config;
