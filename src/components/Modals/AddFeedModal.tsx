import React, { useRef, useState } from 'react';
import { X, Rss, Upload, Loader2 } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';

export const AddFeedModal: React.FC = () => {
  const isOpen = usePodcastStore((s) => s.isAddFeedOpen);
  const setOpen = usePodcastStore((s) => s.setAddFeedOpen);
  const subscribeByUrl = usePodcastStore((s) => s.subscribeByUrl);
  const importOpmlText = usePodcastStore((s) => s.importOpmlText);
  const openPodcast = usePodcastStore((s) => s.openPodcast);

  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    setError('');
    try {
      const pod = await subscribeByUrl(url.trim());
      setUrl('');
      setOpen(false);
      openPodcast(pod.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse RSS feed');
    } finally {
      setBusy(false);
    }
  };

  const handleOpml = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      await importOpmlText(text);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OPML file');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 h-14 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h3 className="font-bold text-base flex items-center gap-2">
            <Rss size={17} style={{ color: 'var(--accent)' }} />
            Add Podcast Feed
          </h3>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-xl hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              RSS or Atom Feed URL
            </label>
            <input
              type="url"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://feeds.example.com/podcast.xml"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />

            {error && (
              <div className="text-xs px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !url.trim()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : 'Subscribe'}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <span className="px-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              or import OPML
            </span>
            <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".opml,.xml"
            onChange={(e) => void handleOpml(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Upload size={15} /> Import OPML 2.0 File
          </button>
        </div>
      </div>
    </div>
  );
};
