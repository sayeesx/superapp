import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateSearchSchema,
  GlobalSearchQuerySchema,
  type CreateSearchDto,
  type ServiceCategoryCode,
} from '@sutra/contracts';
import type { ComparisonSortBy, NormalizedProviderQuote } from '@sutra/provider-sdk';
import { OptionalJwtAuthGuard, type RequestWithContext } from '../../common/auth.guard';
import { ZodValidationPipe } from '../../common/http.util';
import { PrismaService } from '../../prisma/prisma.module';
import { ProviderRegistryService } from '../providers/provider-registry.module';
import { KochiMetroGtfsService } from './kochi-metro-gtfs.service';
import { TmdbMoviesService } from './tmdb.service';

@Injectable()
export class DiscoveryService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProviderRegistryService) private readonly registry: ProviderRegistryService,
    @Inject(TmdbMoviesService) private readonly tmdb: TmdbMoviesService,
    @Inject(KochiMetroGtfsService) private readonly kmrlGtfs: KochiMetroGtfsService,
  ) {}

  async listCategories() {
    const cats = await this.prisma.serviceCategory.findMany({
      where: { isEnabled: true },
      orderBy: { sortOrder: 'asc' },
    });
    const providers = await this.listProviders();

    return cats.map((cat) => {
      const adaptersForCat = this.registry
        .getAllAdapters()
        .filter((a) => a.descriptor.categories.includes(cat.code as ServiceCategoryCode));
      const modes = [...new Set(adaptersForCat.map((a) => a.descriptor.mode))];
      const primaryMode = modes.includes('LIVE_PARTNER')
        ? 'LIVE_PARTNER'
        : modes.includes('SANDBOX')
          ? 'SANDBOX'
          : modes.includes('DEMO')
            ? 'DEMO'
            : modes.includes('DEEPLINK')
              ? 'DEEPLINK'
              : 'UNAVAILABLE';
      return {
        ...cat,
        primaryMode,
        providerCount: providers.filter((p) =>
          adaptersForCat.some((a) => a.descriptor.code === p.code),
        ).length,
      };
    });
  }

  async listProviders() {
    const rows = await this.prisma.provider.findMany({
      include: { integrations: true },
      orderBy: { displayName: 'asc' },
    });
    return rows.map((p) => {
      const integration = p.integrations[0];
      const adapter = this.registry.getAdapter(p.code);
      return {
        id: p.id,
        code: p.code,
        displayName: p.displayName,
        legalEntity: p.legalEntity,
        status: p.status,
        termsUrl: p.termsUrl,
        mode: integration?.mode ?? adapter?.descriptor.mode ?? 'UNAVAILABLE',
        capabilities: integration?.capabilitiesJson ?? adapter?.descriptor.capabilities ?? {},
        regionCodes: integration?.regionCodes ?? adapter?.descriptor.regionCodes ?? [],
        healthStatus: integration?.healthStatus ?? 'UNKNOWN',
        lastHealthCheckAt: integration?.lastHealthCheckAt ?? null,
        attributionText: adapter?.descriptor.attributionText ?? '',
        fulfilmentOwner: adapter?.descriptor.fulfilmentOwner ?? p.displayName,
        categories: adapter?.descriptor.categories ?? [],
      };
    });
  }

  async getHome(userId?: string, city = 'Kochi') {
    const [categories, recentSearches, activeBookings, featureFlags] = await Promise.all([
      this.listCategories(),
      userId
        ? this.prisma.searchSession.findMany({
            where: { userId },
            include: { category: true },
            orderBy: { createdAt: 'desc' },
            take: 5,
          })
        : Promise.resolve([]),
      userId
        ? this.prisma.booking.findMany({
            where: {
              userId,
              status: { in: ['PAYMENT_PENDING', 'PROVIDER_PENDING', 'PENDING_RECONCILIATION', 'CONFIRMED'] },
            },
            include: { provider: true, category: true, quote: true },
            orderBy: { createdAt: 'desc' },
            take: 3,
          })
        : Promise.resolve([]),
      this.prisma.featureFlag.findMany(),
    ]);

    return {
      environmentMode: process.env['APP_ENV'] || 'SANDBOX',
      city,
      greetingContext: {
        headline: 'Every Indian journey, one honest app.',
        subheadline:
          'Compare compliant providers, verify fares before you pay, and keep every ticket in one booking vault.',
      },
      categories,
      quickActions: [
        { id: 'qa-bus', label: 'Kozhikode → Kochi Bus', categoryCode: 'travel_bus', route: '/travel?tab=bus&origin=Kozhikode&destination=Kochi', mode: 'SANDBOX' },
        { id: 'qa-hotel', label: 'Bengaluru Hotels', categoryCode: 'travel_hotel', route: '/travel?tab=hotel&destination=Bengaluru', mode: 'SANDBOX' },
        { id: 'qa-airport', label: 'Airport Cab Compare', categoryCode: 'mobility', route: '/mobility?origin=MG%20Road&destination=Cochin%20Airport', mode: 'SANDBOX' },
        { id: 'qa-metro', label: 'Metro QR Ticket', categoryCode: 'public_transit', route: '/transit', mode: 'DEMO' },
      ],
      popularServices: [
        { title: 'Intercity AC Sleeper Buses', subtitle: 'Full end-to-end GDS Sandbox booking + test payments', categoryCode: 'travel_bus', mode: 'SANDBOX', route: '/travel?tab=bus' },
        { title: 'Curated City Stays', subtitle: 'Instant B2B hotel sandbox confirmation & free cancellation', categoryCode: 'travel_hotel', mode: 'SANDBOX', route: '/travel?tab=hotel' },
        { title: 'ONDC Open Mobility', subtitle: 'Compliant side-by-side fare & ETA comparison', categoryCode: 'mobility', mode: 'SANDBOX', route: '/mobility' },
        { title: 'Malabar Biryani & Local Kitchens', subtitle: 'Menu customisation & order flow demo', categoryCode: 'food', mode: 'DEMO', route: '/food' },
      ],
      relevantDeals: [
        { id: 'deal-1', title: 'Zero hidden convenience surcharge', description: 'Every tax and platform fee is disclosed upfront before payment.', tag: 'Price Transparency', mode: 'SANDBOX' },
        { id: 'deal-2', title: 'Kochi Metro + Feeder Day Pass', description: 'Simulated ONDC transit pass for ₹120/day.', tag: 'Demo Transit', mode: 'DEMO' },
      ],
      recentSearches: recentSearches.map((s) => ({
        id: s.id,
        categoryCode: s.category.code,
        categoryName: s.category.name,
        origin: s.originJson,
        destination: s.destinationJson,
        createdAt: s.createdAt,
      })),
      activeBookings: activeBookings.map((b) => ({
        id: b.id,
        clientReference: b.clientReference,
        status: b.status,
        title: b.quote.title,
        subtitle: b.quote.subtitle,
        providerName: b.provider.displayName,
        categoryCode: b.category.code,
        amountMinor: b.amountMinor,
        currency: b.currency,
        pnrOrVoucherCode: b.pnrOrVoucherCode,
        sourceMode: b.quote.sourceMode,
        createdAt: b.createdAt,
      })),
      featureFlags: Object.fromEntries(featureFlags.map((f) => [f.key, f.enabled])),
    };
  }

  /** Category-aware global search intent router */
  async globalSearch(queryText: string, city = 'Kochi') {
    const q = queryText.toLowerCase();
    const intents: Array<{
      categoryCode: ServiceCategoryCode;
      title: string;
      subtitle: string;
      route: string;
      mode: string;
      suggestedParams: Record<string, string>;
    }> = [];

    const routeMatch = queryText.match(/([a-zA-Z\s]+?)\s+to\s+([a-zA-Z\s]+)/i);
    if (routeMatch) {
      const origin = routeMatch[1]!.trim();
      const dest = routeMatch[2]!.trim();
      intents.push(
        {
          categoryCode: 'travel_bus',
          title: `Intercity Buses: ${origin} → ${dest}`,
          subtitle: 'Live GDS Sandbox fares, seats & instant test booking',
          route: `/travel?tab=bus&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}`,
          mode: 'SANDBOX',
          suggestedParams: { origin, destination: dest },
        },
        {
          categoryCode: 'travel_flight',
          title: `Flights: ${origin} → ${dest}`,
          subtitle: 'Domestic flight schedules & fee breakdown (Demo)',
          route: `/travel?tab=flight&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}`,
          mode: 'DEMO',
          suggestedParams: { origin, destination: dest },
        },
        {
          categoryCode: 'travel_train',
          title: `Trains: ${origin} → ${dest}`,
          subtitle: 'Authorised IRCTC handoff notice',
          route: `/travel?tab=train&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}`,
          mode: 'DEEPLINK',
          suggestedParams: { origin, destination: dest },
        },
      );
    }

    if (/(taxi|cab|auto|airport|ride|bike|uber|ola)/.test(q)) {
      intents.push({
        categoryCode: 'mobility',
        title: `Ride Comparison: ${queryText}`,
        subtitle: 'Compare ONDC & partner cabs; Uber/Ola external handoff',
        route: `/mobility?destination=${encodeURIComponent(queryText)}`,
        mode: 'SANDBOX',
        suggestedParams: { destination: queryText },
      });
    }

    if (/(biryani|food|dosa|coffee|restaurant|grocery|groceries|eat|dinner|lunch)/.test(q)) {
      intents.push({
        categoryCode: 'food',
        title: `Food & Groceries: ${queryText}`,
        subtitle: 'Local kitchens menu demo & Swiggy external handoff',
        route: `/food?cuisine=${encodeURIComponent(queryText.replace(/near me/gi, '').trim())}`,
        mode: 'DEMO',
        suggestedParams: { cuisine: queryText },
      });
    }

    if (/(movie|cinema|concert|event|ticket|show)/.test(q)) {
      intents.push({
        categoryCode: 'entertainment',
        title: `Movies & Events in ${city}`,
        subtitle: 'Cinema showtimes, seat map demo & BookMyShow handoff',
        route: `/entertainment?q=${encodeURIComponent(queryText)}`,
        mode: 'DEMO',
        suggestedParams: { q: queryText },
      });
    }

    if (/(hotel|stay|resort|room)/.test(q)) {
      const cityMatch = queryText.match(/in\s+([a-zA-Z\s]+)/i);
      const targetCity = cityMatch ? cityMatch[1]!.trim() : city;
      intents.push({
        categoryCode: 'travel_hotel',
        title: `Hotels in ${targetCity}`,
        subtitle: 'B2B Hotel Sandbox with free cancellation & instant voucher',
        route: `/travel?tab=hotel&destination=${encodeURIComponent(targetCity)}`,
        mode: 'SANDBOX',
        suggestedParams: { destination: targetCity },
      });
    }

    if (/(train|rail|irctc)/.test(q) && !routeMatch) {
      intents.push({
        categoryCode: 'travel_train',
        title: 'Indian Railways (IRCTC Handoff)',
        subtitle: 'Official IRCTC portal route — transparent PSP compliance notice',
        route: '/travel?tab=train',
        mode: 'DEEPLINK',
        suggestedParams: {},
      });
    }

    if (/(metro|transit|feeder|pass)/.test(q)) {
      intents.push({
        categoryCode: 'public_transit',
        title: 'Metro & Public Transit QR Tickets',
        subtitle: 'Kochi Metro & city transit ONDC demo passes',
        route: '/transit',
        mode: 'DEMO',
        suggestedParams: {},
      });
    }

    if (/(shop|deal|headphone|kurta|backpack|fashion|electronic)/.test(q)) {
      intents.push({
        categoryCode: 'shopping',
        title: `Shopping & Deals: ${queryText}`,
        subtitle: 'Curated offers demo',
        route: '/shopping',
        mode: 'DEMO',
        suggestedParams: {},
      });
    }

    if (intents.length === 0) {
      intents.push(
        {
          categoryCode: 'travel_bus',
          title: `Search Intercity Buses for "${queryText}"`,
          subtitle: 'Sandbox booking enabled',
          route: `/travel?tab=bus&destination=${encodeURIComponent(queryText)}`,
          mode: 'SANDBOX',
          suggestedParams: { destination: queryText },
        },
        {
          categoryCode: 'mobility',
          title: `Find Rides to "${queryText}"`,
          subtitle: 'ONDC & compliant cab comparison',
          route: `/mobility?destination=${encodeURIComponent(queryText)}`,
          mode: 'SANDBOX',
          suggestedParams: { destination: queryText },
        },
        {
          categoryCode: 'food',
          title: `Explore Food matching "${queryText}"`,
          subtitle: 'Restaurants & quick commerce demo',
          route: `/food?cuisine=${encodeURIComponent(queryText)}`,
          mode: 'DEMO',
          suggestedParams: { cuisine: queryText },
        },
      );
    }

    return {
      query: queryText,
      city,
      routedIntents: intents,
    };
  }

  async createSearch(dto: CreateSearchDto, userId?: string) {
    const category = await this.prisma.serviceCategory.findUnique({
      where: { code: dto.categoryCode },
    });
    if (!category || !category.isEnabled) {
      throw new BadRequestException({
        code: 'CATEGORY_UNAVAILABLE',
        message: `Service category ${dto.categoryCode} is currently unavailable.`,
        retryable: false,
      });
    }

    const searchSession = await this.prisma.searchSession.create({
      data: {
        userId: userId ?? null,
        categoryId: category.id,
        originJson: dto.origin ? (dto.origin as object) : undefined,
        destinationJson: dto.destination ? (dto.destination as object) : undefined,
        criteriaJson: dto as unknown as object,
      },
    });

    const sortMap: Record<string, ComparisonSortBy> = {
      CHEAPEST: 'CHEAPEST',
      FASTEST_PICKUP: 'FASTEST_PICKUP',
      SHORTEST_JOURNEY: 'SHORTEST_JOURNEY',
    };
    const sortBy = sortMap[dto.sortBy || 'CHEAPEST'] || 'CHEAPEST';

    const comparison = await this.registry.comparisonEngine.execute(
      this.registry.getAllAdapters(),
      dto,
      sortBy,
    );

    const allQuotes: NormalizedProviderQuote[] = [
      ...comparison.comparableQuotes,
      ...comparison.externalHandoffs,
    ];

    // Enrich public_transit Single Journey quotes with official KMRL GTFS station fare & schedule
    if (dto.categoryCode === 'public_transit' && this.kmrlGtfs.isLoaded()) {
      const originName = dto.origin?.name?.trim() || 'Aluva';
      const destName = dto.destination?.name?.trim() || 'MG Road';
      try {
        const plan = this.kmrlGtfs.planJourney(originName, destName, dto.passengers || 1);
        const sjt = allQuotes.find((q) => q.vehicleOrProductClass === 'METRO_QR_SINGLE');
        if (sjt) {
          sjt.title = `Kochi Metro QR • ${plan.from.name} → ${plan.to.name}`;
          sjt.subtitle = `KMRL Official GTFS • ${plan.stopsCount} stops • ${plan.durationMinutes} min • Next: ${plan.nextDepartures[0]?.departureTime || 'Scheduled'}`;
          sjt.amountMinor = plan.unitFareMinor;
          sjt.pickupEtaMinutes = plan.nextDepartures[0]?.inMinutes ?? 5;
          sjt.estimatedDurationMinutes = plan.durationMinutes;
          sjt.fareBreakdown = [
            {
              code: 'KMRL_GTFS_FARE',
              label: `Official KMRL Fare (${plan.from.stopId} → ${plan.to.stopId}, ${plan.fareId})`,
              amountMinor: plan.unitFareMinor,
              currency: 'INR',
            },
          ];
          sjt.metadata = {
            ...sjt.metadata,
            fromStopId: plan.from.stopId,
            toStopId: plan.to.stopId,
            origin: plan.from.name,
            destination: plan.to.name,
            fareId: plan.fareId,
            stopsCount: plan.stopsCount,
            distanceKm: plan.distanceKm,
            nextDeparture: plan.nextDepartures[0]?.departureTime ?? null,
          };
        }
      } catch {
        // Keep base transit quote if custom non-KMRL origin/destination requested
      }
    }

    const providerMap = new Map(
      (await this.prisma.provider.findMany()).map((p) => [p.code, p]),
    );

    const persistedQuotes = [];
    for (const q of allQuotes) {
      const provider = providerMap.get(q.providerCode);
      if (!provider) continue;
      const saved = await this.prisma.quote.create({
        data: {
          searchSessionId: searchSession.id,
          providerId: provider.id,
          providerQuoteRef: q.providerQuoteRef,
          title: q.title,
          subtitle: q.subtitle,
          amountMinor: q.amountMinor,
          currency: q.currency,
          fareType: q.fareType,
          fareBreakdownJson: q.fareBreakdown as unknown as object,
          availabilityStatus: q.availabilityStatus,
          vehicleOrProductClass: q.vehicleOrProductClass,
          pickupEtaMinutes: q.pickupEtaMinutes,
          estimatedDurationMinutes: q.estimatedDurationMinutes,
          quotedAt: q.quotedAt,
          expiresAt: q.expiresAt,
          termsSnapshotJson: {
            cancellationPolicy: q.cancellationPolicy,
            fulfilmentOwner: q.fulfilmentOwner,
            allowsCompetitiveComparison: q.allowsCompetitiveComparison,
            supportsHostedCheckout: q.supportsHostedCheckout,
            metadata: q.metadata,
          } as object,
          sourceMode: q.mode,
          deepLinkUrl: q.deepLinkUrl,
        },
        include: { provider: true },
      });
      persistedQuotes.push(this.formatQuote(saved));
    }

    let comparableQuotes = persistedQuotes.filter((q) => q.allowsCompetitiveComparison);
    // When live Duffel Sandbox flight offers succeed, prefer them over static demo flight fixtures
    if (
      category.code === 'travel_flight' &&
      comparableQuotes.some((q) => q.providerCode === 'duffel_flights_sbx')
    ) {
      comparableQuotes = comparableQuotes.filter((q) => q.providerCode === 'duffel_flights_sbx');
    }
    const externalHandoffs = persistedQuotes.filter((q) => !q.allowsCompetitiveComparison);
    const hostedCheckoutQuotes = [
      ...comparableQuotes.filter((q) => q.supportsHostedCheckout),
      ...externalHandoffs.filter((q) => q.supportsHostedCheckout),
    ];

    return {
      searchId: searchSession.id,
      categoryCode: category.code,
      categoryName: category.name,
      comparableQuotes,
      externalHandoffs,
      hostedCheckoutQuotes,
      providerReports: comparison.providerReports,
      createdAt: searchSession.createdAt,
    };
  }

  async getSearchResults(searchId: string) {
    const session = await this.prisma.searchSession.findUnique({
      where: { id: searchId },
      include: {
        category: true,
        quotes: {
          include: { provider: true },
          orderBy: { amountMinor: 'asc' },
        },
      },
    });
    if (!session) {
      throw new NotFoundException({ code: 'SEARCH_NOT_FOUND', message: 'Search session not found' });
    }
    const formatted = session.quotes.map((q) => this.formatQuote(q));
    return {
      searchId: session.id,
      categoryCode: session.category.code,
      categoryName: session.category.name,
      criteria: session.criteriaJson,
      comparableQuotes: formatted.filter((q) => q.allowsCompetitiveComparison),
      externalHandoffs: formatted.filter((q) => !q.allowsCompetitiveComparison),
      createdAt: session.createdAt,
    };
  }

  async getQuote(quoteId: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: { provider: true, searchSession: { include: { category: true } } },
    });
    if (!quote) {
      throw new NotFoundException({ code: 'QUOTE_NOT_FOUND', message: 'Quote not found' });
    }
    return this.formatQuote(quote);
  }

  async revalidateQuote(quoteId: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: { provider: true },
    });
    if (!quote) {
      throw new NotFoundException({ code: 'QUOTE_NOT_FOUND', message: 'Quote not found' });
    }

    const adapter = this.registry.getAdapter(quote.provider.code);
    if (!adapter) {
      throw new BadRequestException({ code: 'PROVIDER_ADAPTER_MISSING', message: 'Provider adapter unavailable' });
    }

    const terms = (quote.termsSnapshotJson as Record<string, unknown>) || {};
    const result = await adapter.revalidateQuote({
      providerQuoteRef: quote.providerQuoteRef,
      amountMinor: quote.amountMinor,
      expiresAt: quote.expiresAt,
      fareBreakdown: (quote.fareBreakdownJson as Array<{ code: string; label: string; amountMinor: number; currency: string }>) || [],
      metadata: (terms['metadata'] as Record<string, unknown>) || {},
    });

    if (!result.supported) {
      return {
        quoteId: quote.id,
        supported: false,
        valid: false,
        reason: result.reason,
        deepLinkUrl: quote.deepLinkUrl,
      };
    }

    if (result.valid && (result.priceChanged || result.expiresAt.getTime() !== quote.expiresAt.getTime())) {
      await this.prisma.quote.update({
        where: { id: quote.id },
        data: {
          amountMinor: result.currentAmountMinor,
          fareBreakdownJson: result.fareBreakdown as unknown as object,
          expiresAt: result.expiresAt,
        },
      });
    }

    return {
      quoteId: quote.id,
      ...result,
    };
  }

  getLiveMovies(language?: string, query?: string) {
    return this.tmdb.fetchLiveMovies({ language, query });
  }

  async getMovieTrailer(tmdbId: number) {
    const detail = await this.tmdb.getMovieDetailAndTrailer(tmdbId);
    if (!detail) {
      throw new NotFoundException({ code: 'MOVIE_NOT_FOUND', message: 'Movie details unavailable.' });
    }
    const yt = (detail.videos?.results || []).filter((v) => v.site === 'YouTube' && Boolean(v.key));
    const best =
      yt.find((v) => v.type === 'Trailer' && v.official) ||
      yt.find((v) => v.type === 'Trailer') ||
      yt[0];
    return {
      tmdbId,
      title: detail.title || '',
      trailerYoutubeKey: best?.key ?? null,
      trailerUrl: best?.key ? `https://www.youtube.com/watch?v=${encodeURIComponent(best.key)}` : null,
      trailerName: best?.name ?? null,
    };
  }

  getKochiMetroOverview() {
    return this.kmrlGtfs.getOverview();
  }

  planKochiMetroJourney(from: string, to: string, passengers = 1) {
    return this.kmrlGtfs.planJourney(from, to, passengers);
  }

  private formatQuote(q: {
    id: string;
    searchSessionId: string;
    provider: { code: string; displayName: string };
    sourceMode: string;
    title: string;
    subtitle: string;
    vehicleOrProductClass: string;
    amountMinor: number;
    currency: string;
    fareType: string;
    pickupEtaMinutes: number | null;
    estimatedDurationMinutes: number | null;
    availabilityStatus: string;
    quotedAt: Date;
    expiresAt: Date;
    fareBreakdownJson: unknown;
    termsSnapshotJson: unknown;
    deepLinkUrl: string | null;
  }) {
    const terms = (q.termsSnapshotJson as Record<string, unknown>) || {};
    return {
      id: q.id,
      searchSessionId: q.searchSessionId,
      providerCode: q.provider.code,
      providerName: q.provider.displayName,
      mode: q.sourceMode,
      allowsCompetitiveComparison: Boolean(terms['allowsCompetitiveComparison']),
      supportsHostedCheckout: Boolean(terms['supportsHostedCheckout']),
      title: q.title,
      subtitle: q.subtitle,
      vehicleOrProductClass: q.vehicleOrProductClass,
      amountMinor: q.amountMinor,
      currency: q.currency.trim(),
      fareType: q.fareType,
      pickupEtaMinutes: q.pickupEtaMinutes,
      estimatedDurationMinutes: q.estimatedDurationMinutes,
      availabilityStatus: q.availabilityStatus,
      quotedAt: q.quotedAt.toISOString(),
      expiresAt: q.expiresAt.toISOString(),
      fareBreakdown: q.fareBreakdownJson,
      cancellationPolicy: String(terms['cancellationPolicy'] ?? ''),
      fulfilmentOwner: String(terms['fulfilmentOwner'] ?? q.provider.displayName),
      deepLinkUrl: q.deepLinkUrl,
      metadata: (terms['metadata'] as Record<string, unknown>) ?? {},
    };
  }
}

@ApiTags('Discovery & Search')
@Controller()
export class DiscoveryController {
  constructor(@Inject(DiscoveryService) private readonly discoveryService: DiscoveryService) {}

  @Get('movies')
  getMovies(@Query('language') language?: string, @Query('q') q?: string) {
    return this.discoveryService.getLiveMovies(language, q);
  }

  @Get('movies/:tmdbId/trailer')
  getMovieTrailer(@Param('tmdbId') tmdbId: string) {
    const parsed = Number(tmdbId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new BadRequestException({ code: 'INVALID_TMDB_ID', message: 'Valid numeric TMDB ID required.' });
    }
    return this.discoveryService.getMovieTrailer(parsed);
  }

  @Get('transit/kochi-metro/overview')
  getKochiMetroOverview() {
    return this.discoveryService.getKochiMetroOverview();
  }

  @Get('transit/kochi-metro/plan')
  planKochiMetro(
    @Query('from') from = 'ALVA',
    @Query('to') to = 'MGRD',
    @Query('pax') pax = '1',
  ) {
    return this.discoveryService.planKochiMetroJourney(from, to, Number(pax || 1));
  }

  @Get('categories')
  getCategories() {
    return this.discoveryService.listCategories();
  }

  @Get('providers')
  getProviders() {
    return this.discoveryService.listProviders();
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get('home')
  getHome(@Req() req: RequestWithContext, @Query('city') city?: string) {
    return this.discoveryService.getHome(req.user?.sub, city || 'Kochi');
  }

  @Get('search/global')
  globalSearch(@Query(new ZodValidationPipe(GlobalSearchQuerySchema)) query: { q: string; city?: string }) {
    return this.discoveryService.globalSearch(query.q, query.city || 'Kochi');
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post('searches')
  createSearch(
    @Req() req: RequestWithContext,
    @Body(new ZodValidationPipe(CreateSearchSchema)) body: CreateSearchDto,
  ) {
    return this.discoveryService.createSearch(body, req.user?.sub);
  }

  @Get('searches/:searchId/results')
  getResults(@Param('searchId') searchId: string) {
    return this.discoveryService.getSearchResults(searchId);
  }

  @Get('quotes/:quoteId')
  getQuote(@Param('quoteId') quoteId: string) {
    return this.discoveryService.getQuote(quoteId);
  }

  @Post('quotes/:quoteId/revalidate')
  revalidateQuote(@Param('quoteId') quoteId: string) {
    return this.discoveryService.revalidateQuote(quoteId);
  }
}

@Module({
  controllers: [DiscoveryController],
  providers: [TmdbMoviesService, KochiMetroGtfsService, DiscoveryService],
  exports: [DiscoveryService, TmdbMoviesService, KochiMetroGtfsService],
})
export class DiscoveryModule {}
