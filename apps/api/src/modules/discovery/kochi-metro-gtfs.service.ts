import { BadRequestException, Injectable } from '@nestjs/common';
import fs from 'fs';
import path from 'path';

export interface GtfsStation {
  stopId: string;
  name: string;
  nameMl: string;
  nameHi: string;
  lat: number;
  lon: number;
  sequence: number;
  wheelchairBoarding: boolean;
}

export interface GtfsCoord {
  lat: number;
  lon: number;
}

export interface GtfsDepartureOption {
  tripId: string;
  serviceId: 'WK' | 'WE';
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  inMinutes: number;
  nextDay: boolean;
}

export interface KochiMetroOverview {
  sourceMode: 'LIVE_PARTNER' | 'DEMO';
  agency: {
    id: string;
    name: string;
    url: string;
    phone: string;
    fareUrl: string;
    timezone: string;
  };
  route: {
    id: string;
    shortName: string;
    longName: string;
    color: string;
  };
  feedVersion: string;
  stationCount: number;
  tripCount: number;
  stations: GtfsStation[];
  shape: GtfsCoord[];
  realtimeStatus: {
    gtfsStaticActive: boolean;
    gtfsRealtimeAvailable: boolean;
    note: string;
  };
}

export interface KochiMetroJourneyPlan {
  from: GtfsStation;
  to: GtfsStation;
  directionLabel: string;
  stopsCount: number;
  intermediateStations: string[];
  distanceKm: number;
  durationMinutes: number;
  fareId: string;
  unitFareMinor: number;
  totalFareMinor: number;
  currency: 'INR';
  passengers: number;
  serviceType: 'WEEKDAY' | 'SUNDAY';
  nextDepartures: GtfsDepartureOption[];
  segmentCoords: GtfsCoord[];
}

interface ParsedTripStop {
  stopId: string;
  seq: number;
  depSec: number;
  arrSec: number;
  depDisplay: string;
  arrDisplay: string;
  distKm: number;
}

interface ParsedTrip {
  tripId: string;
  serviceId: 'WK' | 'WE';
  directionId: number;
  stops: Map<string, ParsedTripStop>;
}

function parseCsvLines(filePath: string): Array<Record<string, string>> {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0]!.split(',').map((h) => h.trim());
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i]!.split(',');
    const row: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      row[headers[c]!] = (cols[c] ?? '').trim();
    }
    rows.push(row);
  }
  return rows;
}

function hmsToSeconds(hms: string): number {
  const [hStr, mStr, sStr] = hms.split(':');
  return Number(hStr || 0) * 3600 + Number(mStr || 0) * 60 + Number(sStr || 0);
}

function formatHm(hms: string): string {
  const [hStr, mStr] = hms.split(':');
  const hh = Number(hStr || 0) % 24;
  return `${String(hh).padStart(2, '0')}:${String(Number(mStr || 0)).padStart(2, '0')}`;
}

function getIstClock(date: Date): { isSunday: boolean; secondsSinceMidnight: number } {
  const istMs = date.getTime() + 330 * 60_000;
  const ist = new Date(istMs);
  return {
    isSunday: ist.getUTCDay() === 0,
    secondsSinceMidnight:
      ist.getUTCHours() * 3600 + ist.getUTCMinutes() * 60 + ist.getUTCSeconds(),
  };
}

function resolveGtfsDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'data/kochi-metro-gtfs'),
    path.resolve(process.cwd(), 'apps/api/data/kochi-metro-gtfs'),
    path.resolve(__dirname, '../../../data/kochi-metro-gtfs'),
    path.resolve(__dirname, '../../../../data/kochi-metro-gtfs'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'stops.txt'))) {
      return dir;
    }
  }
  return null;
}

@Injectable()
export class KochiMetroGtfsService {
  private loaded = false;
  private gtfsAvailable = false;
  private stations: GtfsStation[] = [];
  private stationById = new Map<string, GtfsStation>();
  private fareByPair = new Map<string, { fareId: string; amountMinor: number }>();
  private shapePoints: GtfsCoord[] = [];
  private trips: ParsedTrip[] = [];
  private agencyInfo = {
    id: 'KMRL',
    name: 'Kochi Metro Rail Limited',
    url: 'https://kochimetro.org/',
    phone: '1800 425 0355',
    fareUrl: 'https://kochimetro.org/fare-chart/',
    timezone: 'Asia/Kolkata',
  };
  private feedVersion = '1.0';

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;

    const dir = resolveGtfsDir();
    if (!dir) {
      this.gtfsAvailable = false;
      return;
    }

    // 1. Agency & Feed info
    const agencies = parseCsvLines(path.join(dir, 'agency.txt'));
    if (agencies[0]) {
      this.agencyInfo = {
        id: agencies[0]['agency_id'] || 'KMRL',
        name: agencies[0]['agency_name'] || 'Kochi Metro Rail Limited',
        url: agencies[0]['agency_url'] || 'https://kochimetro.org/',
        phone: agencies[0]['agency_phone'] || '1800 425 0355',
        fareUrl: agencies[0]['agency_fare_url'] || 'https://kochimetro.org/fare-chart/',
        timezone: agencies[0]['agency_timezone'] || 'Asia/Kolkata',
      };
    }
    const feedInfos = parseCsvLines(path.join(dir, 'feed_info.txt'));
    if (feedInfos[0]?.['feed_version']) {
      this.feedVersion = `${feedInfos[0]['feed_version']} (${feedInfos[0]['feed_start_date'] || 'KMRL'})`;
    }

    // 2. Malayalam & Hindi station translations
    const translations = parseCsvLines(path.join(dir, 'translations.txt'));
    const mlMap = new Map<string, string>();
    const hiMap = new Map<string, string>();
    for (const row of translations) {
      if (row['table_name'] === 'stops' && row['field_name'] === 'stop_name') {
        const recId = row['record_id'] || '';
        if (row['language'] === 'ml') mlMap.set(recId, row['translation'] || '');
        if (row['language'] === 'hi') hiMap.set(recId, row['translation'] || '');
      }
    }

    // 3. Stations
    const stopRows = parseCsvLines(path.join(dir, 'stops.txt'));
    this.stations = stopRows.map((row, idx) => {
      const stopId = row['stop_id'] || '';
      const name = row['stop_name'] || stopId;
      const station: GtfsStation = {
        stopId,
        name,
        nameMl: mlMap.get(stopId) || name,
        nameHi: hiMap.get(stopId) || name,
        lat: Number(row['stop_lat'] || 0),
        lon: Number(row['stop_lon'] || 0),
        sequence: idx + 1,
        wheelchairBoarding: row['wheelchair_boarding'] === '1',
      };
      this.stationById.set(stopId.toUpperCase(), station);
      return station;
    });

    // 4. Official Fare Matrix (fare_attributes + fare_rules)
    const fareAttrs = new Map<string, number>();
    for (const row of parseCsvLines(path.join(dir, 'fare_attributes.txt'))) {
      const fareId = row['fare_id'] || '';
      const priceInr = Number(row['price'] || 0);
      if (fareId && Number.isFinite(priceInr)) {
        fareAttrs.set(fareId, Math.round(priceInr * 100));
      }
    }
    for (const row of parseCsvLines(path.join(dir, 'fare_rules.txt'))) {
      const o = (row['origin_id'] || '').toUpperCase();
      const d = (row['destination_id'] || '').toUpperCase();
      const fareId = row['fare_id'] || '';
      const amountMinor = fareAttrs.get(fareId);
      if (o && d && amountMinor !== undefined) {
        this.fareByPair.set(`${o}:${d}`, { fareId, amountMinor });
      }
    }

    // 5. Viaduct GPS Shape (R1_0 downsampled cleanly for fast map polyline rendering)
    const rawShape = parseCsvLines(path.join(dir, 'shapes.txt')).filter(
      (r) => r['shape_id'] === 'R1_0',
    );
    rawShape.sort((a, b) => Number(a['shape_pt_sequence'] || 0) - Number(b['shape_pt_sequence'] || 0));
    const stride = Math.max(1, Math.floor(rawShape.length / 80));
    this.shapePoints = rawShape
      .filter((_, idx) => idx === 0 || idx === rawShape.length - 1 || idx % stride === 0)
      .map((r) => ({ lat: Number(r['shape_pt_lat'] || 0), lon: Number(r['shape_pt_lon'] || 0) }))
      .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lon) && pt.lat !== 0);

    // 6. Trips + Stop Times
    const tripMap = new Map<string, ParsedTrip>();
    for (const row of parseCsvLines(path.join(dir, 'trips.txt'))) {
      const tripId = row['trip_id'] || '';
      if (!tripId) continue;
      tripMap.set(tripId, {
        tripId,
        serviceId: row['service_id'] === 'WE' ? 'WE' : 'WK',
        directionId: Number(row['direction_id'] || 0),
        stops: new Map<string, ParsedTripStop>(),
      });
    }

    for (const row of parseCsvLines(path.join(dir, 'stop_times.txt'))) {
      const trip = tripMap.get(row['trip_id'] || '');
      if (!trip) continue;
      const stopId = (row['stop_id'] || '').toUpperCase();
      const arr = row['arrival_time'] || '';
      const dep = row['departure_time'] || arr;
      trip.stops.set(stopId, {
        stopId,
        seq: Number(row['stop_sequence'] || 0),
        depSec: hmsToSeconds(dep),
        arrSec: hmsToSeconds(arr),
        depDisplay: formatHm(dep),
        arrDisplay: formatHm(arr),
        distKm: Number(row['shape_dist_traveled'] || 0),
      });
    }

    this.trips = [...tripMap.values()];
    this.gtfsAvailable = this.stations.length > 0;
  }

  isLoaded(): boolean {
    this.ensureLoaded();
    return this.gtfsAvailable;
  }

  resolveStation(queryOrId: string): GtfsStation | null {
    this.ensureLoaded();
    const cleaned = queryOrId.trim();
    if (!cleaned) return null;

    const exact = this.stationById.get(cleaned.toUpperCase());
    if (exact) return exact;

    const lower = cleaned.toLowerCase().replace(/\s+metro$/i, '').trim();
    return (
      this.stations.find((s) => s.name.toLowerCase() === lower) ||
      this.stations.find((s) => s.name.toLowerCase().includes(lower) || lower.includes(s.name.toLowerCase())) ||
      this.stations.find((s) => s.nameMl === cleaned) ||
      null
    );
  }

  getOverview(): KochiMetroOverview {
    this.ensureLoaded();
    return {
      sourceMode: this.gtfsAvailable ? 'LIVE_PARTNER' : 'DEMO',
      agency: this.agencyInfo,
      route: {
        id: 'R1',
        shortName: 'Blue Line',
        longName: 'Aluva ↔ Tripunithura (Kochi Metro Line 1)',
        color: '#0D8D5C',
      },
      feedVersion: this.feedVersion,
      stationCount: this.stations.length,
      tripCount: this.trips.length,
      stations: this.stations,
      shape: this.shapePoints,
      realtimeStatus: {
        gtfsStaticActive: this.gtfsAvailable,
        gtfsRealtimeAvailable: false,
        note: 'Official KMRL GTFS Static dataset loaded (stations, coordinates, shapes, schedules & fare matrix). Live train telemetry (GTFS-RT .pb) activates once KMRL IT/Open Mobility API key is provisioned.',
      },
    };
  }

  planJourney(
    fromQuery: string,
    toQuery: string,
    passengers = 1,
    nowDate: Date = new Date(),
  ): KochiMetroJourneyPlan {
    this.ensureLoaded();
    if (!this.gtfsAvailable) {
      throw new BadRequestException({
        code: 'GTFS_UNAVAILABLE',
        message: 'Kochi Metro GTFS dataset is not available on the server.',
      });
    }

    const from = this.resolveStation(fromQuery) || this.stationById.get('ALVA')!;
    const to = this.resolveStation(toQuery) || this.stationById.get('MGRD')!;
    if (from.stopId === to.stopId) {
      throw new BadRequestException({
        code: 'SAME_ORIGIN_DESTINATION',
        message: 'Select two different Kochi Metro stations.',
      });
    }

    const safePax = Number.isFinite(passengers) ? Math.max(1, Math.min(6, Math.round(passengers))) : 1;
    const fareEntry = this.fareByPair.get(`${from.stopId}:${to.stopId}`) ||
      this.fareByPair.get(`${to.stopId}:${from.stopId}`) || {
        fareId: 'F4',
        amountMinor: 3000,
      };

    const goingSouth = from.sequence < to.sequence;
    const lowSeq = Math.min(from.sequence, to.sequence);
    const highSeq = Math.max(from.sequence, to.sequence);
    const orderedSegment = this.stations.filter((s) => s.sequence >= lowSeq && s.sequence <= highSeq);
    if (!goingSouth) orderedSegment.reverse();
    const intermediateStations = orderedSegment.slice(1, -1).map((s) => s.name);
    const stopsCount = Math.abs(to.sequence - from.sequence);

    const { isSunday, secondsSinceMidnight } = getIstClock(nowDate);
    const targetService: 'WK' | 'WE' = isSunday ? 'WE' : 'WK';

    const matchingTrips: Array<{
      tripId: string;
      serviceId: 'WK' | 'WE';
      depSec: number;
      arrSec: number;
      depDisplay: string;
      arrDisplay: string;
      distKm: number;
    }> = [];

    for (const trip of this.trips) {
      if (trip.serviceId !== targetService) continue;
      const fromStop = trip.stops.get(from.stopId);
      const toStop = trip.stops.get(to.stopId);
      if (!fromStop || !toStop || fromStop.seq >= toStop.seq) continue;
      matchingTrips.push({
        tripId: trip.tripId,
        serviceId: trip.serviceId,
        depSec: fromStop.depSec,
        arrSec: toStop.arrSec,
        depDisplay: fromStop.depDisplay,
        arrDisplay: toStop.arrDisplay,
        distKm: Math.max(0.5, Number(Math.abs(toStop.distKm - fromStop.distKm).toFixed(2))),
      });
    }

    matchingTrips.sort((a, b) => a.depSec - b.depSec);

    const upcomingToday = matchingTrips
      .filter((t) => t.depSec >= secondsSinceMidnight - 60)
      .slice(0, 5)
      .map<GtfsDepartureOption>((t) => ({
        tripId: t.tripId,
        serviceId: t.serviceId,
        departureTime: t.depDisplay,
        arrivalTime: t.arrDisplay,
        durationMinutes: Math.max(2, Math.round((t.arrSec - t.depSec) / 60)),
        inMinutes: Math.max(0, Math.round((t.depSec - secondsSinceMidnight) / 60)),
        nextDay: false,
      }));

    const nextDepartures: GtfsDepartureOption[] =
      upcomingToday.length > 0
        ? upcomingToday
        : matchingTrips.slice(0, 5).map((t) => ({
            tripId: t.tripId,
            serviceId: t.serviceId,
            departureTime: t.depDisplay,
            arrivalTime: t.arrDisplay,
            durationMinutes: Math.max(2, Math.round((t.arrSec - t.depSec) / 60)),
            inMinutes: Math.max(1, Math.round((86_400 - secondsSinceMidnight + t.depSec) / 60)),
            nextDay: true,
          }));

    const sampleTrip = matchingTrips[0];
    const durationMinutes =
      nextDepartures[0]?.durationMinutes ?? Math.max(3, Math.round(stopsCount * 2.1));
    const distanceKm = sampleTrip?.distKm ?? Number((stopsCount * 1.1).toFixed(2));

    return {
      from,
      to,
      directionLabel: goingSouth ? 'Towards Tripunithura' : 'Towards Aluva',
      stopsCount,
      intermediateStations,
      distanceKm,
      durationMinutes,
      fareId: fareEntry.fareId,
      unitFareMinor: fareEntry.amountMinor,
      totalFareMinor: fareEntry.amountMinor * safePax,
      currency: 'INR',
      passengers: safePax,
      serviceType: isSunday ? 'SUNDAY' : 'WEEKDAY',
      nextDepartures,
      segmentCoords: orderedSegment.map((s) => ({ lat: s.lat, lon: s.lon })),
    };
  }
}
