import { useEffect, useMemo, useRef, useState } from 'react';
import MapGL, { Layer, Marker, Source, type MapRef } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import { ALL_COUNTRIES } from '@/data/countriesCatalog';
import { COUNTRY_CENTERS } from '@/data/countryCenters';
import type { VisitedPlace } from '@/types/visitedPlace';
import { Skeleton } from '@/components/ui/skeleton';
import { PlacePin } from './PlacePin';
import { getPlaceCover } from './placeCover';

const COUNTRIES_GEOJSON = 'https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson';
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';
/** Estilo do globo (`usuario/id` do Mapbox Studio). */
const GLOBE_STYLE = import.meta.env.VITE_MAPBOX_GLOBE_STYLE || 'mapbox/satellite-v9';
const VISITED_COLOR = '#9BCB2D';
/** Água do globo, pintada sobre o satélite (o oceano dele é quase preto). */
const OCEAN_COLOR = '#0F57B8';
const OCEAN_OPACITY = 0.82;
const ISO2_TO_ISO3 = new Map(ALL_COUNTRIES.filter((c) => c.code && c.iso3).map((c) => [c.code.toUpperCase(), c.iso3]));

/** Países cujos territórios ultramarinos (ex.: Guiana Francesa) não devem ser pintados junto. */
const MAINLAND_ONLY = new Set(['FRA', 'NLD', 'ESP', 'PRT']);
const MAINLAND_RADIUS_DEG = 12;

type Ring = number[][];
const ringCenter = (ring: Ring): [number, number] => {
  const lngs = ring.map((c) => c[0]);
  const lats = ring.map((c) => c[1]);
  return [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
};

/** Mantém só os polígonos próximos ao maior (território continental). */
function keepMainland(feature: GeoJSON.Feature): GeoJSON.Feature {
  const geometry = feature.geometry;
  if (geometry?.type !== 'MultiPolygon') return feature;
  const polygons = geometry.coordinates;
  const biggest = polygons.reduce((best, poly) => (poly[0].length > best[0].length ? poly : best));
  const [cx, cy] = ringCenter(biggest[0]);
  const kept = polygons.filter((poly) => {
    const [x, y] = ringCenter(poly[0]);
    return Math.hypot(x - cx, y - cy) <= MAINLAND_RADIUS_DEG;
  });
  return { ...feature, geometry: { ...geometry, coordinates: kept } };
}

interface VisitedMapProps {
  places: VisitedPlace[];
  /** Foca o globo neste país (filtro por chip). */
  focusCountry?: string | null;
  onPlaceClick?: (place: VisitedPlace) => void;
  className?: string;
}

/** Globo interativo com os países visitados pintados e pins com foto. */
export function VisitedMap({ places, focusCountry, onPlaceClick, className }: VisitedMapProps) {
  const mapRef = useRef<MapRef>(null);
  const [geoData, setGeoData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [loaded, setLoaded] = useState(false);
  /** Primeiro quadro completo (tiles carregados): até lá mostra o shimmer. */
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(COUNTRIES_GEOJSON)
      .then((res) => res.json())
      .then((data: GeoJSON.FeatureCollection) => {
        if (cancelled) return;
        data.features = data.features.map((f) => {
          const props = (f.properties ?? {}) as Record<string, string>;
          const iso3 = props['ISO3166-1-Alpha-3'] || props.ISO_A3 || props.iso_a3 || String(f.id ?? '');
          const withIso = { ...f, properties: { ...props, iso3 } };
          return MAINLAND_ONLY.has(iso3) ? keepMainland(withIso) : withIso;
        });
        setGeoData(data);
      })
      .catch(() => { /* sem malha de países o globo continua com os pins */ });
    return () => { cancelled = true; };
  }, []);

  const fillColor = useMemo(() => {
    const expr: unknown[] = ['match', ['get', 'iso3']];
    const seen = new Set<string>();
    places.forEach((p) => {
      const iso3 = ISO2_TO_ISO3.get(p.countryCode);
      if (iso3 && !seen.has(iso3)) { seen.add(iso3); expr.push(iso3, VISITED_COLOR); }
    });
    if (seen.size === 0) return 'rgba(255,255,255,0)';
    expr.push('rgba(255,255,255,0)');
    return expr;
  }, [places]);

  // Países sem coordenadas (ex.: migrados do passaporte antigo) usam o centro do país.
  const pins = useMemo(
    () =>
      places.flatMap((place) => {
        const center = COUNTRY_CENTERS[place.countryCode];
        const position = place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng } : center ? { lat: center[1], lng: center[0] } : null;
        return position ? [{ place, ...position }] : [];
      }),
    [places],
  );

  // Enquadra o país filtrado ou, sem filtro, todos os pins.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const target = focusCountry ? pins.filter((p) => p.place.countryCode === focusCountry) : pins;
    if (target.length === 0) return;
    if (target.length === 1) {
      map.flyTo({ center: [target[0].lng, target[0].lat], zoom: 4, duration: 900 });
      return;
    }
    const lngs = target.map((p) => p.lng);
    const lats = target.map((p) => p.lat);
    map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 48, maxZoom: 5, duration: 900 });
  }, [focusCountry, pins, loaded]);

  if (!MAPBOX_TOKEN) {
    return (
      <div className={`flex items-center justify-center bg-[#E8EEF5] text-[13px] text-muted-foreground ${className ?? ''}`}>
        Mapa indisponível (token do Mapbox ausente)
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className ?? ''}`}>
      <style>{`.mapboxgl-ctrl-logo,.mapboxgl-ctrl-bottom-right,.mapboxgl-ctrl-bottom-left{display:none!important}`}</style>
      <MapGL
        ref={mapRef}
        attributionControl={false}
        mapboxAccessToken={MAPBOX_TOKEN}
        initialViewState={{ longitude: 0, latitude: 20, zoom: 0.9 }}
        mapStyle={`mapbox://styles/${GLOBE_STYLE}`}
        projection={{ name: 'globe' } as never}
        onIdle={() => setReady(true)}
        onLoad={() => {
          setLoaded(true);
          mapRef.current?.getMap().setFog({
            color: 'rgb(186, 210, 235)',
            'high-color': 'rgb(36, 92, 223)',
            'horizon-blend': 0.02,
            'space-color': 'rgb(243, 243, 243)',
            'star-intensity': 0,
          });
        }}
      >
        <Source id="ocean" type="vector" url="mapbox://mapbox.mapbox-streets-v8">
          <Layer id="ocean-fill" type="fill" source-layer="water" paint={{ 'fill-color': OCEAN_COLOR, 'fill-opacity': OCEAN_OPACITY }} />
        </Source>
        {geoData && (
          <Source id="countries" type="geojson" data={geoData}>
            <Layer id="country-fills" type="fill" paint={{ 'fill-color': fillColor as never, 'fill-opacity': 0.7 }} />
            <Layer id="country-borders" type="line" paint={{ 'line-color': '#FFFFFF', 'line-width': 0.7, 'line-opacity': 0.85 }} />
          </Source>
        )}
        {pins.map(({ place, lng, lat }) => (
          <Marker key={place.id} longitude={lng} latitude={lat} anchor="bottom">
            <button type="button" onClick={() => onPlaceClick?.(place)} aria-label={place.name} className="block">
              <PlacePin image={getPlaceCover(place)} size={24} />
            </button>
          </Marker>
        ))}
      </MapGL>
      {!ready && <GlobeShimmer />}
    </div>
  );
}

/** Esfera em shimmer enquanto o globo carrega. */
export function GlobeShimmer() {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#F3F3F3]" aria-busy aria-label="Carregando globo">
      <Skeleton className="aspect-square h-[88%] rounded-full" />
    </div>
  );
}
