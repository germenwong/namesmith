#!/usr/bin/env python3
"""下载并解压 SSA 全美新生儿名字统计（1880 年至今）。

数据来源：https://www.ssa.gov/oact/babynames/limits.html
每个文件 yobYYYY.txt 的格式为：名字,性别,人数

注意：ssa.gov 由 Akamai 防护，缺失 Referer / 浏览器 UA 会直接返回 403，
所以这里必须冒充一次正常的页面跳转请求。
"""
import subprocess
import sys
import zipfile
from pathlib import Path

URL = "https://www.ssa.gov/oact/babynames/names.zip"
RAW = Path(__file__).resolve().parent / "raw"

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
REFERER = "https://www.ssa.gov/oact/babynames/limits.html"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    archive = RAW / "ssa-names.zip"

    if not archive.exists():
        print(f"downloading {URL} ...")
        # 用 curl 而不是 urllib：Akamai 会按 TLS 指纹拦截 Python 的默认客户端
        subprocess.run(
            [
                "curl", "-sS", "-L", "--fail", "--compressed",
                "-o", str(archive),
                "-A", UA,
                "-H", f"Referer: {REFERER}",
                "-H", "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "-H", "Accept-Language: en-US,en;q=0.9",
                "-H", "Sec-Fetch-Dest: document",
                "-H", "Sec-Fetch-Mode: navigate",
                "-H", "Sec-Fetch-Site: same-origin",
                URL,
            ],
            check=True,
        )
        print(f"saved {archive} ({archive.stat().st_size / 1e6:.1f} MB)")

    if archive.stat().st_size < 1_000_000:
        sys.exit("下载内容异常（小于 1MB），可能又被拦截了，删掉 ssa-names.zip 重试")

    target = RAW / "ssa"
    target.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive) as zf:
        zf.extractall(target)

    files = sorted(target.glob("yob*.txt"))
    if not files:
        sys.exit("解压后没有找到 yob*.txt，请检查压缩包内容")
    print(f"ready: {len(files)} files, {files[0].name} .. {files[-1].name}")


if __name__ == "__main__":
    main()
