import { motion } from "framer-motion";
import { Target } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";

function formatPredictionReason(reason: string) {
  const normalized = reason
    .replace(/^\s*Recomendado:\s*[^.]+\.\s*/i, "")
    .replace(/^\s*Motivo:\s*/i, "")
    .replace(
      /Dist[aâ]ncia estimada:\s*0\.0\s*km\.?/i,
      "Distância estimada: muito próxima.",
    )
    .trim();

  return normalized.length > 0 ? normalized : "Sem detalhes disponíveis.";
}

function PredictionSkeleton() {
  return (
    <div className="glass-panel rounded-2xl border border-ifood-accent/30 bg-zinc-900/50 p-5">
      <div className="mb-4 flex items-center gap-2 text-zinc-300">
        <div className="h-5 w-5 animate-pulse rounded bg-zinc-700" />
        <div className="h-4 w-44 animate-pulse rounded bg-zinc-700" />
      </div>
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded bg-zinc-700" />
        <div className="h-4 w-full animate-pulse rounded bg-zinc-700" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-zinc-700" />
      </div>
    </div>
  );
}

export function PredictionCard() {
  const { data: bairroBase } = useQuery({
    queryKey: ["config", "bairro_base"],
    queryFn: () => api.getConfig("bairro_base"),
  });

  const {
    data: prediction,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["prediction_best_neighborhood", bairroBase],
    queryFn: () => api.predictBestNeighborhood(bairroBase ?? undefined),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  if (isLoading) {
    return <PredictionSkeleton />;
  }

  if (isError || !prediction) {
    const message =
      error instanceof Error ? error.message : "Erro ao calcular predição.";
    return (
      <div className="glass-panel rounded-2xl border border-rose-500/30 bg-zinc-900/50 p-5">
        <div className="mb-2 flex items-center gap-2 text-rose-300">
          <Target size={16} />
          <p className="text-sm font-medium">Previsão de Rentabilidade</p>
        </div>
        <p className="text-sm text-zinc-300">{message}</p>
      </div>
    );
  }

  const reasonText = formatPredictionReason(prediction.reason);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-2xl border border-ifood-accent/40 bg-zinc-900/50 p-5"
    >
      <div className="mb-2 flex items-center gap-2 text-ifood-accent">
        <Target size={16} />
        <p className="text-sm font-semibold tracking-wide">
          Previsão de Rentabilidade
        </p>
      </div>

      <p className="text-xl font-semibold text-zinc-100">{prediction.bairro}</p>
      <p className="mt-1 text-sm text-zinc-300">
        Expectativa:{" "}
        <span className="font-medium text-zinc-100">
          R$ {prediction.expectedEarningsPerKm.toFixed(2)}/km
        </span>
      </p>
      <p className="text-sm text-zinc-300">
        Confiança:{" "}
        <span className="font-medium text-zinc-100">
          {Math.round(prediction.confidenceScore * 100)}%
        </span>
      </p>
      <p className="mt-3 text-xs leading-relaxed text-zinc-400">
        Motivo: {reasonText}
      </p>
    </motion.div>
  );
}
