import { useMemo, useState } from 'react';
import { ALL_COUNTRIES } from '@/data/countriesCatalog';
import { COUNTRY_CENTERS } from '@/data/countryCenters';
import type { VisitedPlace } from '@/types/visitedPlace';
import { Skeleton } from '@/components/ui/skeleton';
import { PlacePin } from './PlacePin';
import { getPlaceCover } from './placeCover';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';
const VISITED_COLOR = '#9BCB2D';
const LAND_COLOR = '#CFE3F7';
/** Estilo base (`usuario/id` do Mapbox Studio). Ideal: oceano branco, sem rótulos. */
const STATIC_STYLE = import.meta.env.VITE_MAPBOX_STATIC_STYLE || 'mapbox/light-v11';
const WIDTH = 640;
const HEIGHT = 330;
const ZOOM = 0.4;
const CENTER = { lng: 10, lat: 22 };
/** Tamanho do mundo (px) no zoom escolhido; o Mapbox usa tiles de 512px. */
const WORLD = 512 * 2 ** ZOOM;

const mercatorY = (lat: number) => {
  const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return WORLD * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI));
};
const mercatorX = (lng: number) => (WORLD * (lng + 180)) / 360;

/** Posição do ponto na imagem, em % da largura/altura. */
const project = (lng: number, lat: number) => ({
  left: ((mercatorX(lng) - mercatorX(CENTER.lng)) / WIDTH + 0.5) * 100,
  top: ((mercatorY(lat) - mercatorY(CENTER.lat)) / HEIGHT + 0.5) * 100,
});

const ISO2_TO_ISO3 = new Map(ALL_COUNTRIES.filter((c) => c.code && c.iso3).map((c) => [c.code.toUpperCase(), c.iso3]));

/** Uma única imagem do Mapbox (static API) com os países visitados pintados. */
function buildImageUrl(countryCodes: string[]) {
  const layer = {
    id: 'visited-countries',
    type: 'fill',
    source: { type: 'vector', url: 'mapbox://mapbox.country-boundaries-v1' },
    'source-layer': 'country_boundaries',
    // Toda a terra em azul-claro; países visitados em verde.
    paint: {
      'fill-color': countryCodes.length ? ['match', ['get', 'iso_3166_1'], countryCodes, VISITED_COLOR, LAND_COLOR] : LAND_COLOR,
      'fill-opacity': 1,
      // Divisões entre países.
      'fill-outline-color': '#FFFFFF',
    },
  };
  const params = new URLSearchParams({ access_token: MAPBOX_TOKEN, logo: 'false', attribution: 'false' });
  params.set('addlayer', JSON.stringify(layer));
  return `https://api.mapbox.com/styles/v1/${STATIC_STYLE}/static/${CENTER.lng},${CENTER.lat},${ZOOM},0/${WIDTH}x${HEIGHT}@2x?${params}`;
}

interface VisitedMapPreviewProps {
  places: VisitedPlace[];
  /** Quando presente, os pins ficam tocáveis. */
  onPlaceClick?: (place: VisitedPlace) => void;
  /** Diâmetro do corpo do pin (px). */
  pinSize?: number;
  className?: string;
}

/** Mapa-múndi estático (imagem única do Mapbox + pins): sem gestos nem WebGL. */
export function VisitedMapPreview({ places, onPlaceClick, pinSize = 22, className }: VisitedMapPreviewProps) {
  const [failed, setFailed] = useState(false);
  const [imageReady, setImageReady] = useState(false);

  const countryCodes = useMemo(
    () => Array.from(new Set(places.map((p) => p.countryCode))).filter((code) => ISO2_TO_ISO3.has(code)),
    [places],
  );
  const imageUrl = useMemo(() => (MAPBOX_TOKEN ? buildImageUrl(countryCodes) : ''), [countryCodes]);

  const pins = useMemo(
    () =>
      places.flatMap((place) => {
        const center = COUNTRY_CENTERS[place.countryCode];
        const lng = place.lng ?? center?.[0];
        const lat = place.lat ?? center?.[1];
        if (lng == null || lat == null) return [];
        const { left, top } = project(lng, lat);
        return left < 0 || left > 100 || top < 0 || top > 100 ? [] : [{ place, left, top }];
      }),
    [places],
  );

  // Enquanto a imagem do Mapbox baixa, mostra o shimmer em vez de um bloco vazio.
  const showShimmer = !!imageUrl && !failed && !imageReady;

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-[#E4EEF9] ${className ?? ''}`} style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
      {imageUrl && !failed && (
        <img
          src={imageUrl}
          alt=""
          onLoad={() => setImageReady(true)}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {showShimmer && <Skeleton className="absolute inset-0 rounded-none" aria-busy aria-label="Carregando mapa" />}
      {!showShimmer && pins.map(({ place, left, top }) => (
        <span key={place.id} className="absolute -translate-x-1/2 -translate-y-full" style={{ left: `${left}%`, top: `${top}%` }}>
          {onPlaceClick ? (
            <button type="button" onClick={() => onPlaceClick(place)} aria-label={place.name} className="block">
              <PlacePin image={getPlaceCover(place)} size={pinSize} />
            </button>
          ) : (
            <PlacePin image={getPlaceCover(place)} size={pinSize} />
          )}
        </span>
      ))}
    </div>
  );
}
