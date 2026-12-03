export type Gender = "F" | "M" | "U";
export type Mode = "native" | "baby" | "alias";
export type Rarity = "common" | "balanced" | "rare";

/** names.json 里单条记录，字段做了压缩以控制体积 */
export interface NameRecord {
  n: string; // 名字
  g: Gender; // 性别倾向
  t: number; // 累计使用量
  r: number; // 近十年使用量
  py: number; // 流行峰值年
  pc: number; // 峰值年使用量
  fy: number; // 首次出现年
  ly: number; // 最近出现年
  tr: number; // 近期趋势 -1..1
  sk: number; // 性别纯度 0..1
  rk?: number; // 近年排名，0 表示近年无记录
  h?: number[]; // 每十年使用量
}

export interface NamesFile {
  meta: {
    source: string;
    yearRange: [number, number];
    generated: string;
    count: number;
  };
  names: NameRecord[];
}

export interface Query {
  mode: Mode;
  chineseName?: string;
  surname?: string;
  gender?: "F" | "M" | "any";
  rarity?: Rarity;
  vibes?: string[];
  keyword?: string;
}

export interface Candidate {
  name: string;
  score: number;
  gender: Gender;
  rank: number;
  peakYear: number;
  recentShare: number; // 近十年用量占累计的比例
  trend: number;
  syllables: number;
  meaning?: string;
  origin?: string;
  vibes?: string[];
  histogram?: number[];
  parts: {
    phonetic?: number;
    era: number;
    rarity: number;
    trend: number;
    vibe: number;
    length: number;
  };
  reasons: string[];
  warnings: string[];
}
