// The shared philosopher list. The notebook reads the same file, so adding a
// philosopher there (and retraining) is all the website needs.
import config from "../../../philosophers.json";

export type Source = {
  gutenberg_id: number;
  title: string;
  author: string;
  translator?: string;
};

export type Philosopher = {
  id: string;
  name: string;
  short_name: string;
  group: string;
  dates: string;
  description: string;
  token: string;
  examples: string[];
  sources: Source[];
};

export type Group = { id: string; label: string };

export const PHILOSOPHERS = config.philosophers as Philosopher[];
export const GROUPS = config.groups as Group[];
export const MODEL_NAME = config.model_name;

export const BY_ID: Record<string, Philosopher> = Object.fromEntries(
  PHILOSOPHERS.map((p) => [p.id, p]),
);

export const DEFAULT_ID = "hume";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
