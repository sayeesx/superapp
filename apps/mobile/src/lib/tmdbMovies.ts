import { mobileApiRequest } from './api';
import { FEATURED_MOVIES, type MovieCatalogItem } from './media';

export interface LiveTmdbMovieApiItem {
  id: string;
  tmdbId: number;
  title: string;
  originalTitle: string;
  language: string;
  languageCode: string;
  genre: string;
  certificate: string;
  duration: string;
  rating: string;
  voteCount: number;
  likedLabel: string;
  releaseDate: string;
  releaseLabel: string;
  synopsis: string;
  posterUrl: string;
  backdropUrl: string;
  trailerYoutubeKey: string | null;
  trailerUrl: string | null;
  formats: string[];
  audioSpec: string;
  sourceMode: 'LIVE_PARTNER' | 'DEMO';
}

export interface LiveMoviesApiResponse {
  sourceMode: 'LIVE_PARTNER' | 'DEMO';
  attribution: string;
  query: string | null;
  languageFilter: string;
  movies: LiveTmdbMovieApiItem[];
  fetchedAt: string;
}

export interface EnrichedMovieItem extends MovieCatalogItem {
  tmdbId?: number;
  trailerUrl?: string | null;
  synopsis?: string;
  audioSpec?: string;
  sourceMode?: 'LIVE_PARTNER' | 'DEMO';
}

const ACCENT_PALETTE = ['#065F46', '#1E3A8A', '#7C2D12', '#4C1D95', '#831843', '#0F172A'] as const;

function formatVoteCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return 'New';
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return String(Math.round(count));
}

function buildDefaultCinemas(id: string, formats: string[], isImax: boolean): MovieCatalogItem['cinemas'] {
  const primaryFmt = formats[0] || '4K ATMOS';
  const secondaryFmt = formats[1] || '2D';
  return [
    {
      id: `pvr-lulu-${id}`,
      name: isImax ? 'PVR: IMAX LuLu Mall' : 'PVR: Luxe LuLu Mall',
      distance: '3.4 km',
      amenities: isImax ? ['M-Ticket', 'F&B', 'IMAX Laser'] : ['M-Ticket', 'F&B', 'Dolby Atmos'],
      slots: [
        { time: '03:45 PM', format: primaryFmt, status: 'AVAILABLE', priceMinor: isImax ? 46000 : 28000 },
        { time: '07:15 PM', format: primaryFmt, status: 'FILLING_FAST', priceMinor: isImax ? 52000 : 31000 },
        { time: '10:30 PM', format: secondaryFmt, status: 'AVAILABLE', priceMinor: 25000 },
      ],
    },
    {
      id: `cinepolis-${id}`,
      name: 'Cinépolis: Centre Square',
      distance: '2.1 km',
      amenities: ['M-Ticket', '4K Laser', 'Recliner'],
      slots: [
        { time: '02:30 PM', format: secondaryFmt, status: 'AVAILABLE', priceMinor: 23000 },
        { time: '06:20 PM', format: primaryFmt, status: 'FILLING_FAST', priceMinor: 29000 },
        { time: '09:45 PM', format: secondaryFmt, status: 'AVAILABLE', priceMinor: 24000 },
      ],
    },
  ];
}

export function mapTmdbToEnrichedMovie(item: LiveTmdbMovieApiItem, idx: number): EnrichedMovieItem {
  const isMalayalam = item.languageCode.toLowerCase() === 'ml';
  const isImax = item.formats.some((f) => f.toUpperCase().includes('IMAX'));
  return {
    id: item.id,
    tmdbId: item.tmdbId,
    title: item.title,
    industry: isMalayalam ? 'Malayalam' : 'Hollywood',
    releaseLabel: item.releaseLabel,
    language: isMalayalam ? 'Malayalam' : `${item.language} • Multilingual`,
    certification: item.certificate || 'UA',
    duration: item.duration || '2h 15m',
    genre: item.genre,
    rating: item.rating,
    votes: formatVoteCount(item.voteCount),
    formats: item.formats.length > 0 ? item.formats : ['4K ATMOS', '2D'],
    tag: isMalayalam ? 'MALAYALAM' : 'NOW PLAYING',
    poster: item.posterUrl,
    backdropAccent: ACCENT_PALETTE[idx % ACCENT_PALETTE.length] || '#111827',
    basePriceMinor: isImax ? 34000 : 26000,
    kind: 'MOVIE',
    cinemas: buildDefaultCinemas(item.id, item.formats, isImax),
    trailerUrl: item.trailerUrl,
    synopsis: item.synopsis,
    audioSpec: item.audioSpec,
    sourceMode: item.sourceMode,
  };
}

export async function fetchLiveMoviesForMobile(options: {
  language?: string;
  query?: string;
} = {}): Promise<{ movies: EnrichedMovieItem[]; attribution: string; isLive: boolean }> {
  const params = new URLSearchParams();
  if (options.language) params.set('language', options.language);
  if (options.query?.trim()) params.set('q', options.query.trim());
  const qs = params.toString();

  try {
    const res = await mobileApiRequest<LiveMoviesApiResponse>(`/movies${qs ? `?${qs}` : ''}`);
    if (res.movies && res.movies.length > 0) {
      return {
        movies: res.movies.map((m, idx) => mapTmdbToEnrichedMovie(m, idx)),
        attribution: res.attribution,
        isLive: res.sourceMode === 'LIVE_PARTNER',
      };
    }
  } catch {
    // Graceful fallback when backend or TMDB is unreachable
  }

  return {
    movies: FEATURED_MOVIES,
    attribution: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
    isLive: false,
  };
}
