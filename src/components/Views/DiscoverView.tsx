import React, { useState } from 'react';
import { Search, Plus, Check, Loader2, Rss } from 'lucide-react';
import {
  CURATED_PODCASTS,
  DISCOVER_CATEGORIES,
  searchPodcastDirectory,
} from '../../services/directory';
import type { DirectoryPodcast } from '../../types/podcast';
import { usePodcastStore } from '../../store/usePodcastStore';

export const DiscoverView: React.FC = () => {
  const podcasts = usePodcastStore((s) => s.podcasts);
  const settings = usePodcastStore((s) => s.settings);
  const subscribeByUrl = usePodcastStore((s) => s.subscribeByUrl);
  const openPodcast = usePodcastStore((s) => s.openPodcast);
  const setAddFeedOpen = usePodcastStore((s) => s.setAddFeedOpen);
  const pushToast = usePodcastStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [results, setResults] = useState<DirectoryPodcast[]>(CURATED_PODCASTS);
  const [loading, setLoading] = useState(false);
  const [subscribingUrl, setSubscribingUrl] = useState<string | null>(null);

  const subscribedByUrl = new Map(
    Object.values(podcasts).map((p) => [p.feedUrl.toLowerCase(), p.id])
  );

  const runSearch = async (term: string, categoryId?: string) => {
    if (categoryId) setActiveCategory(categoryId);
    if (!term.trim() || term === 'all') {
      setResults(CURATED_PODCASTS);
      return;
    }
    setLoading(true);
    try {
      const found = await searchPodcastDirectory(term, settings.syncServerUrl || undefined);
      setResults(found);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Directory search failed',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubscribe = async (item: DirectoryPodcast) => {
    const existingId = subscribedByUrl.get(item.feedUrl.toLowerCase());
    if (existingId) {
      openPodcast(existingId);
      return;
    }
    setSubscribingUrl(item.feedUrl);
    try {
      await subscribeByUrl(item.feedUrl);
    } catch (err) {
      pushToast(
        `Could not subscribe: ${err instanceof Error ? err.message : 'Feed error'}`,
        'error'
      );
    } finally {
      setSubscribingUrl(null);
    }
  };

  return (
    <div className="p-4 md:p-7 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Discover</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Search the global podcast directory or subscribe directly via RSS
          </p>
        </div>
        <button
          onClick={() => setAddFeedOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Rss size={14} style={{ color: 'var(--accent)' }} />
          Add by RSS URL
        </button>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query, 'search');
        }}
        className="flex gap-2"
      >
        <div
          className="flex items-center gap-2.5 flex-1 px-4 py-3 rounded-2xl border"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={18} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search podcasts, hosts, or topics (e.g. Linux, History, Tech)..."
            className="bg-transparent outline-none text-sm flex-1"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-3 rounded-2xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : 'Search'}
        </button>
      </form>

      {/* Categories */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {DISCOVER_CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => {
                setQuery(cat.id === 'all' ? '' : cat.label);
                void runSearch(cat.id === 'all' ? '' : cat.id, cat.id);
              }}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 border cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-secondary)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                color: active ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin" style={{ color: 'var(--accent)' }} />
        </div>
      ) : results.length === 0 ? (
        <p className="text-center py-14 text-sm" style={{ color: 'var(--text-muted)' }}>
          No podcasts found. Try a different search term or paste an RSS feed URL directly.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {results.map((item) => {
            const isSub = subscribedByUrl.has(item.feedUrl.toLowerCase());
            const isBusy = subscribingUrl === item.feedUrl;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 p-4 rounded-2xl border"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex gap-3.5">
                  <img
                    src={item.artworkUrl}
                    alt={item.title}
                    loading="lazy"
                    className="w-16 h-16 rounded-xl object-cover shrink-0 bg-black/20"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-sm leading-snug line-clamp-2">{item.title}</h3>
                    <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {item.author}
                    </p>
                    {item.genres.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.genres.slice(0, 2).map((g) => (
                          <span
                            key={g}
                            className="px-1.5 py-0.5 rounded text-[10px]"
                            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {item.description && (
                  <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                    {item.description}
                  </p>
                )}

                <button
                  onClick={() => void handleSubscribe(item)}
                  disabled={isBusy}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
                  style={{
                    backgroundColor: isSub ? 'var(--bg-elevated)' : 'var(--accent)',
                    color: isSub ? 'var(--accent-text)' : '#ffffff',
                  }}
                >
                  {isBusy ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Subscribing...
                    </>
                  ) : isSub ? (
                    <>
                      <Check size={14} /> Subscribed (Open)
                    </>
                  ) : (
                    <>
                      <Plus size={14} /> Subscribe
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
