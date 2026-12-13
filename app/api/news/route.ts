export const runtime = "nodejs";
export const revalidate = 600;

// Haber kaynakları (RSS). Yenisini eklemek için listeye ekleyin.
const FEEDS = [
  { source: "BBC Türkçe", url: "https://feeds.bbci.co.uk/turkce/rss.xml" },
  { source: "TRT Haber", url: "https://www.trthaber.com/manset_articles.rss" },
];

type Item = { title: string; link: string; source: string; date: string | null };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : null;
};

async function readFeed(source: string, url: string): Promise<Item[]> {
  const res = await fetch(url, { next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, 8).map((m) => ({
    title: tag(m[0], "title") ?? "",
    link: tag(m[0], "link") ?? "",
    source,
    date: tag(m[0], "pubDate"),
  }));
}

export async function GET() {
  const results = await Promise.allSettled(FEEDS.map((f) => readFeed(f.source, f.url)));
  const items = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((i) => i.title)
    .sort((a, b) => (Date.parse(b.date ?? "") || 0) - (Date.parse(a.date ?? "") || 0))
    .slice(0, 12);
  return Response.json({ items });
}
