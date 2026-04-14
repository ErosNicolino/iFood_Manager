import { invoke } from "@tauri-apps/api/core";
import type {
  CategoryTotal,
  DailyTotal,
  Entrega,
  Gasto,
  NovaEntrega,
  NovoGasto,
  PredictionResult,
  StatsToday,
  WeatherForecast,
} from "../types";

type WebDb = {
  config: Record<string, string>;
  entregas: Entrega[];
  gastos: Gasto[];
  seqEntrega: number;
  seqGasto: number;
};

const WEB_DB_KEY = "ifood_manager_web_db_v1";

function isTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function monthStartIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

function toLocalIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function weekStartIso() {
  const now = new Date();
  const offsetFromMonday = (now.getDay() + 6) % 7;
  now.setDate(now.getDate() - offsetFromMonday);
  return toLocalIsoDate(now);
}

function weekEndIso() {
  const monday = new Date();
  const offsetFromMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offsetFromMonday);
  monday.setDate(monday.getDate() + 6);
  return toLocalIsoDate(monday);
}

function loadWebDb(): WebDb {
  const raw = localStorage.getItem(WEB_DB_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as WebDb;
      return parsed;
    } catch {
      // Fall through to fresh db if stored JSON is invalid.
    }
  }

  return {
    config: {
      meta_diaria: "120",
      nome: "Entregador",
      veiculo: "Bicicleta",
    },
    entregas: [],
    gastos: [],
    seqEntrega: 1,
    seqGasto: 1,
  };
}

function saveWebDb(db: WebDb) {
  localStorage.setItem(WEB_DB_KEY, JSON.stringify(db));
}

function inDateRange(data: string, ini?: string, fim?: string) {
  if (ini && data < ini) return false;
  if (fim && data > fim) return false;
  return true;
}

function sortEntregasDesc(a: Entrega, b: Entrega) {
  if (a.data === b.data) {
    return b.hora.localeCompare(a.hora);
  }
  return b.data.localeCompare(a.data);
}

function getTimeBucket(hour: number) {
  if (hour < 12) return "manha";
  if (hour < 18) return "tarde";
  return "noite";
}

function isPeakHour(hour: number) {
  return (hour >= 11 && hour <= 14) || (hour >= 18 && hour <= 22);
}

function parseHour(hora: string) {
  const match = hora.match(/(\d{2}):(\d{2})/);
  if (!match) return 14;
  const hour = Number(match[1]);
  return Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : 14;
}

function normalizeWeatherIcon(icon: string) {
  if (icon === "rain" || icon === "cloud" || icon === "sun") return icon;
  return "cloud";
}

function bairroCoords(raw: string): [number, number] | null {
  const key = raw.trim().toLowerCase();
  const map: Record<string, [number, number]> = {
    "cidade dutra": [-23.7242, -46.7019],
    interlagos: [-23.707, -46.7014],
    grajau: [-23.7673, -46.6641],
    "jardim angela": [-23.7091, -46.7689],
    "santo amaro": [-23.6531, -46.7076],
    socorro: [-23.6879, -46.7042],
    "capela do socorro": [-23.7028, -46.699],
    "campo grande": [-23.6691, -46.6875],
    pedreira: [-23.6761, -46.662],
    jabaquara: [-23.6466, -46.6412],
    moema: [-23.6033, -46.6657],
    brooklin: [-23.6252, -46.6959],
    centro: [-23.5505, -46.6333],
  };
  return map[key] ?? null;
}

function haversineKm(a: [number, number], b: [number, number]) {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * (2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function distanceKmBetweenBairros(base: string, target: string) {
  const baseCoord = bairroCoords(base) ?? bairroCoords("cidade dutra");
  const targetCoord = bairroCoords(target) ?? baseCoord;
  if (!baseCoord || !targetCoord) return 0;
  return haversineKm(baseCoord, targetCoord);
}

async function invokeOrFallback<T>(
  command: string,
  args: Record<string, unknown>,
  fallback: () => T,
): Promise<T> {
  if (isTauriRuntime()) {
    try {
      return await invoke<T>(command, args);
    } catch {
      return fallback();
    }
  }
  return fallback();
}

export const api = {
  getConfig: (key: string) =>
    invokeOrFallback<string | null>("get_config", { key }, () => {
      const db = loadWebDb();
      return db.config[key] ?? null;
    }),

  setConfig: (key: string, value: string) =>
    invokeOrFallback<void>("set_config", { key, value }, () => {
      const db = loadWebDb();
      db.config[key] = value;
      saveWebDb(db);
    }),

  addEntrega: (payload: NovaEntrega) =>
    invokeOrFallback<void>("add_entrega", { payload }, () => {
      const db = loadWebDb();
      db.entregas.push({
        id: db.seqEntrega++,
        ...payload,
      });
      saveWebDb(db);
    }),

  getEntregas: (ini?: string, fim?: string) =>
    invokeOrFallback<Entrega[]>("get_entregas", { ini, fim }, () => {
      const db = loadWebDb();
      return db.entregas
        .filter((e) => inDateRange(e.data, ini, fim))
        .sort(sortEntregasDesc);
    }),

  deleteEntrega: (entregaId: number) =>
    invokeOrFallback<void>("delete_entrega", { entregaId }, () => {
      const db = loadWebDb();
      db.entregas = db.entregas.filter((e) => e.id !== entregaId);
      saveWebDb(db);
    }),

  statsToday: () =>
    invokeOrFallback<StatsToday>("stats_today", {}, () => {
      const db = loadWebDb();
      const today = todayIso();
      const entregues = db.entregas.filter(
        (e) => e.data === today && e.status === "entregue",
      );
      return {
        turnos: entregues.length,
        entregas: entregues.reduce(
          (acc, e) => acc + Math.max(1, e.quantidadeEntregas ?? 1),
          0,
        ),
        total: entregues.reduce((acc, e) => acc + e.valorBruto + e.gorjeta, 0),
        km: entregues.reduce((acc, e) => acc + e.distanciaKm, 0),
        gorjetas: entregues.reduce((acc, e) => acc + e.gorjeta, 0),
      };
    }),

  ganhosSemana: () =>
    invokeOrFallback<DailyTotal[]>("ganhos_semana", {}, () => {
      const db = loadWebDb();
      const ini = weekStartIso();
      const fim = weekEndIso();
      const grouped = new Map<string, number>();

      db.entregas
        .filter((e) => e.status === "entregue" && inDateRange(e.data, ini, fim))
        .forEach((e) => {
          grouped.set(
            e.data,
            (grouped.get(e.data) ?? 0) + e.valorBruto + e.gorjeta,
          );
        });

      return [...grouped.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([data, total]) => ({ data, total }));
    }),

  ganhosMes: () =>
    invokeOrFallback<number>("ganhos_mes", {}, () => {
      const db = loadWebDb();
      const ini = monthStartIso();
      const fim = todayIso();
      return db.entregas
        .filter((e) => e.status === "entregue" && inDateRange(e.data, ini, fim))
        .reduce((acc, e) => acc + e.valorBruto + e.gorjeta, 0);
    }),

  addGasto: (payload: NovoGasto) =>
    invokeOrFallback<void>("add_gasto", { payload }, () => {
      const db = loadWebDb();
      db.gastos.push({
        id: db.seqGasto++,
        ...payload,
      });
      saveWebDb(db);
    }),

  getGastos: (ini?: string, fim?: string) =>
    invokeOrFallback<Gasto[]>("get_gastos", { ini, fim }, () => {
      const db = loadWebDb();
      return db.gastos
        .filter((g) => inDateRange(g.data, ini, fim))
        .sort((a, b) => b.data.localeCompare(a.data));
    }),

  deleteGasto: (gastoId: number) =>
    invokeOrFallback<void>("delete_gasto", { gastoId }, () => {
      const db = loadWebDb();
      db.gastos = db.gastos.filter((g) => g.id !== gastoId);
      saveWebDb(db);
    }),

  gastosMes: () =>
    invokeOrFallback<number>("gastos_mes", {}, () => {
      const db = loadWebDb();
      const ini = monthStartIso();
      const fim = todayIso();
      return db.gastos
        .filter((g) => inDateRange(g.data, ini, fim))
        .reduce((acc, g) => acc + g.valor, 0);
    }),

  gastosPorCategoria: () =>
    invokeOrFallback<CategoryTotal[]>("gastos_por_categoria", {}, () => {
      const db = loadWebDb();
      const ini = monthStartIso();
      const fim = todayIso();
      const grouped = new Map<string, number>();

      db.gastos
        .filter((g) => inDateRange(g.data, ini, fim))
        .forEach((g) => {
          grouped.set(g.categoria, (grouped.get(g.categoria) ?? 0) + g.valor);
        });

      return [...grouped.entries()]
        .map(([categoria, total]) => ({ categoria, total }))
        .sort((a, b) => b.total - a.total);
    }),

  predictBestNeighborhood: (bairroBase?: string) =>
    invokeOrFallback<PredictionResult>(
      "predict_best_neighborhood",
      { bairroBase },
      () => {
        const db = loadWebDb();
        const base = (
          bairroBase ??
          db.config.bairro_base ??
          "Cidade Dutra"
        ).trim();
        const isRainingNow = false;
        const entregas = db.entregas.filter(
          (e) =>
            e.status === "entregue" &&
            e.bairro.trim().length > 0 &&
            e.distanciaKm > 0,
        );

        if (entregas.length === 0) {
          throw new Error(
            "Sem dados suficientes para prever o melhor bairro. Registre mais entregas com bairro e quilometragem.",
          );
        }

        const now = new Date();
        const currentWeekday = now.getDay();
        const currentBucket = getTimeBucket(now.getHours());

        const grouped = new Map<
          string,
          {
            weightedSum: number;
            weightTotal: number;
            count: number;
            contextMatches: number;
            totalDeliveries: number;
            contextDeliveries: number;
          }
        >();

        entregas.forEach((e) => {
          const earningsPerKm = (e.valorBruto + e.gorjeta) / e.distanciaKm;
          if (!Number.isFinite(earningsPerKm) || earningsPerKm <= 0) return;
          const deliveries = Math.max(1, e.quantidadeEntregas ?? 1);

          const entregaDate = new Date(`${e.data}T00:00:00`);
          const weekday = entregaDate.getDay();
          const hour = parseHour(e.hora);
          const bucket = getTimeBucket(hour);
          const daysAgo =
            (now.getTime() - entregaDate.getTime()) / (1000 * 60 * 60 * 24);

          let weight = 1;
          if (weekday === currentWeekday) {
            weight *= 1.75;
          } else if (
            (weekday === 0 || weekday === 6) &&
            (currentWeekday === 0 || currentWeekday === 6)
          ) {
            weight *= 1.25;
          }

          if (bucket === currentBucket) {
            weight *= 1.6;
          } else if (Math.abs(hour - now.getHours()) <= 3) {
            weight *= 1.1;
          }

          if (isPeakHour(hour) && isPeakHour(now.getHours())) {
            weight *= 1.2;
          }

          weight *= 1 + 0.08 * Math.log(1 + deliveries);

          weight *= Math.exp(-Math.max(0, daysAgo) / 45);

          const key = e.bairro.trim();
          const current = grouped.get(key) ?? {
            weightedSum: 0,
            weightTotal: 0,
            count: 0,
            contextMatches: 0,
            totalDeliveries: 0,
            contextDeliveries: 0,
          };

          current.weightedSum += earningsPerKm * weight;
          current.weightTotal += weight;
          current.count += 1;
          current.totalDeliveries += deliveries;
          if (weekday === currentWeekday && bucket === currentBucket) {
            current.contextMatches += 1;
            current.contextDeliveries += deliveries;
          }

          grouped.set(key, current);
        });

        let best: PredictionResult | null = null;
        let bestRank = Number.NEGATIVE_INFINITY;

        grouped.forEach((v, bairro) => {
          if (v.weightTotal <= 0) return;
          const expected = v.weightedSum / v.weightTotal;
          const sampleFactor = Math.min(
            1,
            Math.log(1 + v.count) / Math.log(31),
          );
          const contextFactor = Math.min(1, v.contextMatches / 5);
          const deliveriesFactor = Math.min(
            1,
            Math.log(1 + v.totalDeliveries) / Math.log(181),
          );
          const contextDeliveryFactor =
            v.totalDeliveries > 0
              ? Math.min(1, v.contextDeliveries / v.totalDeliveries)
              : 0;
          const confidence = Math.min(
            0.99,
            0.08 +
              0.35 * sampleFactor +
              0.2 * contextFactor +
              0.22 * deliveriesFactor +
              0.15 * contextDeliveryFactor,
          );
          const rank =
            expected *
            (1 + 0.1 * Math.log(1 + v.count)) *
            (1 + 0.15 * contextFactor) *
            (1 + 0.22 * deliveriesFactor + 0.18 * contextDeliveryFactor);

          const distanceKm = distanceKmBetweenBairros(base, bairro);
          const rentWeight = isRainingNow ? 0.45 : 0.6;
          const proximityWeight = isRainingNow ? 0.55 : 0.4;
          const finalScore = rank * rentWeight - distanceKm * proximityWeight;

          if (finalScore > bestRank) {
            bestRank = finalScore;
            best = {
              bairro,
              expectedEarningsPerKm: expected,
              confidenceScore: confidence,
              reason: `Alta rentabilidade histórica e proximidade de ${base}. Distância estimada: ${distanceKm.toFixed(1)} km.`,
            };
          }
        });

        if (!best) {
          throw new Error(
            "Sem dados suficientes para prever o melhor bairro. Registre mais entregas com bairro e quilometragem.",
          );
        }

        return best;
      },
    ),

  getWeatherForecast: () =>
    invokeOrFallback<WeatherForecast>("get_weather_forecast", {}, () => {
      const hour = new Date().getHours();
      const tempBase = hour >= 12 && hour <= 16 ? 28 : 22;
      return {
        locationLabel: "Sao Paulo, SP",
        current: {
          tempC: tempBase,
          condition: "céu limpo",
          icon: "sun",
          isRaining: false,
        },
        tomorrow: {
          minTempC: 19,
          maxTempC: 27,
          condition: "parcialmente nublado",
          icon: normalizeWeatherIcon("cloud"),
        },
      };
    }),
};
