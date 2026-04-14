import { motion } from "framer-motion";
import { Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  parseGastosCategoriasConfig,
  serializeGastosCategoriasConfig,
} from "../constants/gastosCategorias";
import { parseMoneyInput } from "../lib/format";
import { api } from "../services/api";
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
    // Keep fallback parser for legacy comma-separated values.
  }

  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i);
}

function serializeBairrosConfig(bairros: string[]): string {
  return JSON.stringify(
    bairros
      .map((b) => b.trim())
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i),
  );
}

export function ConfigPage() {
  const queryClient = useQueryClient();
  const { data: nomeRaw } = useQuery({
    queryKey: ["config", "nome"],
    queryFn: () => api.getConfig("nome"),
  });
  const { data: metaRaw } = useQuery({
    queryKey: ["config", "meta_diaria"],
    queryFn: () => api.getConfig("meta_diaria"),
  });
  const { data: bairrosRaw } = useQuery({
    queryKey: ["config", "bairros"],
    queryFn: () => api.getConfig("bairros"),
  });
  const { data: bairroBaseRaw } = useQuery({
    queryKey: ["config", "bairro_base"],
    queryFn: () => api.getConfig("bairro_base"),
  });
  const { data: openWeatherApiKeyRaw } = useQuery({
    queryKey: ["config", "openweather_api_key"],
    queryFn: () => api.getConfig("openweather_api_key"),
  });
  const { data: gastosCategoriasRaw } = useQuery({
    queryKey: ["config", "gastos_categorias"],
    queryFn: () => api.getConfig("gastos_categorias"),
  });

  const [nome, setNome] = useState("Entregador");
  const [meta, setMeta] = useState("120");
  const [bairros, setBairros] = useState<string[]>([]);
  const [bairroBase, setBairroBase] = useState("Cidade Dutra");
  const [gastosCategorias, setGastosCategorias] = useState<string[]>([]);
  const [gastoCategoriaInput, setGastoCategoriaInput] = useState("");
  const [openWeatherApiKey, setOpenWeatherApiKey] = useState("");
  const [bairroInput, setBairroInput] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setNome(nomeRaw ?? "Entregador");
  }, [nomeRaw]);

  useEffect(() => {
    setMeta(metaRaw ?? "120");
  }, [metaRaw]);

  useEffect(() => {
    setBairros(parseBairrosConfig(bairrosRaw));
  }, [bairrosRaw]);

  useEffect(() => {
    setBairroBase(bairroBaseRaw ?? "Cidade Dutra");
  }, [bairroBaseRaw]);

  useEffect(() => {
    setGastosCategorias(parseGastosCategoriasConfig(gastosCategoriasRaw));
  }, [gastosCategoriasRaw]);

  useEffect(() => {
    setOpenWeatherApiKey(openWeatherApiKeyRaw ?? "");
  }, [openWeatherApiKeyRaw]);

  function addBairro() {
    const bairro = bairroInput.trim();
    if (!bairro) return;
    if (bairros.includes(bairro)) {
      setMsg("Esse bairro já existe na lista");
      return;
    }
    setBairros((prev) => [...prev, bairro]);
    setBairroInput("");
    setMsg("");
  }

  function removeBairro(bairro: string) {
    setBairros((prev) => prev.filter((b) => b !== bairro));
  }

  function addGastoCategoria() {
    const categoria = gastoCategoriaInput.trim();
    if (!categoria) return;
    if (gastosCategorias.includes(categoria)) {
      setMsg("Essa categoria de gasto já existe");
      return;
    }
    setGastosCategorias((prev) => [...prev, categoria]);
    setGastoCategoriaInput("");
    setMsg("");
  }

  function removeGastoCategoria(categoria: string) {
    setGastosCategorias((prev) => prev.filter((c) => c !== categoria));
  }

  const saveConfig = useMutation({
    mutationFn: async () => {
      const parsed = parseMoneyInput(meta);
      if (!Number.isFinite(parsed)) throw new Error("Meta inválida");
      await api.setConfig("nome", nome.trim());
      await api.setConfig("meta_diaria", String(parsed));
      await api.setConfig("bairros", serializeBairrosConfig(bairros));
      await api.setConfig("bairro_base", bairroBase.trim() || "Cidade Dutra");
      await api.setConfig(
        "gastos_categorias",
        serializeGastosCategoriasConfig(gastosCategorias),
      );
      await api.setConfig("openweather_api_key", openWeatherApiKey.trim());
    },
    onSuccess: async () => {
      setMsg("Configurações salvas");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["config"] }),
        queryClient.invalidateQueries({ queryKey: ["stats_today"] }),
      ]);
    },
    onError: (e) => setMsg(String(e)),
  });

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel mx-auto w-full max-w-5xl rounded-2xl p-6"
    >
      <SectionTitle title="Configurações" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <div className="glass-inner rounded-xl p-4">
          <h3 className="mb-3 text-sm font-semibold text-zinc-100">
            Perfil e Preferências
          </h3>
          <div className="space-y-3">
            <label className="form-label">
              Seu nome
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="form-input"
              />
            </label>
            <label className="form-label">
              Meta diária (R$)
              <input
                value={meta}
                onChange={(e) => setMeta(e.target.value)}
                className="form-input"
              />
            </label>
            <label className="form-label">
              Bairro Base (Casa)
              {bairros.length > 0 ? (
                <select
                  value={bairroBase}
                  onChange={(e) => setBairroBase(e.target.value)}
                  className="form-input"
                >
                  <option value="">Selecione um bairro base</option>
                  {bairros.map((bairro) => (
                    <option key={bairro} value={bairro}>
                      {bairro}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={bairroBase}
                  onChange={(e) => setBairroBase(e.target.value)}
                  placeholder="Ex: Cidade Dutra"
                  className="form-input"
                />
              )}
            </label>
            <label className="form-label">
              OpenWeather API Key (opcional)
              <input
                value={openWeatherApiKey}
                onChange={(e) => setOpenWeatherApiKey(e.target.value)}
                placeholder="Cole sua API key para clima em tempo real"
                className="form-input"
              />
            </label>
          </div>
        </div>

        <div className="glass-inner rounded-xl p-4">
          <h3 className="mb-2 text-sm font-semibold text-zinc-100">
            Bairros para Lançamento do Dia
          </h3>
          <p className="mb-3 text-xs text-zinc-400">
            Cadastre os bairros e depois selecione um deles em cada turno.
          </p>

          <div className="mb-3 flex gap-2">
            <input
              value={bairroInput}
              onChange={(e) => setBairroInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addBairro();
                }
              }}
              placeholder="Ex: Centro"
              className="form-input mt-0"
            />
            <button type="button" onClick={addBairro} className="btn-muted">
              <Plus size={16} /> Adicionar
            </button>
          </div>

          {bairros.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Nenhum bairro cadastrado ainda.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {bairros.map((bairro) => (
                <span
                  key={bairro}
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900/70 px-3 py-1 text-xs text-zinc-200"
                >
                  {bairro}
                  <button
                    type="button"
                    onClick={() => removeBairro(bairro)}
                    className="text-zinc-400 hover:text-rose-400"
                    aria-label={`Remover bairro ${bairro}`}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="glass-inner rounded-xl p-4 lg:col-span-2">
          <h3 className="mb-2 text-sm font-semibold text-zinc-100">
            Categorias de Gastos
          </h3>
          <p className="mb-3 text-xs text-zinc-400">
            Essas categorias aparecem no formulário de Novo Gasto.
          </p>

          <div className="mb-3 flex gap-2">
            <input
              value={gastoCategoriaInput}
              onChange={(e) => setGastoCategoriaInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addGastoCategoria();
                }
              }}
              placeholder="Ex: Combustível"
              className="form-input mt-0"
            />
            <button
              type="button"
              onClick={addGastoCategoria}
              className="btn-muted"
            >
              <Plus size={16} /> Adicionar
            </button>
          </div>

          {gastosCategorias.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Nenhuma categoria cadastrada ainda.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {gastosCategorias.map((categoria) => (
                <span
                  key={categoria}
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900/70 px-3 py-1 text-xs text-zinc-200"
                >
                  {categoria}
                  <button
                    type="button"
                    onClick={() => removeGastoCategoria(categoria)}
                    className="text-zinc-400 hover:text-rose-400"
                    aria-label={`Remover categoria ${categoria}`}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 lg:col-span-2">
          <button
            onClick={() => saveConfig.mutate()}
            className="btn-primary w-full justify-center"
          >
            <Save size={16} /> Salvar Configurações
          </button>
          <p className="text-sm text-zinc-400">{msg}</p>
        </div>
      </div>
    </motion.section>
  );
}
