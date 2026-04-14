import { motion } from "framer-motion";
import { Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  formatIsoDateBr,
  normalizeBrDateInput,
  nowHourMinute,
  parseBrDateToIso,
  parseMoneyInput,
  toIsoDate,
} from "../lib/format";
import { api } from "../services/api";
import type { NovaEntrega } from "../types";
import { SectionTitle } from "../components/ui/SectionTitle";

function parseBairrosConfig(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((v) => String(v).trim())
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i);
    }
  } catch {
    // Fallback for legacy comma-separated format.
  }

  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i);
}

type TurnoForm = {
  inicio: string;
  fim: string;
  entregas: string;
  valor: string;
  gorjeta: string;
  km: string;
  bairro: string;
  observacao: string;
};

function createTurnoDefault(): TurnoForm {
  const inicio = nowHourMinute();
  return {
    inicio,
    fim: inicio,
    entregas: "1",
    valor: "",
    gorjeta: "0",
    km: "0",
    bairro: "",
    observacao: "",
  };
}

export function NovaEntregaPage() {
  const queryClient = useQueryClient();
  const { data: bairrosRaw } = useQuery({
    queryKey: ["config", "bairros"],
    queryFn: () => api.getConfig("bairros"),
  });
  const [dataInput, setDataInput] = useState(
    formatIsoDateBr(toIsoDate(new Date())),
  );
  const [turnos, setTurnos] = useState<TurnoForm[]>([createTurnoDefault()]);
  const [msg, setMsg] = useState("");
  const bairrosCadastrados = parseBairrosConfig(bairrosRaw);

  const saveDia = useMutation({
    mutationFn: async (payloads: NovaEntrega[]) => {
      await Promise.all(payloads.map((p) => api.addEntrega(p)));
    },
    onSuccess: async () => {
      setMsg("Dia registrado com sucesso");
      setTurnos([createTurnoDefault()]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["stats_today"] }),
        queryClient.invalidateQueries({ queryKey: ["ganhos_mes"] }),
        queryClient.invalidateQueries({ queryKey: ["ganhos_semana"] }),
        queryClient.invalidateQueries({ queryKey: ["entregas"] }),
      ]);
    },
    onError: (e) => setMsg(String(e)),
  });

  function updateTurno(index: number, patch: Partial<TurnoForm>) {
    setTurnos((prev) =>
      prev.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    );
  }

  function addTurno() {
    setTurnos((prev) => [...prev, createTurnoDefault()]);
  }

  function removeTurno(index: number) {
    setTurnos((prev) => prev.filter((_, i) => i !== index));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const parsedDate = parseBrDateToIso(dataInput);
    if (!parsedDate) {
      setMsg("Data inválida. Use o formato dd/MM/yyyy");
      return;
    }

    const payloads: NovaEntrega[] = [];
    for (let i = 0; i < turnos.length; i++) {
      const t = turnos[i];
      const valorNum = parseMoneyInput(t.valor);
      const gorjetaNum = parseMoneyInput(t.gorjeta || "0");
      const kmNum = parseMoneyInput(t.km || "0");
      const qtdEntregas = Number.parseInt(t.entregas, 10);

      if (!t.inicio || !t.fim) {
        setMsg(`Preencha início e fim no turno ${i + 1}`);
        return;
      }
      if (!Number.isFinite(valorNum) || valorNum <= 0) {
        setMsg(`Valor inválido no turno ${i + 1}`);
        return;
      }
      if (!Number.isFinite(kmNum) || kmNum < 0) {
        setMsg(`KM inválido no turno ${i + 1}`);
        return;
      }
      if (!Number.isFinite(qtdEntregas) || qtdEntregas <= 0) {
        setMsg(`Quantidade de entregas inválida no turno ${i + 1}`);
        return;
      }
      if (!t.bairro.trim()) {
        setMsg(`Selecione o bairro no turno ${i + 1}`);
        return;
      }

      payloads.push({
        data: parsedDate,
        hora: `${t.inicio} às ${t.fim}`,
        valorBruto: valorNum,
        gorjeta: Number.isFinite(gorjetaNum) ? gorjetaNum : 0,
        distanciaKm: Number.isFinite(kmNum) ? kmNum : 0,
        quantidadeEntregas: qtdEntregas,
        bairro: t.bairro,
        status: "entregue",
        observacao: t.observacao,
      });
    }

    saveDia.mutate(payloads);
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel flex h-[calc(100vh-7.5rem)] min-h-0 flex-col rounded-2xl p-6"
    >
      <SectionTitle title="Lançamento do Dia" />
      <form
        onSubmit={onSubmit}
        className="mt-1 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1"
      >
        <label className="form-label">
          Data
          <input
            value={dataInput}
            onChange={(e) => setDataInput(normalizeBrDateInput(e.target.value))}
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
        </label>

        <div className="space-y-3">
          {turnos.map((turno, i) => (
            <div key={i} className="glass-inner rounded-xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-medium text-zinc-200">
                  Turno {i + 1}
                </p>
                {turnos.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => removeTurno(i)}
                    className="rounded-lg bg-zinc-800 p-2 text-zinc-300 hover:bg-rose-700 hover:text-white"
                    aria-label={`Remover turno ${i + 1}`}
                  >
                    <Trash2 size={14} />
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-sm text-zinc-300">
                  Início
                  <input
                    value={turno.inicio}
                    onChange={(e) => updateTurno(i, { inicio: e.target.value })}
                    type="time"
                    className="form-input"
                  />
                </label>
                <label className="text-sm text-zinc-300">
                  Fim
                  <input
                    value={turno.fim}
                    onChange={(e) => updateTurno(i, { fim: e.target.value })}
                    type="time"
                    className="form-input"
                  />
                </label>
                <label className="text-sm text-zinc-300">
                  Faturamento (R$)
                  <input
                    value={turno.valor}
                    onChange={(e) => updateTurno(i, { valor: e.target.value })}
                    placeholder="Ex: 96"
                    className="form-input"
                  />
                </label>
                <label className="text-sm text-zinc-300">
                  Gorjetas (R$)
                  <input
                    value={turno.gorjeta}
                    onChange={(e) =>
                      updateTurno(i, { gorjeta: e.target.value })
                    }
                    placeholder="Ex: 40"
                    className="form-input"
                  />
                </label>
                <label className="text-sm text-zinc-300">
                  Entregas no turno
                  <input
                    value={turno.entregas}
                    onChange={(e) =>
                      updateTurno(i, {
                        entregas: e.target.value.replace(/[^0-9]/g, ""),
                      })
                    }
                    inputMode="numeric"
                    placeholder="Ex: 7"
                    className="form-input"
                  />
                </label>
                <label className="text-sm text-zinc-300 md:col-span-2">
                  KM no turno
                  <input
                    value={turno.km}
                    onChange={(e) => updateTurno(i, { km: e.target.value })}
                    placeholder="Ex: 28"
                    className="form-input"
                  />
                </label>
                <label className="text-sm text-zinc-300 md:col-span-2">
                  Bairro
                  <select
                    value={turno.bairro}
                    onChange={(e) => updateTurno(i, { bairro: e.target.value })}
                    className="form-input"
                    disabled={bairrosCadastrados.length === 0}
                  >
                    <option value="">
                      {bairrosCadastrados.length === 0
                        ? "Cadastre bairros em Configurações"
                        : "Selecione um bairro"}
                    </option>
                    {bairrosCadastrados.map((bairro) => (
                      <option key={bairro} value={bairro}>
                        {bairro}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm text-zinc-300 md:col-span-2">
                  Observação (opcional)
                  <input
                    value={turno.observacao}
                    onChange={(e) =>
                      updateTurno(i, { observacao: e.target.value })
                    }
                    className="form-input"
                  />
                </label>
              </div>
            </div>
          ))}

          <button type="button" onClick={addTurno} className="btn-muted">
            <Plus size={16} /> Adicionar turno
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button disabled={saveDia.isPending} className="btn-primary">
            <Save size={16} /> Salvar dia
          </button>
          <p className="text-sm text-zinc-400">{msg}</p>
        </div>
      </form>
    </motion.section>
  );
}
