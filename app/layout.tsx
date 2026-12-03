import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "namesmith · 英文名生成与评估",
  description:
    "基于美国社会保障局 146 年真实命名数据，为中文用户、准父母和创作者挑选英文名：谐音、时代感、常见度一次看清。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
