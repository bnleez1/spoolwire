import type { Podcast, SyncPayload } from '../types/podcast';

export interface OpmlFeedEntry {
  title: string;
  feedUrl: string;
  htmlUrl?: string;
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function exportPodcastsToOpml(podcasts: Podcast[]): string {
  const dateStr = new Date().toUTCString();
  const outlines = podcasts
    .map(
      (p) =>
        `    <outline type="rss" text="${escapeXmlAttr(p.title)}" title="${escapeXmlAttr(
          p.title
        )}" xmlUrl="${escapeXmlAttr(p.feedUrl)}"${
          p.link ? ` htmlUrl="${escapeXmlAttr(p.link)}"` : ''
        } />`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>Spoolwire Subscriptions</title>
    <dateCreated>${dateStr}</dateCreated>
  </head>
  <body>
${outlines}
  </body>
</opml>
`;
}

export function parseOpml(opmlText: string): OpmlFeedEntry[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(opmlText, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Invalid OPML file');
  }

  const outlines = Array.from(doc.querySelectorAll('outline'));
  const feeds: OpmlFeedEntry[] = [];
  const seen = new Set<string>();

  for (const outline of outlines) {
    const xmlUrl = outline.getAttribute('xmlUrl') || outline.getAttribute('xmlurl');
    if (!xmlUrl) continue;
    const cleanUrl = xmlUrl.trim();
    if (!cleanUrl || seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    feeds.push({
      title:
        outline.getAttribute('title') ||
        outline.getAttribute('text') ||
        cleanUrl,
      feedUrl: cleanUrl,
      htmlUrl: outline.getAttribute('htmlUrl') || undefined,
    });
  }

  return feeds;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function validateBackupPayload(raw: string): SyncPayload {
  const parsed = JSON.parse(raw) as Partial<SyncPayload>;
  if (parsed.version !== 1 || !Array.isArray(parsed.podcasts) || !parsed.settings) {
    throw new Error('Unsupported or corrupted Spoolwire backup file');
  }
  return parsed as SyncPayload;
}
