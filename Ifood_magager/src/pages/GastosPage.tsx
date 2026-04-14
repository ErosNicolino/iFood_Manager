import { motion } from "framer-motion";
import { Save, Trash2, Receipt } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  currency,
  formatIsoDateBr,
  normalizeBrDateInput,
  parseBrDateToIso,
  parseMoneyInput,
  toIsoDate,
} from "../lib/format";
import { api } from "../services/api";
import type { Gasto } from "../types";
import {
  DEFAULT_GASTOS_CATEGORIAS,
  parseGastosCategoriasConfig,
} from "../constants/gastosCategorias";
import { SectionTitle } from "../components/ui/SectionTitle";

export function GastosPage() {
  const queryClient = useQueryClient();
  const [dataInput, setDataInput] = useState(
    formatIsoDateBr(toIsoDate(new Date())),
  );
  const [categoria, setCategoria] = useState(DEFAULT_GASTOS_CATEGORIAS[0]);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [msg, setMsg] = useState("");

  const { data: gastosCategoriasRaw } = useQuery({
    queryKey: ["config", "gastos_categorias"],
    queryFn: () => api.getConfig("gastos_categorias"),
  });

  const categoriasDisponiveis = useMemo(
    () => parseGastosCategoriasConfig(gastosCategoriasRaw),
    [gastosCategoriasRaw],
  );

  useEffect(() => {
    if (!categoriasDisponiveis.includes(categoria)) {
      setCategoria(categoriasDisponiveis[0] ?? DEFAULT_GASTOS_CATEGORIAS[0]);
    }
  }, [categoria, categoriasDisponiveis]);

  const { data: gastos = [] } = useQuery({
    queryKey: ["gastos"],
    queryFn: () => api.getGastos(),
  });

  const saveGasto = useMutation({
    mutationFn: api.addGasto,
    onSuccess: async () => {
      setMsg("Gasto salvo com sucesso");
      setDescricao("");
      setValor("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["gastos"] }),
        queryClient.invalidateQueries({ queryKey: ["gastos_mes"] }),
        queryClient.invalidateQueries({ queryKey: ["ganhos_mes"] }),
      ]);
      setTimeout(() => setMsg(""), 3000);
    },
    onError: (e) => setMsg(String(e)),
  });

  const delGasto = useMutation({
    mutationFn: api.deleteGasto,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["gastos"] }),
        queryClient.invalidateQueries({ queryKey: ["gastos_mes"] }),
      ]);
    },
  });

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsedDate = parseBrDateToIso(dataInput);
    if (!parsedDate) {
      setMsg("Data inválida. Use o formato dd/MM/yyyy");
      return;
    }

    const v = parseMoneyInput(valor);
    if (!Number.isFinite(v) || v <= 0) {
      setMsg("Valor inválido");
      return;
    }
    saveGasto.mutate({ data: parsedDate, categoria, descricao, valor: v });
  }

  const total = gastos.reduce((acc, g: Gasto) => acc + g.valor, 0);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel h-fit rounded-2xl p-6"
      >
        <SectionTitle title="Novo Gasto" />
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div>
            <label className="form-label-xs">Data</label>
            <input
              value={dataInput}
              onChange={(e) =>
                setDataInput(normalizeBrDateInput(e.target.value))
              }
              onBlur={() => {
                const parsed = parseBrDateToIso(dataInput);
                if (parsed) {
                  setDataInput(formatIsoDateBr(parsed));
                }
              }}
              inputMode="numeric"
              placeholder="14/09/2026"
              className="form-input"
            />
          </div>

          <div>
            <label className="form-label-xs">Categoria</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="form-input"
            >
              {categoriasDisponiveis.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label-xs">Descrição</label>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex: Corrente nova KMC"
              className="form-input"
            />
          </div>

          <div>
            <label className="form-label-xs">Valor (R$)</label>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
              className="form-input"
            />
          </div>

          <div className="pt-2">
            <button
              disabled={saveGasto.isPending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ifood-accent px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-ifood-accent/20 transition-all hover:bg-[#d91a27] hover:shadow-ifood-accent/40 active:scale-[0.98] disabled:opacity-50"
            >
              <Save size={16} />
              {saveGasto.isPending ? "Salvando..." : "Salvar Gasto"}
            </button>
            {msg && (
              <p className="mt-3 text-center text-sm font-medium text-emerald-400">
                {msg}
              </p>
            )}
          </div>
        </form>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="glass-panel flex h-fit flex-col rounded-2xl p-6 xl:col-span-2"
      >
        <div className="mb-4 flex items-center justify-between">
          <SectionTitle title="Gastos Registrados" />
          <div className="glass-inner rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-300">
            Total: <span className="text-zinc-100">{currency(total)}</span>
          </div>
        </div>

        {gastos.length === 0 ? (
          <div className="glass-inner flex flex-col items-center justify-center rounded-xl border border-dashed py-16 text-zinc-500">
            <Receipt size={40} className="mb-3 opacity-20" />
            <p className="text-sm">Nenhum gasto registrado neste período.</p>
          </div>
        ) : (
          <div className="glass-inner max-h-[60vh] overflow-auto rounded-xl">
            <table className="w-full min-w-[720px] whitespace-nowrap text-sm">
              <thead className="bg-zinc-900/80 text-xs uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Data</th>
                  <th className="px-4 py-3 text-left font-medium">Categoria</th>
                  <th className="px-4 py-3 text-left font-medium">Descrição</th>
                  <th className="px-4 py-3 text-right font-medium">Valor</th>
                  <th className="px-4 py-3 text-center font-medium">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {gastos.map((g: Gasto) => (
                  <tr
                    key={g.id}
                    className="transition-colors hover:bg-zinc-800/30 odd:bg-zinc-800/10"
                  >
                    <td className="px-4 py-3 text-zinc-300">
                      {formatIsoDateBr(g.data)}
                    </td>
                    <td className="px-4 py-3 text-zinc-200">
                      <span className="inline-flex items-center rounded-md bg-zinc-800/80 px-2 py-1 text-xs font-medium text-zinc-300 ring-1 ring-inset ring-zinc-700/50">
                        {g.categoria}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {g.descricao || <span className="text-zinc-600">-</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-100">
                      {currency(g.valor)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => delGasto.mutate(g.id)}
                        className="inline-flex rounded-lg p-2 text-zinc-500 transition-colors hover:bg-rose-500/10 hover:text-rose-400 active:scale-95"
                        title="Excluir"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>
    </div>
  );
}
