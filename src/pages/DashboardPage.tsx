import { motion } from "framer-motion";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Bike,
  CalendarRange,
  Coins,
  Gift,
  Goal,
  Package,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { currency, formatIsoDateBrShort, todayGreeting } from "../lib/format";
import { api } from "../services/api";
import { PredictionCard } from "../components/dashboard/PredictionCard";
import { WeatherWidget } from "../components/dashboard/WeatherWidget";
import { Card } from "../components/ui/Card";
import type { PageKey } from "../types/page";

type DashboardPageProps = {
  onNavigate?: (page: PageKey) => void;
};

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { data: nome } = useQuery({
    queryKey: ["config", "nome"],
    queryFn: () => api.getConfig("nome"),
  });

  const { data: metaRaw } = useQuery({
    queryKey: ["config", "meta_diaria"],
    queryFn: () => api.getConfig("meta_diaria"),
  });

  const { data: stats } = useQuery({
    queryKey: ["stats_today"],
    queryFn: api.statsToday,
  });

  const { data: ganhosMes = 0 } = useQuery({
    queryKey: ["ganhos_mes"],
    queryFn: api.ganhosMes,
  });

  const { data: gastosMes = 0 } = useQuery({
    queryKey: ["gastos_mes"],
    queryFn: api.gastosMes,
  });

  const { data: semana = [] } = useQuery({
    queryKey: ["ganhos_semana"],
    queryFn: api.ganhosSemana,
  });

  const meta = Number(metaRaw ?? 120);
  const totalHoje = stats?.total ?? 0;
  const lucroMes = ganhosMes - gastosMes;
  const progresso =
    meta > 0 ? Math.min(100, Math.round((totalHoje / meta) * 100)) : 0;

  const diaLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("pt-BR", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date()),
    [],
  );

  const semanaChartData = useMemo(
    () =>
      semana.map((d) => ({
        dia: formatIsoDateBrShort(d.data),
        total: d.total,
      })),
    [semana],
  );

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel mb-6 rounded-3xl p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {todayGreeting()}, {nome || "Entregador"}
            </h1>
            <p className="mt-1 text-zinc-400">{diaLabel}</p>
          </div>
          <div className="rounded-xl bg-ifood-accent/20 px-4 py-2 text-sm text-ifood-accent">
            Resumo do dia
          </div>
        </div>
      </motion.header>

      <section className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        <PredictionCard />
        <WeatherWidget onOpenConfig={() => onNavigate?.("config")} />
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card
          title="Ganhos do Dia"
          value={currency(totalHoje)}
          subtitle={`Meta ${currency(meta)}`}
          icon={<Coins size={18} />}
        />
        <Card
          title="Entregas"
          value={String(stats?.entregas ?? 0)}
          subtitle={`${stats?.turnos ?? 0} turnos lançados`}
          icon={<Package size={18} />}
        />
        <Card
          title="Km Rodados"
          value={`${(stats?.km ?? 0).toFixed(1)} km`}
          subtitle="Distância de hoje"
          icon={<Bike size={18} />}
        />
        <Card
          title="Gorjetas"
          value={currency(stats?.gorjetas ?? 0)}
          subtitle="Recebidas hoje"
          icon={<Gift size={18} />}
        />
      </section>

      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-2xl p-6 lg:col-span-2"
        >
          <div className="mb-3 flex items-center gap-2 text-zinc-300">
            <Goal size={16} />
            <p className="text-sm">Meta Diária</p>
          </div>
          <p className="mb-3 text-2xl font-semibold">{progresso}% atingido</p>
          <div className="h-3 w-full rounded-full bg-zinc-800">
            <motion.div
              className="h-3 rounded-full bg-ifood-accent"
              initial={{ width: 0 }}
              animate={{ width: `${progresso}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
          </div>
          <p className="mt-3 text-sm text-zinc-400">
            {currency(totalHoje)} de {currency(meta)}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-2xl p-6"
        >
          <div className="mb-3 flex items-center gap-2 text-zinc-300">
            <CalendarRange size={16} />
            <p className="text-sm">Resumo do Mês</p>
          </div>
          <div className="space-y-3 text-sm">
            <p className="flex items-center justify-between">
              <span className="text-zinc-400">Ganhos</span>
              <span className="flex items-center gap-1 text-emerald-400">
                <TrendingUp size={14} /> {currency(ganhosMes)}
              </span>
            </p>
            <p className="flex items-center justify-between">
              <span className="text-zinc-400">Gastos</span>
              <span className="flex items-center gap-1 text-rose-400">
                <TrendingDown size={14} /> {currency(gastosMes)}
              </span>
            </p>
            <p className="border-t border-zinc-700/60 pt-3 text-base font-semibold">
              Lucro:{" "}
              <span
                className={lucroMes >= 0 ? "text-emerald-400" : "text-rose-400"}
              >
                {currency(lucroMes)}
              </span>
            </p>
          </div>
        </motion.div>
      </section>

      <motion.section
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel mt-6 rounded-2xl p-6"
      >
        <h2 className="mb-3 text-lg font-medium">
          Ganhos da Semana (Seg a Dom)
        </h2>
        <div className="glass-inner h-72 rounded-xl p-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={semanaChartData}
              margin={{ left: 8, right: 8, top: 12, bottom: 6 }}
            >
              <defs>
                <linearGradient id="dashArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ea1d2c" stopOpacity={0.6} />
                  <stop offset="100%" stopColor="#ea1d2c" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
              <XAxis dataKey="dia" stroke="#a1a1aa" tick={{ fontSize: 12 }} />
              <YAxis stroke="#a1a1aa" tick={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  background: "#12121f",
                  border: "1px solid #3f3f46",
                  borderRadius: 10,
                }}
                formatter={(value) => currency(Number(value ?? 0))}
                labelStyle={{ color: "#d4d4d8" }}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="#ea1d2c"
                strokeWidth={3}
                fill="url(#dashArea)"
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.section>
    </>
  );
}
