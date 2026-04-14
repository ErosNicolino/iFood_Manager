import { motion } from "framer-motion";
import { Cloud, CloudRain, Sun } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";

type WeatherWidgetProps = {
  onOpenConfig?: () => void;
};

function iconFromKey(icon: string) {
  if (icon === "rain") return CloudRain;
  if (icon === "sun") return Sun;
  return Cloud;
}

function themeByIcon(icon: string) {
  if (icon === "rain") {
    return "border-sky-700/60 bg-gradient-to-br from-sky-900/35 via-zinc-900/55 to-sky-950/40";
  }
  if (icon === "sun") {
    return "border-sky-400/55 bg-gradient-to-br from-sky-600/25 via-zinc-900/55 to-cyan-800/30";
  }
  return "border-zinc-500/60 bg-gradient-to-br from-zinc-600/25 via-zinc-900/55 to-zinc-800/35";
}

function WeatherSkeleton() {
  return (
    <div className="glass-panel w-full rounded-2xl border border-zinc-700/60 bg-zinc-900/45 p-4">
      <div className="h-4 w-40 animate-pulse rounded bg-zinc-700" />
      <div className="mt-3 h-8 w-28 animate-pulse rounded bg-zinc-700" />
      <div className="mt-2 h-4 w-52 animate-pulse rounded bg-zinc-700" />
    </div>
  );
}

export function WeatherWidget({ onOpenConfig }: WeatherWidgetProps) {
  const { data: weatherApiKey } = useQuery({
    queryKey: ["config", "openweather_api_key"],
    queryFn: () => api.getConfig("openweather_api_key"),
  });

  const isApiKeyMissing = !weatherApiKey || weatherApiKey.trim() === "";

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["weather_forecast", "macro_sp"],
    queryFn: () => api.getWeatherForecast(),
    staleTime: 1000 * 60 * 10,
    retry: 1,
    enabled: !isApiKeyMissing,
  });

  if (isApiKeyMissing) {
    return (
      <div className="glass-panel rounded-2xl border border-zinc-700/60 bg-zinc-900/45 p-4">
        <p className="text-sm text-zinc-300">Clima não configurado</p>
        <p className="mt-1 text-xs text-zinc-400">
          Defina sua API Key do OpenWeather nas configurações para habilitar a
          previsão.
        </p>
        {onOpenConfig ? (
          <button
            type="button"
            onClick={onOpenConfig}
            className="mt-3 rounded-lg border border-ifood-accent/70 bg-ifood-accent/15 px-3 py-1.5 text-xs font-medium text-ifood-accent transition hover:bg-ifood-accent/25"
          >
            Configurar clima
          </button>
        ) : null}
      </div>
    );
  }

  if (isLoading) return <WeatherSkeleton />;

  if (isError || !data) {
    const message =
      error instanceof Error ? error.message : "Sem previsão disponível";
    return (
      <div className="glass-panel rounded-2xl border border-zinc-700/60 bg-zinc-900/45 p-4">
        <p className="text-sm text-zinc-300">Clima indisponível</p>
        <p className="mt-1 text-xs text-zinc-400">{message}</p>
      </div>
    );
  }

  const CurrentIcon = iconFromKey(data.current.icon);
  const tomorrowIconLabel =
    data.tomorrow.icon === "rain"
      ? "chuva"
      : data.tomorrow.icon === "sun"
        ? "sol"
        : "nuvens";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`glass-panel rounded-2xl border p-4 ${themeByIcon(data.current.icon)}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-zinc-300">
            Clima agora
          </p>
          <p className="text-sm text-zinc-400">{data.locationLabel}</p>
          <p className="mt-2 text-3xl font-semibold text-zinc-100">
            {Math.round(data.current.tempC)}°C
          </p>
          <p className="text-sm text-zinc-300 capitalize">
            {data.current.condition}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/15 p-2 text-zinc-100">
          <CurrentIcon size={24} />
        </div>
      </div>

      <div className="mt-3 border-t border-white/10 pt-3 text-xs text-zinc-300">
        Amanhã: {Math.round(data.tomorrow.minTempC)}°C -{" "}
        {Math.round(data.tomorrow.maxTempC)}°C, {tomorrowIconLabel}.
      </div>
    </motion.div>
  );
}
