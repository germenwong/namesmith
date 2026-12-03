import { pinyin } from "pinyin-pro";

/**
 * 谐音匹配的核心：把中文拼音音节和英文名都压成「声母类 + 元音类」的 token 序列，
 * 再用带权编辑距离比较。元音之间互相替换的成本只有 0.5，因为跨语言的元音本来
 * 就找不到严格对应，能落在同一个大类里就该给分。
 */

const CONSONANT_CLASS: Record<string, string> = {
  b: "p", p: "p", f: "f", v: "f", m: "m", w: "w",
  d: "t", t: "t", n: "n", l: "l", g: "k", k: "k",
  q: "k", c: "k", j: "j", x: "s", z: "s", s: "s",
  r: "r", h: "h", y: "y",
};

const PINYIN_INITIALS = [
  "zh", "ch", "sh",
  "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h",
  "j", "q", "x", "r", "z", "c", "s", "y", "w",
];

const INITIAL_CLASS: Record<string, string> = {
  zh: "j", ch: "ch", sh: "sh",
  b: "p", p: "p", m: "m", f: "f", d: "t", t: "t", n: "n", l: "l",
  g: "k", k: "k", h: "h", j: "j", q: "ch", x: "sh", r: "r",
  z: "s", c: "s", s: "s", y: "y", w: "w",
};

const VOWELS = new Set(["a", "e", "i", "o", "u"]);

/** 英文常见元音组合到元音大类的映射 */
const DIGRAPH_CLASS: Record<string, string> = {
  ay: "e", ai: "e", ei: "e", ey: "e", ae: "e",
  ea: "i", ee: "i", ie: "i",
  oo: "u", ou: "u", ue: "u", ew: "u", ui: "u",
  oa: "o", ow: "o", au: "o", aw: "o", oi: "o", oy: "o",
};

function isHan(text: string): boolean {
  return /[\u4e00-\u9fa5]/.test(text);
}

/** 从全名里取名字部分：单字姓假设，去掉第一个汉字 */
export function extractGivenName(full: string): string {
  const clean = full.trim().replace(/\s+/g, "");
  if (!clean) return "";
  if (isHan(clean) && clean.length > 1) return clean.slice(1);
  return clean;
}

/** 把中文（或已是拼音的输入）切成拼音音节 */
export function toPinyinSyllables(input: string): string[] {
  const clean = input.trim().replace(/\s+/g, " ");
  if (!clean) return [];
  if (!isHan(clean)) {
    return clean
      .toLowerCase()
      .split(/\s+/)
      .map((s) => s.replace(/[^a-z]/g, ""))
      .filter(Boolean);
  }
  const arr = pinyin(clean.replace(/\s+/g, ""), {
    toneType: "none",
    type: "array",
  }) as string[];
  return arr.map((s) => s.replace(/[^a-z]/gi, "").toLowerCase()).filter(Boolean);
}

/** 拼音音节 -> [声母类, 元音类, (鼻音尾)] */
export function pinyinTokens(syllable: string): string[] {
  let s = syllable.toLowerCase().replace(/ü/g, "v");
  let initial = "";
  for (const cand of PINYIN_INITIALS) {
    if (s.startsWith(cand)) {
      initial = cand;
      s = s.slice(cand.length);
      break;
    }
  }
  const tokens: string[] = [];
  if (initial) tokens.push(INITIAL_CLASS[initial] ?? initial);

  const vowel = s.match(/[aeiouv]/)?.[0];
  if (vowel) tokens.push(vowel === "v" ? "u" : vowel);
  if (s.endsWith("ng") || s.endsWith("n")) tokens.push("n");
  return tokens;
}

/** 英文名 -> token 序列，贪心扫描，连续元音合并成一个大类 */
export function nameTokens(name: string): string[] {
  const s = name.toLowerCase().replace(/[^a-z]/g, "");
  const tokens: string[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];

    // 三字母/双字母组合优先
    const tri = s.slice(i, i + 3);
    const bi = s.slice(i, i + 2);
    if (tri === "tch") { tokens.push("ch"); i += 3; continue; }
    if (bi === "ph") { tokens.push("f"); i += 2; continue; }
    if (bi === "ck") { tokens.push("k"); i += 2; continue; }
    if (bi === "qu") { tokens.push("k", "w"); i += 2; continue; }
    if (bi === "ch") { tokens.push("ch"); i += 2; continue; }
    if (bi === "sh") { tokens.push("sh"); i += 2; continue; }
    if (bi === "th") { tokens.push("t"); i += 2; continue; }
    if (bi === "wh") { tokens.push("w"); i += 2; continue; }

    if (VOWELS.has(ch)) {
      let j = i;
      let group = "";
      while (j < s.length && (VOWELS.has(s[j]) || (s[j] === "y" && j > 0 && j < s.length - 1))) {
        group += s[j];
        j++;
      }
      // 先查常见元音组合，再退回大类归并。
      // 关键：ay / ai / ey 在英文里都是 /eɪ/，必须归到 e，否则 May 会被判成和「马」同韵
      const digraph = group.length >= 2 ? group.slice(0, 2) : "";
      let cls = DIGRAPH_CLASS[digraph];
      if (!cls) {
        cls = "a";
        if (!group.includes("a")) {
          if (group.includes("o")) cls = "o";
          else if (group.includes("e")) cls = "e";
          else if (group.includes("i") || group.includes("y")) cls = "i";
          else cls = "u";
        }
      }

      // 词尾不发音的 e 不算音节：Wayne 是 /weɪn/ 一个音节，不是 way-ne
      const atEnd = j >= s.length;
      const hasEarlierVowel = tokens.some((t) => VOWELS.has(t));
      if (!(group === "e" && atEnd && hasEarlierVowel)) {
        tokens.push(cls);
      }
      i = j;
      continue;
    }

    if (ch === "c") {
      const next = s[i + 1] ?? "";
      tokens.push(next === "e" || next === "i" || next === "y" ? "s" : "k");
      i++;
      continue;
    }
    if (ch === "y") { tokens.push("y"); i++; continue; }
    if (ch === "x") { tokens.push("s"); i++; continue; }
    if (ch === "z") { tokens.push("s"); i++; continue; }

    tokens.push(CONSONANT_CLASS[ch] ?? ch);
    i++;
  }
  return tokens;
}

/** 元音之间的距离：a/e 同属前元音可以互换，i/u 相差最远 */
const VOWEL_DIST: Record<string, Record<string, number>> = {
  a: { a: 0, e: 0.5, i: 0.7, o: 0.7, u: 0.9 },
  e: { a: 0.5, e: 0, i: 0.6, o: 0.9, u: 0.85 },
  i: { a: 0.7, e: 0.6, i: 0, o: 0.9, u: 0.9 },
  o: { a: 0.7, e: 0.9, i: 0.9, o: 0, u: 0.6 },
  u: { a: 0.9, e: 0.85, i: 0.9, o: 0.6, u: 0 },
};

/** 带权编辑距离：元音按远近计费，辅音按 0/1 */
function weightedDistance(a: string[], b: string[]): number {
  const n = a.length;
  const m = b.length;
  if (!n) return m;
  if (!m) return n;

  let prev = new Array(m + 1).fill(0).map((_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    for (let j = 1; j <= m; j++) {
      let sub = 1;
      if (a[i - 1] === b[j - 1]) {
        sub = 0;
      } else if (VOWELS.has(a[i - 1]) && VOWELS.has(b[j - 1])) {
        sub = VOWEL_DIST[a[i - 1]]?.[b[j - 1]] ?? 0.8;
      }
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub);
    }
    prev = cur;
  }
  return prev[m];
}

/** 单个拼音音节与英文名的相似度 0..1 */
export function syllableSimilarity(syllable: string, name: string): number {
  const a = pinyinTokens(syllable);
  const b = nameTokens(name);
  if (!a.length || !b.length) return 0;
  const dist = weightedDistance(a, b);
  const base = Math.max(0, 1 - dist / Math.max(a.length, b.length));
  // 声母完全一致的奖励，这是人耳最敏感的部分
  const onsetBonus = a[0] !== undefined && a[0] === b[0] ? 0.15 : 0;
  return Math.min(1, base + onsetBonus);
}

/** 整名的谐音分：给定名各音节里取最好的那个，再对额外音节轻微衰减 */
export function namePhoneticScore(syllables: string[], name: string): number {
  if (!syllables.length) return 0;
  let best = 0;
  for (const s of syllables) {
    best = Math.max(best, syllableSimilarity(s, name));
  }
  // 名字越长，谐音越容易被稀释
  const penalty = syllables.length > 2 ? 0.04 * (syllables.length - 2) : 0;
  return Math.max(0, Math.min(1, best - penalty));
}

/** 粗略估算英文名音节数：token 序列里的元音个数（词尾不发音的 e 已在分词时剔除） */
export function estimateSyllables(name: string): number {
  const vowels = nameTokens(name).filter((t) => VOWELS.has(t)).length;
  return Math.max(1, vowels);
}
