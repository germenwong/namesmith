import { NextResponse } from "next/server";
import { generate } from "@/lib/engine";
import type { Query } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: Query;
  try {
    body = (await req.json()) as Query;
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  if (!body?.mode) {
    return NextResponse.json({ error: "缺少 mode 参数" }, { status: 400 });
  }

  const started = Date.now();
  const results = generate(body, 12);
  return NextResponse.json({
    results,
    took: Date.now() - started,
  });
}
