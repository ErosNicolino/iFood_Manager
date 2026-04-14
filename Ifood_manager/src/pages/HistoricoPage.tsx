import { motion } from "framer-motion";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  currency,
  formatIsoDateBr,
  normalizeBrDateInput,
  parseBrDateToIso,
  toIsoDate,
} from "../lib/format";
import { api } from "../services/api";
import type { Entrega } from "../types";
import { SectionTitle } from "../components/ui/SectionTitle";

export function HistoricoPage() {
  const queryClient = useQueryClient();
  const [ini, setIni] = useState(
    toIsoDate(new Date(Date.now() - 30 * 24 * 3600 * 1000)),
  );
  const [fim, setFim] = useState(toIsoDate(new Date()));
  const [iniInput, setIniInput] = useState(formatIsoDateBr(ini));
  const [fimInput, setFimInput] = useState(formatIsoDateBr(fim));

  const { data: rows = [] } = useQuery({
    queryKey: ["entregas", ini, fim],
    queryFn: () => api.getEntregas(ini, fim),
  });

  const delEntrega = useMutation({
    mutationFn: api.deleteEntrega,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["entregas"] }),
        queryClient.invalidateQueries({ queryKey: ["stats_today"] }),
        queryClient.invalidateQueries({ queryKey: ["ganhos_mes"] }),
        queryClient.invalidateQueries({ queryKey: ["ganhos_semana"] }),
      ]);
    },
  });

  const resumo = rows.reduce(
    (acc, r) => {
      if (r.status === "entregue") {
        acc.total += r.valorBruto + r.gorjeta;
        acc.km += r.distanciaKm;
        acc.entregas += r.quantidadeEntregas ?? 1;
      }
      return acc;
    },
    { total: 0, km: 0, entregas: 0 },
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-2xl p-6"
    >
      <SectionTitle title="Histórico de Turnos" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="form-label">
          De
          <input
            value={iniInput}
            onChange={(e) => setIniInput(normalizeBrDateInput(e.target.value))}
            onBlur={() => {
              const parsed = parseBrDateToIso(iniInput);
              if (parsed) {
                setIni(parsed);
                setIniInput(formatIsoDateBr(parsed));
              }
            }}
            inputMode="numeric"
            placeholder="14/09/2026"
            className="form-input"
          />
        </label>
        <label className="form-label">
          Até
          <input
            value={fimInput}
            onChange={(e) => setFimInput(normalizeBrDateInput(e.target.value))}
            onBlur={() => {
              const parsed = parseBrDateToIso(fimInput);
              if (parsed) {
                setFim(parsed);
                setFimInput(formatIsoDateBr(parsed));
              }
            }}
            inputMode="numeric"
            placeholder="14/09/2026"
            className="form-input"
          />
        </label>
      </div>

      <div className="table-shell">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-zinc-900 text-zinc-300">
            <tr>
              <th className="px-3 py-2 text-left">Data</th>
              <th className="px-3 py-2 text-left">Turno</th>
              <th className="px-3 py-2 text-right">Valor</th>
              <th className="px-3 py-2 text-right">Gorjeta</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2 text-right">Entregas</th>
              <th className="px-3 py-2 text-right">Km</th>
              <th className="px-3 py-2 text-left">Bairro</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-center">Ação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: Entrega) => (
              <tr key={r.id} className="border-t border-zinc-800">
                <td className="px-3 py-2">{formatIsoDateBr(r.data)}</td>
                <td className="px-3 py-2">{r.hora}</td>
                <td className="px-3 py-2 text-right">
                  {currency(r.valorBruto)}
                </td>
                <td className="px-3 py-2 text-right">{currency(r.gorjeta)}</td>
                <td className="px-3 py-2 text-right">
                  {currency(r.valorBruto + r.gorjeta)}
                </td>
                <td className="px-3 py-2 text-right">
                  {r.quantidadeEntregas ?? 1}
                </td>
                <td className="px-3 py-2 text-right">
                  {r.distanciaKm.toFixed(1)}
                </td>
                <td className="px-3 py-2">{r.bairro}</td>
                <td className="px-3 py-2">{r.status}</td>
                <td className="px-3 py-2 text-center">
                  <button
                    onClick={() => delEntrega.mutate(r.id)}
                    className="icon-btn-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-sm text-zinc-400">
        {rows.length} turnos | {resumo.entregas} entregas |{" "}
        {currency(resumo.total)} | {resumo.km.toFixed(1)} km
      </p>
    </motion.section>
  );
}
