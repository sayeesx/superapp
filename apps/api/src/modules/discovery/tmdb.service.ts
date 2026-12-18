import { Injectable } from '@nestjs/common';
import { loadMonorepoEnv } from '../../common/env.util';

loadMonorepoEnv();

const TMDB_HOSTS = ['https://api.tmdb.org/3', 'https://api.themoviedb.org/3'] as const;
const TMDB_POSTER_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/w780';
const CACHE_TTL_MS = 15 * 60 * 1000;

export const TMDB_ATTRIBUTION =
  'This product uses the TMDB API but is not endorsed or certified by TMDB.';

const GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
};

interface TmdbMovieSummaryRaw {
  id: number;
  title?: string;
  original_title?: string;
  original_language?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
}

interface TmdbVideoRaw {
  key?: string;
  site?: string;
  type?: string;
  official?: boolean;
  name?: string;
}

interface TmdbDetailRaw extends TmdbMovieSummaryRaw {
  runtime?: number | null;
  genres?: Array<{ id: number; name: string }>;
  videos?: { results?: TmdbVideoRaw[] };
  release_dates?: {
    results?: Array<{
      iso_3166_1: string;
      release_dates: Array<{ certification?: string }>;
    }>;
  };
}

export interface LiveMovieItem {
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

export interface MoviesCatalogResponse {
  sourceMode: 'LIVE_PARTNER' | 'DEMO';
  attribution: string;
  query: string | null;
  languageFilter: string;
  movies: LiveMovieItem[];
  fetchedAt: string;
}

function formatLanguageLabel(code: string): string {
  const map: Record<string, string> = {
    ml: 'Malayalam',
    en: 'English',
    hi: 'Hindi',
    ta: 'Tamil',
    te: 'Telugu',
    kn: 'Kannada',
  };
  return map[code.toLowerCase()] || code.toUpperCase();
}

function formatDuration(runtime?: number | null): string {
  if (!runtime || !Number.isFinite(runtime) || runtime <= 0) return '2h 15m';
  const hrs = Math.floor(runtime / 60);
  const mins = runtime % 60;
  return hrs > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;
}

function formatReleaseLabel(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'In Theatres';
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function pickBestTrailer(videos?: TmdbVideoRaw[]): { key: string; url: string } | null {
  if (!videos || videos.length === 0) return null;
  const yt = videos.filter((v) => v.site === 'YouTube' && Boolean(v.key));
  if (yt.length === 0) return null;
  const preferred =
    yt.find((v) => v.type === 'Trailer' && v.official) ||
    yt.find((v) => v.type === 'Trailer') ||
    yt.find((v) => v.type === 'Teaser' && v.official) ||
    yt[0];
  if (!preferred?.key) return null;
  return {
    key: preferred.key,
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(preferred.key)}`,
  };
}

function pickIndianCertificate(detail?: TmdbDetailRaw): string {
  const results = detail?.release_dates?.results;
  if (Array.isArray(results)) {
    const inEntry = results.find((r) => r.iso_3166_1 === 'IN');
    const inCert = inEntry?.release_dates?.find((d) => Boolean(d.certification?.trim()))?.certification?.trim();
    if (inCert) return inCert;
    const usEntry = results.find((r) => r.iso_3166_1 === 'US');
    const usCert = usEntry?.release_dates?.find((d) => Boolean(d.certification?.trim()))?.certification?.trim();
    if (usCert) return usCert;
  }
  return 'UA';
}

@Injectable()
export class TmdbMoviesService {
  private readonly cache = new Map<string, { expiresAt: number; value: unknown }>();

  private getReadToken(): string {
    return (process.env['TMDB_READ_ACCESS_TOKEN'] || '').trim();
  }

  private getApiKey(): string {
    return (process.env['TMDB_API_KEY'] || '').trim();
  }

  isConfigured(): boolean {
    return this.getReadToken().length > 0 || this.getApiKey().length > 0;
  }

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  private setCached<T>(key: string, value: T, ttlMs = CACHE_TTL_MS): void {
    this.cache.set(key, { expiresAt: Date.now() + ttlMs, value });
  }

  private async tmdbGet<T>(pathWithQuery: string): Promise<T> {
    const token = this.getReadToken();
    const apiKey = this.getApiKey();
    if (!token && !apiKey) {
      throw new Error('TMDB API credentials are not configured on the server.');
    }

    const sep = pathWithQuery.includes('?') ? '&' : '?';
    const suffix = !token && apiKey ? `${sep}api_key=${encodeURIComponent(apiKey)}` : '';
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let lastErr: unknown;
    for (const host of TMDB_HOSTS) {
      try {
        const res = await fetch(`${host}${pathWithQuery}${suffix}`, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(9_000),
        });
        if (!res.ok) {
          throw new Error(`TMDB HTTP ${res.status}`);
        }
        return (await res.json()) as T;
      } catch (err) {
        lastErr = err;
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error('TMDB request failed');
  }

  async getMovieDetailAndTrailer(tmdbId: number): Promise<TmdbDetailRaw | null> {
    const cacheKey = `tmdb:detail:${tmdbId}`;
    const cached = this.getCached<TmdbDetailRaw>(cacheKey);
    if (cached) return cached;

    try {
      const detail = await this.tmdbGet<TmdbDetailRaw>(
        `/movie/${tmdbId}?append_to_response=videos,release_dates&language=en-US`,
      );
      this.setCached(cacheKey, detail, 30 * 60 * 1000);
      return detail;
    } catch {
      return null;
    }
  }

  private mapMovie(summary: TmdbMovieSummaryRaw, detail?: TmdbDetailRaw | null): LiveMovieItem | null {
    const posterPath = detail?.poster_path || summary.poster_path;
    if (!posterPath) return null;

    const backdropPath = detail?.backdrop_path || summary.backdrop_path || posterPath;
    const langCode = (detail?.original_language || summary.original_language || 'en').toLowerCase();
    const langLabel = formatLanguageLabel(langCode);

    const genreNames =
      detail?.genres && detail.genres.length > 0
        ? detail.genres.slice(0, 2).map((g) => g.name)
        : (summary.genre_ids || [])
            .map((id) => GENRE_MAP[id])
            .filter((g): g is string => Boolean(g))
            .slice(0, 2);

    const voteAvg = Number(detail?.vote_average ?? summary.vote_average ?? 0);
    const voteCount = Number(detail?.vote_count ?? summary.vote_count ?? 0);
    const popularity = Number(detail?.popularity ?? summary.popularity ?? 0);
    const trailer = pickBestTrailer(detail?.videos?.results);
    const releaseDate = detail?.release_date || summary.release_date || '';

    const isBlockbuster = langCode === 'en' && (popularity >= 45 || voteCount >= 200);
    const formats = isBlockbuster
      ? ['IMAX 3D', '4K ATMOS', '2D']
      : langCode === 'ml'
        ? ['4K ATMOS', '2D']
        : ['IMAX 2D', '4K ATMOS', '2D'];

    const ratingStr = voteAvg > 0 ? voteAvg.toFixed(1) : 'New';
    const likedLabel =
      voteAvg > 0 ? `${Math.min(99, Math.max(55, Math.round(voteAvg * 10)))}% TMDB` : 'New Release';

    return {
      id: `tmdb-${summary.id}`,
      tmdbId: summary.id,
      title: (detail?.title || summary.title || 'Untitled').trim(),
      originalTitle: (detail?.original_title || summary.original_title || summary.title || '').trim(),
      language: langLabel,
      languageCode: langCode,
      genre: genreNames.length > 0 ? genreNames.join(' • ') : langCode === 'ml' ? 'Malayalam Cinema' : 'Feature Film',
      certificate: pickIndianCertificate(detail ?? undefined),
      duration: formatDuration(detail?.runtime),
      rating: ratingStr,
      voteCount,
      likedLabel,
      releaseDate,
      releaseLabel: formatReleaseLabel(releaseDate),
      synopsis:
        (detail?.overview || summary.overview || '').trim() ||
        'Now playing in cinemas near you. Book seats with instant digital M-Ticket.',
      posterUrl: `${TMDB_POSTER_BASE}${posterPath}`,
      backdropUrl: `${TMDB_BACKDROP_BASE}${backdropPath}`,
      trailerYoutubeKey: trailer?.key ?? null,
      trailerUrl: trailer?.url ?? null,
      formats,
      audioSpec: isBlockbuster ? 'IMAX 3D • Dolby Atmos' : '4K Laser • Dolby Atmos',
      sourceMode: 'LIVE_PARTNER',
    };
  }

  async fetchLiveMovies(options: { language?: string; query?: string } = {}): Promise<MoviesCatalogResponse> {
    const lang = (options.language || 'all').trim().toLowerCase();
    const query = (options.query || '').trim();
    const cacheKey = `tmdb:movies:${lang}:${query.toLowerCase()}`;
    const cached = this.getCached<MoviesCatalogResponse>(cacheKey);
    if (cached) return cached;

    if (!this.isConfigured()) {
      return {
        sourceMode: 'DEMO',
        attribution: TMDB_ATTRIBUTION,
        query: query || null,
        languageFilter: lang,
        movies: [],
        fetchedAt: new Date().toISOString(),
      };
    }

    try {
      let rawCandidates: TmdbMovieSummaryRaw[] = [];

      if (query.length > 0) {
        const res = await this.tmdbGet<{ results?: TmdbMovieSummaryRaw[] }>(
          `/search/movie?query=${encodeURIComponent(query)}&include_adult=false&language=en-US&region=IN&page=1`,
        );
        rawCandidates = (res.results || []).filter((m) => Boolean(m.poster_path)).slice(0, 10);
      } else {
        const [mlPopular, mlRecent, hwNowPlaying, hwPopular] = await Promise.all([
          this.tmdbGet<{ results?: TmdbMovieSummaryRaw[] }>(
            '/discover/movie?include_adult=false&language=en-US&page=1&region=IN&with_original_language=ml&sort_by=popularity.desc&vote_count.gte=10',
          ).catch(() => ({ results: [] })),
          this.tmdbGet<{ results?: TmdbMovieSummaryRaw[] }>(
            '/discover/movie?include_adult=false&language=en-US&page=1&region=IN&with_original_language=ml&sort_by=primary_release_date.desc&vote_count.gte=2',
          ).catch(() => ({ results: [] })),
          this.tmdbGet<{ results?: TmdbMovieSummaryRaw[] }>(
            '/movie/now_playing?language=en-US&page=1&region=IN',
          ).catch(() => ({ results: [] })),
          this.tmdbGet<{ results?: TmdbMovieSummaryRaw[] }>(
            '/discover/movie?include_adult=false&language=en-US&page=1&region=IN&with_original_language=en&sort_by=popularity.desc&vote_count.gte=50',
          ).catch(() => ({ results: [] })),
        ]);

        const mlList = [...(mlPopular.results || []), ...(mlRecent.results || [])].filter(
          (m) => Boolean(m.poster_path) && (m.original_language || 'ml') === 'ml',
        );
        const enList = [...(hwNowPlaying.results || []), ...(hwPopular.results || [])].filter(
          (m) => Boolean(m.poster_path) && (m.original_language || 'en') === 'en',
        );

        const dedupe = (items: TmdbMovieSummaryRaw[], limit: number) => {
          const seen = new Set<number>();
          const out: TmdbMovieSummaryRaw[] = [];
          for (const item of items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              out.push(item);
              if (out.length >= limit) break;
            }
          }
          return out;
        };

        const topMl = dedupe(mlList, 6);
        const topEn = dedupe(enList, 6);

        if (lang === 'ml' || lang === 'malayalam') {
          rawCandidates = topMl;
        } else if (lang === 'en' || lang === 'hollywood') {
          rawCandidates = topEn;
        } else {
          // Interleave Malayalam & Hollywood so Kerala moviegoers see both prominently
          const maxLen = Math.max(topMl.length, topEn.length);
          for (let i = 0; i < maxLen; i += 1) {
            if (topMl[i]) rawCandidates.push(topMl[i]!);
            if (topEn[i]) rawCandidates.push(topEn[i]!);
          }
        }
      }

      const details = await Promise.all(
        rawCandidates.map((m) => this.getMovieDetailAndTrailer(m.id)),
      );

      const movies = rawCandidates
        .map((m, idx) => this.mapMovie(m, details[idx]))
        .filter((m): m is LiveMovieItem => m !== null);

      const result: MoviesCatalogResponse = {
        sourceMode: movies.length > 0 ? 'LIVE_PARTNER' : 'DEMO',
        attribution: TMDB_ATTRIBUTION,
        query: query || null,
        languageFilter: lang,
        movies,
        fetchedAt: new Date().toISOString(),
      };

      if (movies.length > 0) {
        this.setCached(cacheKey, result, query ? 5 * 60 * 1000 : CACHE_TTL_MS);
      }
      return result;
    } catch {
      return {
        sourceMode: 'DEMO',
        attribution: TMDB_ATTRIBUTION,
        query: query || null,
        languageFilter: lang,
        movies: [],
        fetchedAt: new Date().toISOString(),
      };
    }
  }
}
