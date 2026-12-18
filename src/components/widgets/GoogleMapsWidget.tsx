import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowUpDown,
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Star,
  TrainFront,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Language } from '../../lib/i18n';
import {
  LIQUID_EASE,
  LIQUID_SPRING,
  LIQUID_TAP,
  SPRING_ENTRY_ANIMATE,
  TOOL_CARD_INITIAL,
  TOOL_CARD_SPRING,
  useIsCoarsePointer,
} from '../../lib/motion';

export type MapsTravelMode = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

export interface GoogleMapsWidgetProps {
  lang: Language;
  initialQuery?: string;
  initialOrigin?: string;
  initialDestination?: string;
  initialTravelMode?: MapsTravelMode;
}

interface PlaceResultItem {
  id: string;
  name: string;
  address: string;
  location: google.maps.LatLngLiteral;
  rating?: number;
  userRatingCount?: number;
  primaryType?: string;
  googleMapsURI?: string;
  isOpenNow?: boolean;
}

interface RouteStepItem {
  instruction: string;
  distanceMeters?: number;
}

interface RouteSummaryState {
  distanceMeters: number;
  durationMillis: number;
  steps: RouteStepItem[];
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_CENTER_EN: google.maps.LatLngLiteral = { lat: 40.7484, lng: -73.9857 };
const DEFAULT_CENTER_TR: google.maps.LatLngLiteral = { lat: 41.0082, lng: 28.9784 };

function isGmpQuotaError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err ?? '');
  return /429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|QuotaExceeded/i.test(raw);
}

function notifyGmpQuotaIfApplicable(err: unknown): boolean {
  if (isGmpQuotaError(err)) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    return true;
  }
  return false;
}

function toLatLngLiteral(loc: unknown): google.maps.LatLngLiteral | null {
  if (!loc || typeof loc !== 'object') return null;
  const candidate = loc as { lat?: number | (() => number); lng?: number | (() => number) };
  const lat = typeof candidate.lat === 'function' ? candidate.lat() : candidate.lat;
  const lng = typeof candidate.lng === 'function' ? candidate.lng() : candidate.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return null;
}

function formatDistance(meters: number, lang: Language): string {
  if (!Number.isFinite(meters) || meters <= 0) return '—';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  const formatted = km >= 100 ? Math.round(km).toString() : km.toFixed(1);
  return lang === 'tr' ? `${formatted.replace('.', ',')} km` : `${formatted} km`;
}

function formatDuration(millis: number, lang: Language): string {
  if (!Number.isFinite(millis) || millis <= 0) return '—';
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return lang === 'tr' ? `${mins} dk` : `${mins} min`;
  }
  if (mins === 0) {
    return lang === 'tr' ? `${hours} sa` : `${hours} hr`;
  }
  return lang === 'tr' ? `${hours} sa ${mins} dk` : `${hours} hr ${mins} min`;
}

function normalizeTravelMode(raw?: string): MapsTravelMode {
  const upper = (raw || '').trim().toUpperCase();
  if (upper === 'WALKING' || upper === 'BICYCLING' || upper === 'TRANSIT') {
    return upper;
  }
  return 'DRIVING';
}

function buildGoogleMapsDirectionsUrl(
  origin: string,
  destination: string,
  travelMode: MapsTravelMode
): string {
  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: travelMode.toLowerCase(),
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

interface MapsWorkspaceInnerProps {
  lang: Language;
  initialQuery?: string;
  initialOrigin?: string;
  initialDestination?: string;
  initialTravelMode?: MapsTravelMode;
}

function MapsWorkspaceInner({
  lang,
  initialQuery,
  initialOrigin,
  initialDestination,
  initialTravelMode,
}: MapsWorkspaceInnerProps) {
  const isTr = lang === 'tr';
  const prefersReducedMotion = useReducedMotion();
  const isCoarsePointer = useIsCoarsePointer();
  const canHoverAnimate = !prefersReducedMotion && !isCoarsePointer;
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const loadingStatus = useApiLoadingStatus();

  const hasInitialRoute = Boolean(initialOrigin?.trim() && initialDestination?.trim());

  const [mode, setMode] = useState<'places' | 'directions'>(
    hasInitialRoute ? 'directions' : 'places'
  );

  // Places Search State
  const [queryInput, setQueryInput] = useState(initialQuery?.trim() || '');
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery?.trim() || '');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [places, setPlaces] = useState<PlaceResultItem[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  // Explicit click-triggered user location (never auto-requested on mount)
  const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Directions State
  const [originInput, setOriginInput] = useState(initialOrigin?.trim() || '');
  const [destinationInput, setDestinationInput] = useState(initialDestination?.trim() || '');
  const [submittedOrigin, setSubmittedOrigin] = useState(initialOrigin?.trim() || '');
  const [submittedDestination, setSubmittedDestination] = useState(initialDestination?.trim() || '');
  const [travelMode, setTravelMode] = useState<MapsTravelMode>(
    normalizeTravelMode(initialTravelMode)
  );
  const [routeSummary, setRouteSummary] = useState<RouteSummaryState | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [stepsExpanded, setStepsExpanded] = useState(false);

  // Deduplication & Imperative Overlay Refs (never store Google Maps overlays in React state)
  const lastPlaceKeyRef = useRef<string | null>(null);
  const placeInFlightRef = useRef<{ key: string; promise: Promise<unknown> } | null>(null);
  const lastRouteKeyRef = useRef<string | null>(null);
  const routeInFlightRef = useRef<{ key: string; promise: Promise<unknown> } | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const waypointMarkersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);

  const clearRouteOverlays = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    waypointMarkersRef.current.forEach((m) => {
      m.map = null;
    });
    waypointMarkersRef.current = [];
  }, []);

  // Notify quota banner if Maps JS SDK reports AUTH_FAILURE
  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [loadingStatus]);

  // Cleanup imperative overlays on unmount or when leaving Directions mode
  useEffect(() => {
    if (mode !== 'directions') {
      clearRouteOverlays();
      lastRouteKeyRef.current = null;
    }
  }, [mode, clearRouteOverlays]);

  useEffect(() => {
    return () => {
      clearRouteOverlays();
    };
  }, [clearRouteOverlays]);

  // Explicit click-triggered geolocation consent
  const handleLocateMe = useCallback(
    (fillAsOrigin = false) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setLocationNotice(
          isTr
            ? 'Bu tarayıcı konum servisini desteklemiyor.'
            : 'Geolocation is not supported by this browser.'
        );
        return;
      }
      setLocating(true);
      setLocationNotice(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: google.maps.LatLngLiteral = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setUserLocation(coords);
          setLocating(false);
          if (map) {
            map.panTo(coords);
            map.setZoom(14);
          }
          if (fillAsOrigin) {
            const coordStr = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
            setOriginInput(coordStr);
          }
        },
        () => {
          setLocating(false);
          setLocationNotice(
            isTr
              ? 'Konum izni verilmedi. Adres veya şehir adı yazarak arayabilirsin.'
              : 'Location permission was declined. You can search by address or city name instead.'
          );
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    },
    [isTr, map]
  );

  // Primitive keys for StrictMode-safe Places search effect
  const userLatKey = userLocation ? userLocation.lat.toFixed(3) : '';
  const userLngKey = userLocation ? userLocation.lng.toFixed(3) : '';

  useEffect(() => {
    if (mode !== 'places') return;
    const trimmed = submittedQuery.trim();
    if (!trimmed) {
      setPlaces([]);
      setSelectedPlaceId(null);
      setPlacesError(null);
      setPlacesLoading(false);
      lastPlaceKeyRef.current = null;
      return;
    }
    if (!placesLib || !map) return;

    const requestKey = `${trimmed}|open:${openNowOnly ? 1 : 0}|loc:${userLatKey},${userLngKey}`;
    if (lastPlaceKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    let activePromise: Promise<{ places?: unknown[] }>;

    if (placeInFlightRef.current?.key === requestKey) {
      activePromise = placeInFlightRef.current.promise as Promise<{ places?: unknown[] }>;
    } else {
      const request: Record<string, unknown> = {
        textQuery: trimmed,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'regularOpeningHours',
          'googleMapsURI',
          'primaryTypeDisplayName',
          'businessStatus',
        ],
        maxResultCount: 10,
      };
      if (openNowOnly) {
        request.isOpenNow = true;
      }
      if (userLatKey && userLngKey) {
        request.locationBias = {
          center: { lat: Number(userLatKey), lng: Number(userLngKey) },
          radius: 12000,
        };
      }

      const PlaceCtor = (placesLib as unknown as {
        Place: { searchByText: (req: Record<string, unknown>) => Promise<{ places?: unknown[] }> };
      }).Place;

      activePromise = PlaceCtor.searchByText(request);
      placeInFlightRef.current = { key: requestKey, promise: activePromise };
    }

    setPlacesLoading(true);
    setPlacesError(null);

    activePromise
      .then((response) => {
        if (cancelled) return;
        if (placeInFlightRef.current?.key === requestKey) {
          placeInFlightRef.current = null;
        }
        lastPlaceKeyRef.current = requestKey;
        setPlacesLoading(false);

        const rawPlaces = Array.isArray(response?.places) ? response.places : [];
        const normalized: PlaceResultItem[] = [];

        for (const raw of rawPlaces) {
          const item = raw as Record<string, unknown>;
          const loc = toLatLngLiteral(item.location);
          if (!loc) continue;
          const displayName =
            typeof item.displayName === 'string'
              ? item.displayName
              : typeof (item.displayName as { text?: string } | undefined)?.text === 'string'
                ? String((item.displayName as { text?: string }).text)
                : '';
          const primaryType =
            typeof item.primaryTypeDisplayName === 'string'
              ? item.primaryTypeDisplayName
              : typeof (item.primaryTypeDisplayName as { text?: string } | undefined)?.text === 'string'
                ? String((item.primaryTypeDisplayName as { text?: string }).text)
                : undefined;

          const opening = item.regularOpeningHours as
            | { isOpen?: () => boolean; openNow?: boolean }
            | undefined;
          let isOpenNow: boolean | undefined;
          if (typeof opening?.isOpen === 'function') {
            try {
              isOpenNow = Boolean(opening.isOpen());
            } catch {
              isOpenNow = undefined;
            }
          } else if (typeof opening?.openNow === 'boolean') {
            isOpenNow = opening.openNow;
          }

          normalized.push({
            id: typeof item.id === 'string' && item.id ? item.id : `place-${normalized.length}`,
            name: displayName || (isTr ? 'Adsız yer' : 'Unnamed place'),
            address: typeof item.formattedAddress === 'string' ? item.formattedAddress : '',
            location: loc,
            rating: typeof item.rating === 'number' ? item.rating : undefined,
            userRatingCount:
              typeof item.userRatingCount === 'number' ? item.userRatingCount : undefined,
            primaryType,
            googleMapsURI:
              typeof item.googleMapsURI === 'string' ? item.googleMapsURI : undefined,
            isOpenNow,
          });
        }

        setPlaces(normalized);
        if (normalized.length === 0) {
          setSelectedPlaceId(null);
          setPlacesError(
            isTr
              ? 'Bu arama için canlı sonuç bulunamadı. Farklı bir yer adı veya şehir deneyebilirsin.'
              : 'No live places matched this search. Try a broader query or include a city name.'
          );
          return;
        }

        setSelectedPlaceId(normalized[0].id);

        if (normalized.length === 1) {
          map.panTo(normalized[0].location);
          map.setZoom(15);
        } else if (typeof google !== 'undefined' && google.maps?.LatLngBounds) {
          const bounds = new google.maps.LatLngBounds();
          normalized.forEach((p) => bounds.extend(p.location));
          map.fitBounds(bounds, 48);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (placeInFlightRef.current?.key === requestKey) {
          placeInFlightRef.current = null;
        }
        // Latch lastPlaceKeyRef so failed inputs never auto-retry in a loop
        lastPlaceKeyRef.current = requestKey;
        setPlacesLoading(false);
        setPlaces([]);
        setSelectedPlaceId(null);

        const isQuota = notifyGmpQuotaIfApplicable(err);
        setPlacesError(
          isQuota
            ? isTr
              ? 'Google Haritalar arama kotası geçici olarak doldu.'
              : 'Google Maps search quota has been temporarily reached.'
            : isTr
              ? 'Yer araması şu anda tamamlanamadı. Lütfen sorguyu kontrol edip tekrar dene.'
              : 'Could not complete place search right now. Please adjust your query and try again.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [mode, submittedQuery, openNowOnly, userLatKey, userLngKey, placesLib, map, isTr]);

  // StrictMode-safe Routes API effect
  useEffect(() => {
    if (mode !== 'directions') return;
    const orig = submittedOrigin.trim();
    const dest = submittedDestination.trim();

    if (!orig || !dest) {
      clearRouteOverlays();
      lastRouteKeyRef.current = null;
      setRouteSummary(null);
      setRouteError(null);
      setRouteLoading(false);
      return;
    }
    if (!routesLib || !map) return;

    const requestKey = `${orig}->${dest}:${travelMode}`;
    if (lastRouteKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: Promise<{ routes?: unknown[] }>;

    if (routeInFlightRef.current?.key === requestKey) {
      activePromise = routeInFlightRef.current.promise as Promise<{ routes?: unknown[] }>;
    } else {
      clearRouteOverlays();
      lastRouteKeyRef.current = null;

      const RouteCtor = (routesLib as unknown as {
        Route: {
          computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: unknown[] }>;
        };
      }).Route;

      activePromise = RouteCtor.computeRoutes({
        origin: orig,
        destination: dest,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      });
      routeInFlightRef.current = { key: requestKey, promise: activePromise };
    }

    setRouteLoading(true);
    setRouteError(null);

    activePromise
      .then(async (response) => {
        if (cancelled) return;
        if (routeInFlightRef.current?.key === requestKey) {
          routeInFlightRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        setRouteLoading(false);

        const routes = Array.isArray(response?.routes) ? response.routes : [];
        const primaryRoute = routes[0] as
          | {
              distanceMeters?: number;
              durationMillis?: number;
              viewport?: google.maps.LatLngBounds;
              legs?: Array<{
                steps?: Array<{
                  instructions?: string;
                  navigationInstruction?: { instructions?: string };
                  distanceMeters?: number;
                }>;
              }>;
              createPolylines?: () => google.maps.Polyline[];
              createWaypointAdvancedMarkers?: () =>
                | google.maps.marker.AdvancedMarkerElement[]
                | Promise<google.maps.marker.AdvancedMarkerElement[]>;
            }
          | undefined;

        if (!primaryRoute) {
          clearRouteOverlays();
          setRouteSummary(null);
          setRouteError(
            isTr
              ? 'Bu iki nokta arasında seçili ulaşım türü için rota bulunamadı.'
              : 'No route could be found between these locations for the selected travel mode.'
          );
          return;
        }

        // Render route polylines in useRef
        if (typeof primaryRoute.createPolylines === 'function') {
          const newPolylines = primaryRoute.createPolylines();
          newPolylines.forEach((polyline) => {
            polyline.setOptions({
              strokeColor: '#2563EB',
              strokeWeight: 5,
              strokeOpacity: 0.9,
            });
            polyline.setMap(map);
          });
          polylinesRef.current = newPolylines;
        }

        // Render waypoint markers in useRef
        if (typeof primaryRoute.createWaypointAdvancedMarkers === 'function') {
          try {
            const markers = await Promise.resolve(primaryRoute.createWaypointAdvancedMarkers());
            if (!cancelled && Array.isArray(markers)) {
              markers.forEach((m) => {
                m.map = map;
              });
              waypointMarkersRef.current = markers;
            }
          } catch {
            // Non-fatal if waypoint markers helper is unavailable
          }
        }

        if (cancelled) return;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        const extractedSteps: RouteStepItem[] = [];
        for (const leg of primaryRoute.legs || []) {
          for (const step of leg.steps || []) {
            const rawInstr =
              step.instructions || step.navigationInstruction?.instructions || '';
            const cleanInstr = rawInstr.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (cleanInstr) {
              extractedSteps.push({
                instruction: cleanInstr,
                distanceMeters:
                  typeof step.distanceMeters === 'number' ? step.distanceMeters : undefined,
              });
            }
          }
        }

        setRouteSummary({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps: extractedSteps,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (routeInFlightRef.current?.key === requestKey) {
          routeInFlightRef.current = null;
        }
        // Latch key so failed requests never auto-retry in a loop
        lastRouteKeyRef.current = requestKey;
        clearRouteOverlays();
        setRouteLoading(false);
        setRouteSummary(null);

        const isQuota = notifyGmpQuotaIfApplicable(err);
        setRouteError(
          isQuota
            ? isTr
              ? 'Google Haritalar rota kotası geçici olarak doldu.'
              : 'Google Maps routing quota has been temporarily reached.'
            : isTr
              ? 'Rota hesaplanamadı. Başlangıç ve varış adreslerini netleştirip tekrar dene.'
              : 'Could not compute directions. Check the origin and destination and try again.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [mode, submittedOrigin, submittedDestination, travelMode, routesLib, map, clearRouteOverlays, isTr]);

  const selectedPlace = useMemo(
    () => places.find((p) => p.id === selectedPlaceId) || null,
    [places, selectedPlaceId]
  );

  const handlePlaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryInput.trim();
    if (!cleaned) return;
    lastPlaceKeyRef.current = null;
    setSubmittedQuery(cleaned);
  };

  const handleRouteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const orig = originInput.trim();
    const dest = destinationInput.trim();
    if (!orig || !dest) return;
    lastRouteKeyRef.current = null;
    setSubmittedOrigin(orig);
    setSubmittedDestination(dest);
  };

  const handleDirectionsToPlace = (place: PlaceResultItem) => {
    const destLabel = place.address ? `${place.name}, ${place.address}` : place.name;
    setDestinationInput(destLabel);
    const defaultOrigin = userLocation
      ? `${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)}`
      : originInput.trim();
    if (defaultOrigin) {
      setOriginInput(defaultOrigin);
      lastRouteKeyRef.current = null;
      setSubmittedOrigin(defaultOrigin);
      setSubmittedDestination(destLabel);
    }
    setMode('directions');
  };

  const handleSwapEndpoints = () => {
    const nextOrigin = destinationInput;
    const nextDest = originInput;
    setOriginInput(nextOrigin);
    setDestinationInput(nextDest);
    if (nextOrigin.trim() && nextDest.trim()) {
      lastRouteKeyRef.current = null;
      setSubmittedOrigin(nextOrigin.trim());
      setSubmittedDestination(nextDest.trim());
    }
  };

  const travelModeOptions: Array<{
    id: MapsTravelMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'DRIVING', label: isTr ? 'Araba' : 'Drive', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'WALKING', label: isTr ? 'Yürüyüş' : 'Walk', icon: <Footprints className="w-3.5 h-3.5" /> },
    { id: 'TRANSIT', label: isTr ? 'Toplu Taşıma' : 'Transit', icon: <TrainFront className="w-3.5 h-3.5" /> },
    { id: 'BICYCLING', label: isTr ? 'Bisiklet' : 'Bike', icon: <Bike className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-3">
      {/* Top Mode Switcher & Locate Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label={isTr ? 'Harita modu' : 'Map mode'}
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surf)] border border-[var(--bd)]/70"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'places'}
            onClick={() => setMode('places')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'places'
                ? 'bg-[var(--tx)] text-[var(--bg)]'
                : 'text-[var(--mut)] hover:text-[var(--tx)]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>{isTr ? 'Yerleri Keşfet' : 'Explore Places'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'directions'}
            onClick={() => setMode('directions')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'directions'
                ? 'bg-[var(--tx)] text-[var(--bg)]'
                : 'text-[var(--mut)] hover:text-[var(--tx)]'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{isTr ? 'Yol Tarifi' : 'Directions'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleLocateMe(mode === 'directions' && !originInput.trim())}
          disabled={locating}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <LocateFixed className="w-3.5 h-3.5" />
          )}
          <span>{isTr ? 'Konumumu kullan' : 'Use my location'}</span>
        </button>
      </div>

      {locationNotice && (
        <p className="text-[11px] text-[var(--mut)]">{locationNotice}</p>
      )}

      {/* Search / Directions Control Bar */}
      {mode === 'places' ? (
        <form onSubmit={handlePlaceSubmit} className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={
                  isTr
                    ? 'Yer, kafe, restoran veya adres ara (ör. Galata çevresi kahveciler)'
                    : 'Search places, cafés, landmarks, or addresses...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/50"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/50 text-xs text-[var(--tx)] cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={openNowOnly}
                  onChange={(e) => {
                    lastPlaceKeyRef.current = null;
                    setOpenNowOnly(e.target.checked);
                  }}
                  className="accent-[var(--tx)] rounded cursor-pointer"
                />
                <span>{isTr ? 'Şu an açık' : 'Open now'}</span>
              </label>
              <button
                type="submit"
                disabled={placesLoading || !queryInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {placesLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>{isTr ? 'Ara' : 'Search'}</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRouteSubmit} className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-center">
            <input
              type="text"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
              placeholder={isTr ? 'Başlangıç noktası (ör. Kadıköy)' : 'Starting point (e.g., Union Square)'}
              className="w-full px-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/50"
            />
            <button
              type="button"
              onClick={handleSwapEndpoints}
              aria-label={isTr ? 'Başlangıç ve varışı değiştir' : 'Swap origin and destination'}
              className="p-2 rounded-xl border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer justify-self-center"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
            <input
              type="text"
              value={destinationInput}
              onChange={(e) => setDestinationInput(e.target.value)}
              placeholder={isTr ? 'Varış noktası (ör. Beşiktaş)' : 'Destination (e.g., Golden Gate Bridge)'}
              className="w-full px-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/50"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surf)] border border-[var(--bd)]/70">
              {travelModeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    lastRouteKeyRef.current = null;
                    setTravelMode(opt.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    travelMode === opt.id
                      ? 'bg-[var(--tx)] text-[var(--bg)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={routeLoading || !originInput.trim() || !destinationInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
            >
              {routeLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Navigation className="w-3.5 h-3.5" />
              )}
              <span>{isTr ? 'Rota Oluştur' : 'Get Directions'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Map Canvas Container — Explicit height is mandatory for Google Maps rendering */}
      <div className="relative w-full h-[340px] sm:h-[380px] rounded-xl overflow-hidden border border-[var(--bd)] bg-[var(--surf)]">
        {loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <MapPin className="w-6 h-6 text-[var(--mut)]" />
            <p className="text-xs font-semibold text-[var(--tx)]">
              {isTr ? 'Google Haritalar yüklenemedi' : 'Google Maps could not be loaded'}
            </p>
            <p className="text-[11px] text-[var(--mut)] max-w-sm">
              {isTr
                ? 'Harita API anahtarı veya kota sınırına ulaşılmış olabilir. Lütfen sayfayı yenileyin veya daha sonra tekrar deneyin.'
                : 'The Maps API key may have reached its demo quota or failed authentication. Please try again later.'}
            </p>
          </div>
        ) : (
          <GoogleMap
            defaultCenter={isTr ? DEFAULT_CENTER_TR : DEFAULT_CENTER_EN}
            defaultZoom={12}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={true}
            className="w-full h-full"
          >
            {userLocation && (
              <AdvancedMarker
                position={userLocation}
                title={isTr ? 'Konumunuz' : 'Your location'}
              >
                <span className="block w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-md" />
              </AdvancedMarker>
            )}

            {mode === 'places' &&
              places.map((place) => {
                const isSelected = place.id === selectedPlaceId;
                return (
                  <AdvancedMarker
                    key={place.id}
                    position={place.location}
                    title={place.name}
                    onClick={() => {
                      setSelectedPlaceId(place.id);
                      map?.panTo(place.location);
                    }}
                  >
                    <Pin
                      background={isSelected ? '#1D4ED8' : '#EA4335'}
                      borderColor={isSelected ? '#1E3A8A' : '#B91C1C'}
                      glyphColor="#FFFFFF"
                    />
                  </AdvancedMarker>
                );
              })}

            {mode === 'places' && selectedPlace && (
              <InfoWindow
                position={selectedPlace.location}
                onCloseClick={() => setSelectedPlaceId(null)}
                pixelOffset={[0, -34]}
              >
                <motion.div
                  key={selectedPlace.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.97 }}
                  animate={SPRING_ENTRY_ANIMATE}
                  transition={TOOL_CARD_SPRING}
                  className="max-w-[230px] text-neutral-900 space-y-1.5 py-0.5"
                >
                  <div className="text-xs font-semibold leading-snug">{selectedPlace.name}</div>
                  {(selectedPlace.primaryType || selectedPlace.rating !== undefined) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600">
                      {selectedPlace.rating !== undefined && (
                        <span className="inline-flex items-center gap-0.5 font-medium text-neutral-800 tabular-nums">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                          {selectedPlace.rating.toFixed(1)}
                          {selectedPlace.userRatingCount !== undefined && (
                            <span className="text-neutral-500 font-normal">
                              ({selectedPlace.userRatingCount.toLocaleString()})
                            </span>
                          )}
                        </span>
                      )}
                      {selectedPlace.primaryType && <span>· {selectedPlace.primaryType}</span>}
                    </div>
                  )}
                  {selectedPlace.address && (
                    <p className="text-[11px] text-neutral-600 leading-snug">
                      {selectedPlace.address}
                    </p>
                  )}
                  {selectedPlace.isOpenNow !== undefined && (
                    <p
                      className={`text-[11px] font-medium ${
                        selectedPlace.isOpenNow ? 'text-emerald-700 font-semibold' : 'text-rose-600'
                      }`}
                    >
                      {selectedPlace.isOpenNow
                        ? isTr
                          ? 'Şu an açık'
                          : 'Open now'
                        : isTr
                          ? 'Şu an kapalı'
                          : 'Closed now'}
                    </p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <motion.button
                      type="button"
                      whileHover={canHoverAnimate ? { scale: 1.02 } : undefined}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                      transition={LIQUID_TAP}
                      onClick={() => handleDirectionsToPlace(selectedPlace)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-neutral-900 text-white text-[11px] font-medium hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>{isTr ? 'Yol tarifi' : 'Directions'}</span>
                    </motion.button>
                    {selectedPlace.googleMapsURI && (
                      <a
                        href={selectedPlace.googleMapsURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                      >
                        <span>{isTr ? 'Haritalar' : 'Maps'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </motion.div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}

        <AnimatePresence>
          {(placesLoading || routeLoading) && (
            <motion.div
              key="maps-loading-pill"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -6, scale: 0.96 }}
              animate={SPRING_ENTRY_ANIMATE}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
              transition={TOOL_CARD_SPRING}
              className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--card)]/95 border border-[var(--bd)] text-[11px] font-medium text-[var(--tx)] shadow-sm"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>
                {placesLoading
                  ? isTr
                    ? 'Canlı yerler aranıyor...'
                    : 'Searching live places...'
                  : isTr
                    ? 'Rota hesaplanıyor...'
                    : 'Computing route...'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Places Results List or Error */}
      <AnimatePresence mode="wait">
        {mode === 'places' && placesError && (
          <motion.div
            key="places-error"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: LIQUID_EASE }}
            className="rounded-xl border border-[var(--bd)] bg-[var(--surf)]/50 px-3.5 py-2.5 text-xs text-[var(--mut)]"
          >
            {placesError}
          </motion.div>
        )}

        {mode === 'places' && places.length > 0 && (
          <motion.div
            key={`places-list-${submittedQuery}-${openNowOnly ? 'open' : 'all'}`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: LIQUID_EASE }}
            className="space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
              <span className="font-medium tabular-nums">
                {isTr
                  ? `${places.length} canlı yer bulundu`
                  : `${places.length} live places found`}
              </span>
              <span>{isTr ? 'Ayrıntılar için bir yere tıkla' : 'Select a place to inspect'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto px-0.5 py-1">
              {places.map((place, idx) => {
                const active = place.id === selectedPlaceId;
                return (
                  <motion.div
                    key={place.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
                    animate={SPRING_ENTRY_ANIMATE}
                    transition={{
                      ...TOOL_CARD_SPRING,
                      delay: prefersReducedMotion ? 0 : Math.min(idx * 0.035, 0.24),
                    }}
                    whileHover={
                      canHoverAnimate
                        ? { y: -2, scale: 1.008, transition: LIQUID_SPRING }
                        : undefined
                    }
                    whileTap={
                      prefersReducedMotion
                        ? undefined
                        : { scale: 0.988, transition: LIQUID_TAP }
                    }
                    onClick={() => {
                      setSelectedPlaceId(place.id);
                      map?.panTo(place.location);
                      map?.setZoom(15);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedPlaceId(place.id);
                        map?.panTo(place.location);
                        map?.setZoom(15);
                      }
                    }}
                    className={`group/loc flex items-start justify-between gap-2 p-2.5 rounded-xl border text-left transition-[border-color,background-color,box-shadow] duration-200 cursor-pointer will-change-transform ${
                      active
                        ? 'border-[var(--tx)]/50 bg-[var(--surf)] shadow-[0_6px_16px_-10px_rgba(0,0,0,0.22)] dark:shadow-[0_6px_16px_-10px_rgba(0,0,0,0.55)]'
                        : 'border-[var(--bd)]/80 bg-[var(--card)] hover:border-[var(--tx)]/40 hover:bg-[var(--surf)]/65 hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.2)] dark:hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.55)]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-[var(--tx)] truncate">
                        {place.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)]">
                        {place.rating !== undefined && (
                          <span className="inline-flex items-center gap-0.5 font-medium text-[var(--tx)] tabular-nums shrink-0">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {place.rating.toFixed(1)}
                          </span>
                        )}
                        {place.primaryType && <span className="truncate">{place.primaryType}</span>}
                        {place.isOpenNow !== undefined && (
                          <span
                            className={`shrink-0 ${
                              place.isOpenNow
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            · {place.isOpenNow ? (isTr ? 'Açık' : 'Open') : isTr ? 'Kapalı' : 'Closed'}
                          </span>
                        )}
                      </div>
                      {place.address && (
                        <div className="text-[11px] text-[var(--mut)] truncate">{place.address}</div>
                      )}
                    </div>
                    <motion.button
                      type="button"
                      whileHover={canHoverAnimate ? { scale: 1.08 } : undefined}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                      transition={LIQUID_TAP}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDirectionsToPlace(place);
                      }}
                      title={isTr ? 'Buraya yol tarifi al' : 'Directions here'}
                      aria-label={isTr ? `${place.name} için yol tarifi` : `Directions to ${place.name}`}
                      className="p-1.5 rounded-lg text-[var(--mut)] group-hover/loc:text-[var(--tx)] hover:bg-[var(--bg)] transition-colors shrink-0 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                    </motion.button>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Directions Summary & Turn-by-Turn Steps */}
      <AnimatePresence mode="wait">
        {mode === 'directions' && routeError && (
          <motion.div
            key="route-error"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: LIQUID_EASE }}
            className="rounded-xl border border-[var(--bd)] bg-[var(--surf)]/50 px-3.5 py-2.5 text-xs text-[var(--mut)]"
          >
            {routeError}
          </motion.div>
        )}

        {mode === 'directions' && routeSummary && (
          <motion.div
            key={`route-summary-${submittedOrigin}-${submittedDestination}-${travelMode}`}
            initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
            animate={SPRING_ENTRY_ANIMATE}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.985 }}
            transition={TOOL_CARD_SPRING}
            whileHover={
              canHoverAnimate
                ? { y: -1, transition: LIQUID_SPRING }
                : undefined
            }
            className="rounded-xl border border-[var(--bd)] bg-[var(--surf)]/45 hover:border-[var(--tx)]/35 hover:shadow-[0_6px_18px_-10px_rgba(0,0,0,0.16)] dark:hover:shadow-[0_6px_18px_-10px_rgba(0,0,0,0.45)] transition-[border-color,box-shadow] duration-200 p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tx)] tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[var(--mut)]" />
                  <span>{formatDuration(routeSummary.durationMillis, lang)}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[var(--mut)] tabular-nums">
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{formatDistance(routeSummary.distanceMeters, lang)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {routeSummary.steps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStepsExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] text-[11px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                  >
                    <span>
                      {stepsExpanded
                        ? isTr
                          ? 'Adımları gizle'
                          : 'Hide steps'
                        : isTr
                          ? `Adımlar (${routeSummary.steps.length})`
                          : `Steps (${routeSummary.steps.length})`}
                    </span>
                    {stepsExpanded ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                )}
                {submittedOrigin && submittedDestination && (
                  <a
                    href={buildGoogleMapsDirectionsUrl(
                      submittedOrigin,
                      submittedDestination,
                      travelMode
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[11px] font-medium hover:opacity-90 transition-opacity"
                  >
                    <span>{isTr ? 'Google Haritalar’da aç' : 'Open in Google Maps'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {stepsExpanded && routeSummary.steps.length > 0 && (
                <motion.ol
                  key="route-steps"
                  initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.24, ease: LIQUID_EASE }}
                  className="border-t border-[var(--bd)]/70 pt-2.5 space-y-1.5 max-h-48 overflow-y-auto overflow-x-hidden pr-1"
                >
                  {routeSummary.steps.map((step, idx) => (
                    <motion.li
                      key={`${idx}-${step.instruction.slice(0, 20)}`}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.18,
                        ease: LIQUID_EASE,
                        delay: prefersReducedMotion ? 0 : Math.min(idx * 0.02, 0.16),
                      }}
                      className="flex items-start justify-between gap-3 text-xs text-[var(--tx)] rounded-lg px-1.5 py-0.5 hover:bg-[var(--surf)]/75 transition-colors"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0 mt-0.5">
                          {idx + 1}.
                        </span>
                        <span className="leading-snug">{step.instruction}</span>
                      </div>
                      {step.distanceMeters !== undefined && step.distanceMeters > 0 && (
                        <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0">
                          {formatDistance(step.distanceMeters, lang)}
                        </span>
                      )}
                    </motion.li>
                  ))}
                </motion.ol>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function GoogleMapsWidget({
  lang,
  initialQuery,
  initialOrigin,
  initialDestination,
  initialTravelMode,
}: GoogleMapsWidgetProps) {
  const isTr = lang === 'tr';

  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-xl border border-[var(--bd)] bg-[var(--surf)]/50 p-4 text-xs text-[var(--mut)] space-y-1">
        <p className="font-semibold text-[var(--tx)]">
          {isTr ? 'Google Haritalar anahtarı yapılandırılmamış' : 'Google Maps API key is not configured'}
        </p>
        <p>
          {isTr
            ? 'Canlı harita, yer araması ve yol tarifi özelliklerini kullanmak için VITE_GOOGLE_MAPS_API_KEY ortam değişkenini ekleyin.'
            : 'Set VITE_GOOGLE_MAPS_API_KEY in your environment to enable live interactive maps, Places search, and Routes.'}
        </p>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language={lang}
      region={isTr ? 'TR' : 'US'}
      libraries={['places', 'routes', 'marker']}
    >
      <MapsWorkspaceInner
        lang={lang}
        initialQuery={initialQuery}
        initialOrigin={initialOrigin}
        initialDestination={initialDestination}
        initialTravelMode={initialTravelMode}
      />
    </APIProvider>
  );
}
