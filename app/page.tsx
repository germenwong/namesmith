"use client";

import { useState } from "react";
import { VIBES } from "@/lib/curated";
import type { Candidate, Mode, Query, Rarity } from "@/lib/types";

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "native", label: "取英文名", hint: "贴着中文名找谐音，同时避开土味和长辈感。" },
  { id: "baby", label: "给娃取名", hint: "重点看含义、时代感和独特性。" },
  { id: "alias", label: "网名 / 角色名", hint: "氛围感优先，允许小众名和古语名。" },
];

const RARITY: { id: Rarity; label: string }[] = [
  { id: "common", label: "常见好记" },
  { id: "balanced", label: "适中" },
  { id: "rare", label: "小众独特" },
];

function Histogram({ data }: { data: number[] }) {
  const max = Math.max(...data, 1);
  const peak = data.indexOf(Math.max(...data));
  return (
    <div className="hist" aria-hidden>
      {data.map((v, i) => (
        <i
          key={i}
          className={i === peak ? "peak" : undefined}
          style={{ height: `${Math.max(3, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

function Card({ c }: { c: Candidate }) {
  return (
    <article className="card">
      <div className="card-top">
        <div>
          <h3 className="name">
            {c.name}
            <small>{c.syllables} 音节</small>
          </h3>
          {c.meaning && (
            <p className="meaning">
              {c.meaning} · {c.origin}
            </p>
          )}
        </div>
        <div className="score">
          <b>{c.score}</b>
          <span>MATCH</span>
        </div>
      </div>

      <div className="bar">
        <i style={{ width: `${c.score}%` }} />
      </div>

      <ul className="reasons">
        {c.reasons.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>

      {c.warnings.length > 0 && (
        <div className="warns">
          {c.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}

      {c.histogram && <Histogram data={c.histogram} />}
    </article>
  );
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("native");
  const [chineseName, setChineseName] = useState("");
  const [surname, setSurname] = useState("");
  const [gender, setGender] = useState<"F" | "M" | "any">("any");
  const [rarity, setRarity] = useState<Rarity>("balanced");
  const [vibes, setVibes] = useState<string[]>([]);
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const current = MODES.find((m) => m.id === mode)!;

  function toggleVibe(id: string) {
    setVibes((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (mode === "native" && !chineseName.trim()) {
      setError("先输入你的中文名");
      return;
    }

    const query: Query = {
      mode,
      chineseName: mode === "native" ? chineseName.trim() : undefined,
      surname: surname.trim() || undefined,
      gender,
      rarity,
      vibes,
    };

    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      });
      if (!res.ok) throw new Error("生成失败，请重试");
      const data = await res.json();
      setResults(data.results as Candidate[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="wrap">
      <header className="site-header">
        <div className="wordmark">
          <span className="dot" />
          namesmith
        </div>
        <span className="tagline">
          用 146 年真实命名数据，挑一个不会后悔的英文名
        </span>
      </header>

      <div className="tabs" role="tablist">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            className="tab"
            aria-selected={mode === m.id}
            onClick={() => {
              setMode(m.id);
              setResults(null);
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="tab-hint">{current.hint}</p>

      <form className="panel" onSubmit={submit}>
        {mode === "native" && (
          <div className="row" style={{ marginBottom: 18 }}>
            <div className="field">
              <label className="label" htmlFor="cn">
                中文名
              </label>
              <input
                id="cn"
                type="text"
                value={chineseName}
                onChange={(e) => setChineseName(e.target.value)}
                placeholder="例如：李梅"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="sn">
                姓氏（可选，用于检查首字母缩写）
              </label>
              <input
                id="sn"
                type="text"
                value={surname}
                onChange={(e) => setSurname(e.target.value)}
                placeholder="例如：Li"
                autoComplete="off"
              />
            </div>
          </div>
        )}

        <div className="row" style={{ marginBottom: 18 }}>
          <div className="field">
            <label className="label" htmlFor="gender">
              性别
            </label>
            <select
              id="gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as "F" | "M" | "any")}
            >
              <option value="any">不限 / 中性</option>
              <option value="F">女</option>
              <option value="M">男</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="rarity">
              常见度
            </label>
            <select
              id="rarity"
              value={rarity}
              onChange={(e) => setRarity(e.target.value as Rarity)}
            >
              {RARITY.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <span className="label">风格偏好（可多选）</span>
          <div className="chips">
            {VIBES.map((v) => (
              <button
                key={v.id}
                type="button"
                className="chip"
                data-on={vibes.includes(v.id)}
                onClick={() => toggleVibe(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        <button className="submit" type="submit" disabled={loading}>
          {loading ? "正在筛…" : "生成名字"}
        </button>
        {error && (
          <p style={{ color: "var(--warn)", fontSize: 13, margin: "12px 0 0" }}>
            {error}
          </p>
        )}
      </form>

      {loading && <p className="loading">正在比对两万个名字的历史曲线…</p>}

      {results && results.length > 0 && (
        <>
          <div className="results-head">
            <h2>为你筛出的 {results.length} 个名字</h2>
            <span>按综合匹配度排序，每条理由都可以验证</span>
          </div>
          <div className="grid">
            {results.map((c) => (
              <Card key={c.name} c={c} />
            ))}
          </div>
        </>
      )}

      {results && results.length === 0 && (
        <p className="empty">这个条件下没找到合适的名字，试试放宽常见度或性别。</p>
      )}

      <footer>
        namesmith · 数据来源：US Social Security Administration（1880–2025）
        · 近两万个名字的真实使用曲线
      </footer>
    </div>
  );
}
