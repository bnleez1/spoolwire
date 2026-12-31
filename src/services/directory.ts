import type { DirectoryPodcast } from '../types/podcast';
import { fetchTextWithFallback } from './rss';

export const DISCOVER_CATEGORIES = [
  { id: 'all', label: 'Featured' },
  { id: 'technology', label: 'Technology' },
  { id: 'science', label: 'Science' },
  { id: 'news', label: 'News' },
  { id: 'linux', label: 'Linux & Open Source' },
  { id: 'business', label: 'Business' },
  { id: 'history', label: 'History' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'true crime', label: 'True Crime' },
] as const;

export const CURATED_PODCASTS: DirectoryPodcast[] = [
  {
    id: 'curated-linux-unplugged',
    title: 'LINUX Unplugged',
    author: 'Jupiter Broadcasting',
    feedUrl: 'https://feeds.jupiterbroadcasting.com/lup',
    artworkUrl: 'https://assets.fireside.fm/file/fireside-images/podcasts/images/f/f31a453c-fa15-491f-8618-3f71f1d565e5/cover.jpg',
    genres: ['Technology', 'Linux'],
    description: 'An open show powered by community LINUX Unplugged takes the best attributes of open collaboration and focuses them into a weekly Linux talk show.',
  },
  {
    id: 'curated-darknet-diaries',
    title: 'Darknet Diaries',
    author: 'Jack Rhysider',
    feedUrl: 'https://podcast.darknetdiaries.com/',
    artworkUrl: 'https://darknetdiaries.com/imgs/darknet-diaries.jpg',
    genres: ['Technology', 'True Crime'],
    description: 'Explore true stories of the dark side of the Internet with host Jack Rhysider as he takes you on a journey through the chilling world of hacking and cybercrime.',
  },
  {
    id: 'curated-syntax',
    title: 'Syntax - Tasty Web Development Treats',
    author: 'Wes Bos & Scott Tolinski',
    feedUrl: 'https://feed.syntax.fm/',
    artworkUrl: 'https://syntax.fm/static/logo.png',
    genres: ['Technology', 'Programming'],
    description: 'Full Stack Developers Wes Bos and Scott Tolinski dive deep into web development topics, explaining how they work and talking about their own experiences.',
  },
  {
    id: 'curated-99pi',
    title: '99% Invisible',
    author: 'Roman Mars',
    feedUrl: 'https://feeds.simplecast.com/BqbsxVfO',
    artworkUrl: 'https://image.simplecastcdn.com/images/79204540-0f17-429e-8b93-77a961f47616/655b332e-0a42-4851-a14b-1eb687f0037e/3000x3000/99pi-logo-2023.jpg',
    genres: ['Design', 'Arts'],
    description: 'Design is everywhere in our lives, perhaps most importantly in the places where we’ve just stopped noticing.',
  },
  {
    id: 'curated-hardcore-history',
    title: "Dan Carlin's Hardcore History",
    author: 'Dan Carlin',
    feedUrl: 'https://feeds.feedburner.com/dancarlin/history?format=xml',
    artworkUrl: 'https://www.dancarlin.com/graphics/DC_HH_iTunes.jpg',
    genres: ['History'],
    description: 'In Hardcore History journalist and broadcaster Dan Carlin takes his Martian, unorthodox way of thinking and applies it to the past.',
  },
  {
    id: 'curated-npr-planet-money',
    title: 'Planet Money',
    author: 'NPR',
    feedUrl: 'https://feeds.npr.org/510289/podcast.xml',
    artworkUrl: 'https://media.npr.org/assets/img/2024/01/11/planet-money_sq-3f9f2e1f1e3f0f8f0f9e8f1c7e7c1f9c2a2c7c7b.jpg',
    genres: ['Business', 'News'],
    description: 'The economy explained. Imagine you could call up a friend and say, "Meet me at the bar and tell me what\'s going on with the economy."',
  },
  {
    id: 'curated-science-vs',
    title: 'Science Vs',
    author: 'Spotify Studios',
    feedUrl: 'https://feeds.megaphone.fm/sciencevs',
    artworkUrl: 'https://megaphone.imgix.net/podcasts/e3f0c862-842a-11e8-a16f-6f15a99817a2/image/ScienceVs_Tile.jpg',
    genres: ['Science'],
    description: 'There are a lot of fads, blogs and strong opinions, but then there’s SCIENCE. Science Vs is the show that finds out what’s fact, what’s not, and what’s somewhere in between.',
  },
  {
    id: 'curated-self-hosted',
    title: 'Self-Hosted',
    author: 'Jupiter Broadcasting',
    feedUrl: 'https://feeds.jupiterbroadcasting.com/selfhosted',
    artworkUrl: 'https://assets.fireside.fm/file/fireside-images/podcasts/images/7/7296e34a-2697-479a-adfb-ad32329dd0b0/cover.jpg',
    genres: ['Technology', 'Linux'],
    description: 'Discover new software and hardware to get the best out of your network, control smart devices, and secure your data on cloud services.',
  },
];

interface ITunesResult {
  collectionId: number;
  collectionName: string;
  artistName: string;
  feedUrl?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  genres?: string[];
  trackCount?: number;
}

export async function searchPodcastDirectory(
  query: string,
  proxyBaseUrl?: string,
  limit = 24
): Promise<DirectoryPodcast[]> {
  const term = query.trim();
  if (!term) return CURATED_PODCASTS;

  const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=${limit}&term=${encodeURIComponent(term)}`;

  let data: { results?: ITunesResult[] };
  try {
    // iTunes Search API supports direct CORS in most browsers; fallback to our multi-transport fetcher
    const res = await fetch(url);
    if (res.ok) {
      data = (await res.json()) as { results?: ITunesResult[] };
    } else {
      const text = await fetchTextWithFallback(url, proxyBaseUrl);
      data = JSON.parse(text) as { results?: ITunesResult[] };
    }
  } catch {
    const text = await fetchTextWithFallback(url, proxyBaseUrl);
    data = JSON.parse(text) as { results?: ITunesResult[] };
  }

  return (data.results || [])
    .filter((item) => Boolean(item.feedUrl))
    .map((item) => ({
      id: `itunes_${item.collectionId}`,
      title: item.collectionName,
      author: item.artistName,
      feedUrl: item.feedUrl!,
      artworkUrl: item.artworkUrl600 || item.artworkUrl100 || '',
      genres: (item.genres || []).filter((g) => g !== 'Podcasts'),
      episodeCount: item.trackCount,
    }));
}
