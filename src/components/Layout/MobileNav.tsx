import React from 'react';
import { Home, Library, Compass, ListFilter, Settings } from 'lucide-react';
import { usePodcastStore } from '../../store/usePodcastStore';
import type { NavTab } from '../../types/podcast';

export const MobileNav: React.FC = () => {
  const activeTab = usePodcastStore((s) => s.activeTab);
  const setActiveTab = usePodcastStore((s) => s.setActiveTab);

  const items: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home size={20} /> },
    { id: 'library', label: 'Podcasts', icon: <Library size={20} /> },
    { id: 'discover', label: 'Discover', icon: <Compass size={20} /> },
    { id: 'filters', label: 'Filters', icon: <ListFilter size={20} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={20} /> },
  ];

  return (
    <nav
      className="md:hidden flex items-center justify-around border-t safe-bottom shrink-0 z-30"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {items.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className="flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium cursor-pointer"
            style={{
              color: active ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
