export interface RepartoOrder {
  id: number;
  lat: number;
  lng: number;
  total_weight_kg: number;
  total_volume_m3: number;
  customer?: string;
  address?: string;
}

export interface RepartoVehicle {
  id: number;
  plate: string;
  model: string;
  max_weight_kg: number;
  max_volume_m3: number;
}

export interface RepartoRoute {
  vehicleId: number;
  vehiclePlate: string;
  vehicleModel: string;
  max_weight_kg: number;
  max_volume_m3: number;
  totalWeight: number;
  totalVolume: number;
  capacityWeightPct: number;
  capacityVolumePct: number;
  stops: RepartoOrder[];
  color: string;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function twoOptSwap(stops: RepartoOrder[], i: number, k: number): RepartoOrder[] {
  const newRoute = stops.slice(0, i);
  newRoute.push(...stops.slice(i, k + 1).reverse());
  newRoute.push(...stops.slice(k + 1));
  return newRoute;
}

function optimizeTwoOpt(stops: RepartoOrder[]): RepartoOrder[] {
  if (stops.length < 3) return stops;
  let best = [...stops];
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < best.length - 1; i++) {
      for (let k = i + 1; k < best.length; k++) {
        const currentDist = best.reduce((sum, _, idx) => {
          if (idx === 0) return 0;
          return sum + haversineKm(best[idx - 1].lat, best[idx - 1].lng, best[idx].lat, best[idx].lng);
        }, 0);
        const candidate = twoOptSwap(best, i, k);
        const candidateDist = candidate.reduce((sum, _, idx) => {
          if (idx === 0) return 0;
          return sum + haversineKm(candidate[idx - 1].lat, candidate[idx - 1].lng, candidate[idx].lat, candidate[idx].lng);
        }, 0);
        if (candidateDist < currentDist - 1e-6) {
          best = candidate;
          improved = true;
        }
      }
    }
  }
  return best;
}

export function repartirOrdenesEnFlota(
  ordenesSeleccionadas: RepartoOrder[],
  vehiculosDisponibles: RepartoVehicle[],
  depositoCentral: { lat: number; lng: number },
  routeColors: string[]
): RepartoRoute[] {
  if (vehiculosDisponibles.length === 0 || ordenesSeleccionadas.length === 0) return [];

  const ordenesConAngulo = ordenesSeleccionadas.map(o => ({
    ...o,
    angulo: Math.atan2(o.lat - depositoCentral.lat, o.lng - depositoCentral.lng)
  }));
  ordenesConAngulo.sort((a, b) => a.angulo - b.angulo);

  const rutas: RepartoRoute[] = [];
  let currentVehicleIdx = 0;
  let currentWeight = 0;
  let currentVolume = 0;
  let currentStops: RepartoOrder[] = [];

  for (const orden of ordenesConAngulo) {
    const vehicle = vehiculosDisponibles[currentVehicleIdx];
    const newWeight = currentWeight + (orden.total_weight_kg || 0);
    const newVolume = currentVolume + (orden.total_volume_m3 || 0);

    if (
      (newWeight > Number(vehicle.max_weight_kg) && Number(vehicle.max_weight_kg) > 0) ||
      (newVolume > Number(vehicle.max_volume_m3) && Number(vehicle.max_volume_m3) > 0)
    ) {
      rutas.push({
        vehicleId: vehicle.id,
        vehiclePlate: vehicle.plate,
        vehicleModel: vehicle.model,
        max_weight_kg: Number(vehicle.max_weight_kg),
        max_volume_m3: Number(vehicle.max_volume_m3),
        totalWeight: currentWeight,
        totalVolume: currentVolume,
        capacityWeightPct: Number(vehicle.max_weight_kg) > 0 ? Math.min(100, Math.round((currentWeight / Number(vehicle.max_weight_kg)) * 100)) : 0,
        capacityVolumePct: Number(vehicle.max_volume_m3) > 0 ? Math.min(100, Math.round((currentVolume / Number(vehicle.max_volume_m3)) * 100)) : 0,
        stops: optimizeTwoOpt(currentStops),
        color: routeColors[currentVehicleIdx % routeColors.length]
      });

      currentVehicleIdx++;
      if (currentVehicleIdx >= vehiculosDisponibles.length) break;

      currentWeight = orden.total_weight_kg || 0;
      currentVolume = orden.total_volume_m3 || 0;
      currentStops = [orden];
    } else {
      currentWeight = newWeight;
      currentVolume = newVolume;
      currentStops.push(orden);
    }
  }

  if (currentStops.length > 0 && currentVehicleIdx < vehiculosDisponibles.length) {
    const vehicle = vehiculosDisponibles[currentVehicleIdx];
    rutas.push({
      vehicleId: vehicle.id,
      vehiclePlate: vehicle.plate,
      vehicleModel: vehicle.model,
      max_weight_kg: Number(vehicle.max_weight_kg),
      max_volume_m3: Number(vehicle.max_volume_m3),
      totalWeight: currentWeight,
      totalVolume: currentVolume,
      capacityWeightPct: Number(vehicle.max_weight_kg) > 0 ? Math.min(100, Math.round((currentWeight / Number(vehicle.max_weight_kg)) * 100)) : 0,
      capacityVolumePct: Number(vehicle.max_volume_m3) > 0 ? Math.min(100, Math.round((currentVolume / Number(vehicle.max_volume_m3)) * 100)) : 0,
      stops: optimizeTwoOpt(currentStops),
      color: routeColors[currentVehicleIdx % routeColors.length]
    });
  }

  return rutas;
}
