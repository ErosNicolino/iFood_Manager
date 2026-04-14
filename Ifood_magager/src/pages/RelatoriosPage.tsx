import { motion } from "framer-motion";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { currency, formatIsoDateBrShort } from "../lib/format";
import { api } from "../services/api";
import { SectionTitle } from "../components/ui/SectionTitle";

const pieColors = [
  "#ea1d2c",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#a855f7",
];

export function RelatoriosPage() {
  const { data: semana = [] } = useQuery({
    queryKey: ["ganhos_semana"],
    queryFn: api.ganhosSemana,
  });
  const { data: ganhosMes = 0 } = useQuery({
    queryKey: ["ganhos_mes"],
    queryFn: api.ganhosMes,
  });
  const { data: gastosMes = 0 } = useQuery({
    queryKey: ["gastos_mes"],
    queryFn: api.gastosMes,
  });
  const { data: cats = [] } = useQuery({
    queryKey: ["gastos_por_categoria"],
    queryFn: api.gastosPorCategoria,
  });

  const semanaChartData = useMemo(
    () =>
      semana.map((d) => ({
        dia: formatIsoDateBrShort(d.data),
        total: d.total,
      })),
    [semana],
  );

  const acumuladoSemanaData = useMemo(() => {
    let running = 0;
    return semanaChartData.map((item) => {
      running += item.total;
      return {
        dia: item.dia,
        acumulado: Number(running.toFixed(2)),
      };
    });
  }, [semanaChartData]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-2xl p-6"
    >
      <SectionTitle title="Relatórios" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="glass-inner rounded-xl p-4">
          <p className="text-sm text-zinc-400">Ganhos da semana (seg-dom)</p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={semanaChartData}
                margin={{ left: 0, right: 0, top: 8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="reportArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ea1d2c" stopOpacity={0.7} />
                    <stop
                      offset="100%"
                      stopColor="#ea1d2c"
                      stopOpacity={0.08}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                <XAxis dataKey="dia" stroke="#a1a1aa" tick={{ fontSize: 11 }} />
                <YAxis stroke="#a1a1aa" tick={{ fontSize: 11 }} />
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
                  fill="url(#reportArea)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-inner rounded-xl p-4">
          <p className="text-sm text-zinc-400">Acumulado da semana</p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={acumuladoSemanaData}
                margin={{ left: 0, right: 0, top: 8, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="reportAreaAccum"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#22c55e" stopOpacity={0.52} />
                    <stop
                      offset="100%"
                      stopColor="#22c55e"
                      stopOpacity={0.06}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                <XAxis dataKey="dia" stroke="#a1a1aa" tick={{ fontSize: 11 }} />
                <YAxis stroke="#a1a1aa" tick={{ fontSize: 11 }} />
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
                  dataKey="acumulado"
                  stroke="#22c55e"
                  fill="url(#reportAreaAccum)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 space-y-1 text-sm">
            <p>
              Ganhos:{" "}
              <span className="text-emerald-400">{currency(ganhosMes)}</span>
            </p>
            <p>
              Gastos:{" "}
              <span className="text-rose-400">{currency(gastosMes)}</span>
            </p>
            <p className="font-semibold">
              Lucro: {currency(ganhosMes - gastosMes)}
            </p>
          </div>
        </div>

        <div className="glass-inner rounded-xl p-4">
          <p className="text-sm text-zinc-400">Gastos por categoria</p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={cats}
                  dataKey="total"
                  nameKey="categoria"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={42}
                >
                  {cats.map((c, index) => (
                    <Cell
                      key={c.categoria}
                      fill={pieColors[index % pieColors.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "#12121f",
                    border: "1px solid #3f3f46",
                    borderRadius: 10,
                  }}
                  formatter={(value, _name, item) => [
                    currency(Number(value ?? 0)),
                    String(
                      (item?.payload as { categoria?: string } | undefined)
                        ?.categoria ?? "Categoria",
                    ),
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-2 text-xs">
            {cats.map((c, index) => (
              <p
                key={c.categoria}
                className="flex items-center justify-between text-zinc-300"
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{
                      backgroundColor: pieColors[index % pieColors.length],
                    }}
                  />
                  {c.categoria}
                </span>
                <span>{currency(c.total)}</span>
              </p>
            ))}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
