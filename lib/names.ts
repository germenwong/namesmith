import { readFileSync } from "fs";
import path from "path";
import type { NameRecord, NamesFile } from "./types";

let cache: NameRecord[] | null = null;
let meta: NamesFile["meta"] | null = null;

export function loadNames(): NameRecord[] {
  if (cache) return cache;
  const file = path.join(process.cwd(), "public", "data", "names.json");
  const parsed = JSON.parse(readFileSync(file, "utf8")) as NamesFile;
  cache = parsed.names;
  meta = parsed.meta;
  return cache;
}

export function getMeta(): NamesFile["meta"] {
  if (!meta) loadNames();
  return meta!;
}

let index: Map<string, NameRecord> | null = null;

export function findName(name: string): NameRecord | undefined {
  if (!index) {
    index = new Map();
    for (const r of loadNames()) index.set(r.n.toLowerCase(), r);
  }
  return index.get(name.toLowerCase());
}
