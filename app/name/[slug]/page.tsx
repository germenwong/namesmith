import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CURATED, getCurated, VIBES } from "@/lib/curated";
import { findName } from "@/lib/names";

const DECADE_START = 1880;

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(CURATED).map((n) => ({ slug: n.toLowerCase() }));
}

type Params = { params: Promise<{ slug: string }> };

function resolve(slug: string) {
  const key = Object.keys(CURATED).find((k) => k.toLowerCase() === slug.toLowerCase());
  if (!key) return null;
  const record = findName(key);
  if (!record) return null;
  return { name: key, entry: getCurated(key)!, record };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = resolve(slug);
  if (!data) return { title: "未找到这个名字 — namesmith" };
  const { name, entry, record } = data;
  return {
    title: `${name} 这个名字怎么样？含义、年代与流行度 — namesmith`,
    description: `${name}：${entry.meaning}（${entry.origin}）。流行峰值 ${record.py} 年，近年排名 ${
      record.rk || "—"
    }。用真实命名数据判断它是否过时。`,
  };
}

export default async function NamePage({ params }: Params) {
  const { slug } = await params;
  const data = resolve(slug);
  if (!data) notFound();

  const { name, entry, record } = data;
  const freshShare = record.t > 0 ? record.r / record.t : 0;
  const hist = record.h ?? [];
  const max = Math.max(...hist, 1);
  const peakIdx = hist.indexOf(Math.max(...hist));

  return (
    <div className="wrap detail">
      <Link className="back" href="/">
        ← 回到生成器
      </Link>

      <h1>{name}</h1>
      <p className="lede">
        {entry.meaning} · {entry.origin}
      </p>

      <div className="tags">
        {entry.vibes.map((v) => (
          <span className="tag" key={v}>
            {VIBES.find((x) => x.id === v)?.label ?? v}
          </span>
        ))}
      </div>

      <div className="stats">
        <div className="stat">
          <div className="k">近年排名</div>
          <div className="v">{record.rk || "—"}</div>
        </div>
        <div className="stat">
          <div className="k">流行峰值</div>
          <div className="v">
            {record.py}
            <em>年</em>
          </div>
        </div>
        <div className="stat">
          <div className="k">累计使用</div>
          <div className="v">{(record.t / 1000).toFixed(0)}
            <em>k 人</em>
          </div>
        </div>
        <div className="stat">
          <div className="k">近十年占比</div>
          <div className="v">
            {Math.round(freshShare * 100)}
            <em>%</em>
          </div>
        </div>
        <div className="stat">
          <div className="k">近期趋势</div>
          <div className="v">
            {record.tr > 0 ? "+" : ""}
            {Math.round(record.tr * 100)}
            <em>%</em>
          </div>
        </div>
        <div className="stat">
          <div className="k">性别倾向</div>
          <div className="v">
            {record.g === "U" ? "中性" : record.g === "F" ? "女性" : "男性"}
            <em>{Math.round(record.sk * 100)}%</em>
          </div>
        </div>
      </div>

      {hist.length > 0 && (
        <>
          <p className="section-title">每十年使用人数（1880 — 至今）</p>
          <div className="big-hist">
            {hist.map((v, i) => (
              <div className={`col${i === peakIdx ? " peak" : ""}`} key={i}>
                <i style={{ height: `${Math.max(1, (v / max) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="axis">
            <span>{DECADE_START}</span>
            <span>{DECADE_START + (hist.length - 1) * 10}</span>
          </div>
        </>
      )}

      <p className="lede" style={{ marginTop: 36 }}>
        {freshShare < 0.03
          ? `${name} 的高峰出现在 ${record.py} 年，如今基本退出主流，更适合作为有意的复古选择，而不是默认选项。`
          : freshShare > 0.25
          ? `${name} 目前仍处在活跃期，近十年贡献了它全部使用量的 ${Math.round(
              freshShare * 100
            )}%，是一个当下不会出错的选择。`
          : `${name} 已经过了最热的时候，但仍有稳定使用，属于不抢眼也不突兀的中间地带。`}
      </p>

      <footer>
        namesmith · 数据来源：US Social Security Administration · 仅统计每年出现 ≥5 次的名字
      </footer>
    </div>
  );
}
