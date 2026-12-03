import { CURATED, getCurated } from "./curated";
import { loadNames } from "./names";
import {
  estimateSyllables,
  extractGivenName,
  namePhoneticScore,
  toPinyinSyllables,
} from "./phonetic";
import type { Candidate, Mode, NameRecord, Query, Rarity } from "./types";

type WeightKey = "phonetic" | "era" | "rarity" | "trend" | "vibe" | "length";

const WEIGHTS: Record<Mode, Partial<Record<WeightKey, number>>> = {
  // 取英文名：谐音是硬需求，其次是时代感；常见度只做轻微约束，
  // 因为用户要的是「别人念得出、不会觉得奇怪」，不是「越冷门越好」
  native: { phonetic: 0.48, era: 0.22, rarity: 0.1, trend: 0.1, vibe: 0.05, length: 0.05 },
  // 婴儿取名：风格和独特性优先
  baby: { era: 0.18, rarity: 0.2, trend: 0.17, vibe: 0.33, length: 0.12 },
  // 网名/角色名：氛围感压倒一切，常见度权重压到最低
  alias: { era: 0.05, rarity: 0.2, trend: 0.1, vibe: 0.55, length: 0.1 },
};

/**
 * 候选池的排名上限。名字库里有大量「只出现过几十次」的怪名字，
 * 不加这道闸，谐音匹配一定会把 Mio、Remiel 这类推上来。
 */
const MAX_RANK: Record<Mode, number> = {
  native: 1500,
  baby: 4000,
  alias: 1500,
};

/** 谐音硬门槛，低于这个分数说明只是碰巧撞了几个字母 */
const MIN_PHONETIC = 0.6;

/** 首字母组合容易闹笑话的情况，数量少但价值高 */
const BAD_INITIALS = new Set(["SS", "KKK", "STD", "PMS", "ASS", "HOE", "BUM"]);

const clamp = (v: number) => Math.max(0, Math.min(1, v));

function eraScore(freshShare: number): number {
  return clamp((Math.log10(Math.max(freshShare, 1e-4)) + 2) / 2);
}

function rarityScore(rank: number, pref: Rarity): number {
  if (!rank) return pref === "rare" ? 0.6 : 0.15;
  const l = Math.log10(rank);
  if (pref === "common") return clamp(1 - l / 4);
  if (pref === "rare") return clamp(l / 4);
  // 适中：单调递减，前十名只轻微扣分，千名开外重罚。
  // 对取英文名的人来说，「太常见」是小事，「没人听过」才是大事
  return clamp(1.05 - Math.max(0, l - 0.7) * 0.28);
}

function lengthScore(syllables: number): number {
  if (syllables === 2) return 1;
  if (syllables === 1 || syllables === 3) return 0.85;
  if (syllables === 4) return 0.6;
  return 0.4;
}

function vibeScore(name: string, picked: string[]): number {
  if (!picked.length) return 0;
  const entry = getCurated(name);
  // 没收录的名字我们无法确认风格，只给一个很低的底分。
  // 代价是风格筛选基本只在精选词条里生效——但总比把 Klover 当成「神话风」推荐出去强
  if (!entry) return 0.15;
  const hits = picked.filter((v) => entry.vibes.includes(v)).length;
  return hits / picked.length;
}

function decadeLabel(year: number): string {
  return `${Math.floor(year / 10) * 10} 年代`;
}

function buildReasons(
  rec: NameRecord,
  parts: Candidate["parts"],
  syllables: string[],
  picked: string[],
  surname?: string
): { reasons: string[]; warnings: string[] } {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const fresh = rec.t > 0 ? rec.r / rec.t : 0;
  const entry = getCurated(rec.n);

  if (parts.phonetic !== undefined) {
    if (parts.phonetic >= 0.7) {
      reasons.push(`谐音接近：${syllables.join("·")} → ${rec.n}`);
    } else if (parts.phonetic >= 0.55) {
      reasons.push(`首音节与「${syllables[syllables.length - 1]}」发音相近`);
    }
  }

  if (entry) {
    reasons.push(`含义：${entry.meaning}（${entry.origin}）`);
  }

  if (parts.era >= 0.6) {
    reasons.push(`近年仍在用，近十年占这个名字全部用量的 ${Math.round(fresh * 100)}%`);
  }

  if (rec.tr >= 0.15) {
    reasons.push("使用量在持续上升");
  } else if (rec.tr <= -0.2) {
    warnings.push("使用量已连续多年下降");
  }

  if (rec.rk && rec.rk <= 100) {
    reasons.push(`近年排名第 ${rec.rk}，属于当下常见名`);
  } else if (rec.rk && rec.rk > 2000) {
    reasons.push(`小众，近年排名第 ${rec.rk}`);
  }

  if (picked.length && entry) {
    const labels = entry.vibes
      .filter((v) => picked.includes(v))
      .map((v) => labelOf(v))
      .filter(Boolean);
    if (labels.length) reasons.push(`风格：${labels.join("、")}`);
  }

  if (parts.length >= 0.95) {
    reasons.push("两个音节，好念好记");
  }

  // 时代警告：这是整个产品最核心的一条判断
  if (fresh < 0.02 && rec.py < 1995) {
    warnings.push(
      `流行峰值在 ${rec.py} 年（${decadeLabel(rec.py)}），如今基本退出主流，容易被当成上一辈的名字`
    );
  } else if (fresh < 0.05 && rec.py < 2000) {
    warnings.push(`高峰在 ${rec.py} 年，现在属于偏成熟的名字`);
  }

  if (surname) {
    const initials = (rec.n[0] + surname[0]).toUpperCase();
    if (BAD_INITIALS.has(initials)) {
      warnings.push(`首字母组合 ${initials} 在英文里不太合适，建议换一个`);
    }
  }

  return { reasons: reasons.slice(0, 5), warnings: warnings.slice(0, 2) };
}

function labelOf(vibe: string): string {
  const found = vibeLabels[vibe];
  return found ?? "";
}

const vibeLabels: Record<string, string> = {
  elegant: "优雅",
  vintage: "复古",
  modern: "现代",
  nature: "自然",
  strong: "强韧",
  soft: "温柔",
  smart: "知性",
  sweet: "甜美",
  artsy: "文艺",
  bold: "大胆",
  mythic: "神话",
  classic: "经典",
  warm: "温暖",
};

export function generate(query: Query, limit = 12): Candidate[] {
  const all = loadNames();
  const rarity: Rarity = query.rarity ?? "balanced";
  const gender = query.gender ?? "any";
  const picked = query.vibes ?? [];

  let syllables: string[] = [];
  if (query.mode === "native") {
    syllables = toPinyinSyllables(extractGivenName(query.chineseName ?? ""));
    if (!syllables.length) return [];
  }

  const weights: Partial<Record<WeightKey, number>> = { ...WEIGHTS[query.mode] };
  if (!picked.length) delete weights.vibe;
  const weightSum = Object.values(weights).reduce((a, b) => a + (b ?? 0), 0) || 1;
  for (const key of Object.keys(weights) as WeightKey[]) {
    weights[key] = (weights[key] ?? 0) / weightSum;
  }

  const scored: Candidate[] = [];
  const maxRank = MAX_RANK[query.mode];

  for (const rec of all) {
    if (gender !== "any" && rec.g !== "U" && rec.g !== gender) continue;
    if (!rec.rk || rec.rk > maxRank) continue;

    const phonetic =
      query.mode === "native" ? namePhoneticScore(syllables, rec.n) : undefined;
    if (phonetic !== undefined && phonetic < MIN_PHONETIC) continue;

    const fresh = rec.t > 0 ? rec.r / rec.t : 0;
    const syl = estimateSyllables(rec.n);

    const parts: Candidate["parts"] = {
      phonetic,
      era: eraScore(fresh),
      rarity: rarityScore(rec.rk ?? 0, rarity),
      trend: (rec.tr + 1) / 2,
      vibe: vibeScore(rec.n, picked),
      length: lengthScore(syl),
    };

    let total = 0;
    for (const key of Object.keys(weights) as WeightKey[]) {
      total += (weights[key] ?? 0) * (parts[key] ?? 0);
    }

    const { reasons, warnings } = buildReasons(rec, parts, syllables, picked, query.surname);
    const entry = getCurated(rec.n);

    scored.push({
      name: rec.n,
      score: Math.round(total * 100),
      gender: rec.g,
      rank: rec.rk ?? 0,
      peakYear: rec.py,
      recentShare: fresh,
      trend: rec.tr,
      syllables: syl,
      meaning: entry?.meaning,
      origin: entry?.origin,
      vibes: entry?.vibes,
      histogram: rec.h,
      parts,
      reasons,
      warnings,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // 谐音模式下结果本来就该集中在同一个首字母（「梅」当然配 M 开头），
  // 强行打散会打乱排序，所以只对另外两种模式做多样性处理
  if (query.mode === "native") return scored.slice(0, limit);
  return diversify(scored, limit);
}

/** 按首字母去重，避免十条结果全是 M 开头 */
function diversify(list: Candidate[], limit: number): Candidate[] {
  const out: Candidate[] = [];
  const perLetter = new Map<string, number>();
  for (const item of list) {
    const letter = item.name[0].toUpperCase();
    const used = perLetter.get(letter) ?? 0;
    if (used >= 3) continue;
    perLetter.set(letter, used + 1);
    out.push(item);
    if (out.length >= limit) break;
  }
  if (out.length < limit) {
    for (const item of list) {
      if (out.includes(item)) continue;
      out.push(item);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function curatedNames(): string[] {
  return Object.keys(CURATED);
}
