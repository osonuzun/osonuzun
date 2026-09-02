// Geographic utility functions for service coverage boundary and ray-casting point-in-polygon validation

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface ServiceBoundaryConfig {
  id?: string;
  name: string;
  city?: string;
  enabled: boolean;
  polygon: LatLngPoint[];
  center?: LatLngPoint;
  zoom?: number;
  updatedAt?: Date;
  updatedBy?: string;
  notes?: string;
}

/**
 * Point-in-Polygon validation using the Ray-Casting algorithm.
 * Works for any arbitrary concave or convex polygon.
 * 
 * @param point - The {lat, lng} coordinate of the point to test
 * @param polygon - An array of {lat, lng} coordinates defining the polygon boundary
 * @returns true if point is strictly inside (or boundary), false otherwise
 */
export function isPointInPolygon(point: LatLngPoint, polygon: LatLngPoint[]): boolean {
  if (!polygon || polygon.length < 3) {
    // If no boundary polygon is defined or fewer than 3 points, allow by default
    return true;
  }

  const x = point.lng;
  const y = point.lat;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    // Check if the horizontal ray intersects with the polygon edge
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) {
      inside = !inside;
    }
  }

  return inside;
}

/**
 * Calculates the bounding box center of a polygon.
 */
export function getPolygonCenter(polygon: LatLngPoint[]): LatLngPoint {
  if (!polygon || polygon.length === 0) {
    return { lat: 41.2995, lng: 69.2401 }; // Default fallback center
  }

  let minLat = polygon[0].lat;
  let maxLat = polygon[0].lat;
  let minLng = polygon[0].lng;
  let maxLng = polygon[0].lng;

  for (let i = 1; i < polygon.length; i++) {
    const p = polygon[i];
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  return {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2
  };
}

/**
 * Calculates the approximate distance in km between two lat/lng points.
 */
export function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Predefined popular Uzbekistan cities with center coordinates & starter boundaries.
 */
export interface CityPreset {
  id: string;
  name: string;
  center: LatLngPoint;
  defaultZoom: number;
  starterPolygon: LatLngPoint[];
}

export const UZBEKISTAN_CITY_PRESETS: CityPreset[] = [
  {
    id: 'uzun',
    name: 'Uzun tumani (Surxondaryo)',
    center: { lat: 38.3075, lng: 67.9250 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 38.3500, lng: 67.8700 },
      { lat: 38.3550, lng: 67.9800 },
      { lat: 38.2600, lng: 67.9850 },
      { lat: 38.2550, lng: 67.8750 }
    ]
  },
  {
    id: 'denov',
    name: 'Denov shahri / tumani',
    center: { lat: 38.2769, lng: 67.8989 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 38.3200, lng: 67.8400 },
      { lat: 38.3250, lng: 67.9500 },
      { lat: 38.2300, lng: 67.9550 },
      { lat: 38.2250, lng: 67.8450 }
    ]
  },
  {
    id: 'samarkand',
    name: 'Samarqand shahri',
    center: { lat: 39.6542, lng: 66.9597 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 39.6950, lng: 66.9050 },
      { lat: 39.7020, lng: 66.9850 },
      { lat: 39.6700, lng: 67.0300 },
      { lat: 39.6200, lng: 67.0250 },
      { lat: 39.6050, lng: 66.9500 },
      { lat: 39.6350, lng: 66.8900 }
    ]
  },
  {
    id: 'bukhara',
    name: 'Buxoro shahri',
    center: { lat: 39.7681, lng: 64.4217 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 39.8050, lng: 64.3850 },
      { lat: 39.8000, lng: 64.4600 },
      { lat: 39.7500, lng: 64.4700 },
      { lat: 39.7350, lng: 64.4100 },
      { lat: 39.7600, lng: 64.3700 }
    ]
  },
  {
    id: 'andijan',
    name: 'Andijon shahri',
    center: { lat: 40.7821, lng: 72.3442 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 40.8200, lng: 72.3000 },
      { lat: 40.8250, lng: 72.3800 },
      { lat: 40.7600, lng: 72.4000 },
      { lat: 40.7400, lng: 72.3200 },
      { lat: 40.7700, lng: 72.2900 }
    ]
  },
  {
    id: 'namangan',
    name: 'Namangan shahri',
    center: { lat: 40.9983, lng: 71.6726 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 41.0350, lng: 71.6200 },
      { lat: 41.0400, lng: 71.7200 },
      { lat: 40.9700, lng: 71.7300 },
      { lat: 40.9600, lng: 71.6300 }
    ]
  },
  {
    id: 'fergana',
    name: 'Farg\'ona shahri',
    center: { lat: 40.3842, lng: 71.7843 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 40.4200, lng: 71.7400 },
      { lat: 40.4250, lng: 71.8300 },
      { lat: 40.3550, lng: 71.8350 },
      { lat: 40.3500, lng: 71.7450 }
    ]
  },
  {
    id: 'tashkent',
    name: 'Toshkent shahri',
    center: { lat: 41.2995, lng: 69.2401 },
    defaultZoom: 12,
    starterPolygon: [
      { lat: 41.3850, lng: 69.1800 },
      { lat: 41.3900, lng: 69.3400 },
      { lat: 41.3100, lng: 69.3900 },
      { lat: 41.2200, lng: 69.3200 },
      { lat: 41.2150, lng: 69.1700 },
      { lat: 41.2850, lng: 69.1400 }
    ]
  },
  {
    id: 'qarshi',
    name: 'Qarshi shahri',
    center: { lat: 38.8606, lng: 65.7891 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 38.8950, lng: 65.7400 },
      { lat: 38.9000, lng: 65.8400 },
      { lat: 38.8300, lng: 65.8450 },
      { lat: 38.8250, lng: 65.7450 }
    ]
  },
  {
    id: 'nukus',
    name: 'Nukus shahri',
    center: { lat: 42.4619, lng: 59.6166 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 42.5000, lng: 59.5700 },
      { lat: 42.5050, lng: 59.6600 },
      { lat: 42.4200, lng: 59.6650 },
      { lat: 42.4150, lng: 59.5750 }
    ]
  },
  {
    id: 'urgench',
    name: 'Urganch shahri',
    center: { lat: 41.5500, lng: 60.6333 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 41.5850, lng: 60.5900 },
      { lat: 41.5900, lng: 60.6800 },
      { lat: 41.5200, lng: 60.6850 },
      { lat: 41.5150, lng: 60.5950 }
    ]
  },
  {
    id: 'jizzakh',
    name: 'Jizzax shahri',
    center: { lat: 40.1158, lng: 67.8422 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 40.1500, lng: 67.8000 },
      { lat: 40.1550, lng: 67.8900 },
      { lat: 40.0800, lng: 67.8950 },
      { lat: 40.0750, lng: 67.8050 }
    ]
  },
  {
    id: 'navoiy',
    name: 'Navoiy shahri',
    center: { lat: 40.0844, lng: 65.3792 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 40.1200, lng: 65.3300 },
      { lat: 40.1250, lng: 65.4300 },
      { lat: 40.0500, lng: 65.4350 },
      { lat: 40.0450, lng: 65.3350 }
    ]
  },
  {
    id: 'termez',
    name: 'Termiz shahri',
    center: { lat: 37.2242, lng: 67.2783 },
    defaultZoom: 13,
    starterPolygon: [
      { lat: 37.2600, lng: 67.2400 },
      { lat: 37.2650, lng: 67.3200 },
      { lat: 37.1900, lng: 67.3250 },
      { lat: 37.1850, lng: 67.2450 }
    ]
  }
];
