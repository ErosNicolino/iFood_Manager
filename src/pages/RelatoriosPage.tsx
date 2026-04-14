import { motion } from "framer-motion";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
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
  const isTauriRuntime =
    typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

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
  const { data: entregas = [] } = useQuery({
    queryKey: ["entregas_relatorio"],
    queryFn: () => api.getEntregas(),
  });
  const { data: gastos = [] } = useQuery({
    queryKey: ["gastos_relatorio"],
    queryFn: () => api.getGastos(),
  });

  const formatCurrencyBr = (value: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);

  const reportDate = new Intl.DateTimeFormat("pt-BR").format(new Date());
  const safeDate = new Date().toISOString().slice(0, 10);

  const totalBruto = useMemo(
    () => entregas.reduce((acc, e) => acc + e.valorBruto + e.gorjeta, 0),
    [entregas],
  );
  const totalGastos = useMemo(
    () => gastos.reduce((acc, g) => acc + g.valor, 0),
    [gastos],
  );
  const kmTotal = useMemo(
    () => entregas.reduce((acc, e) => acc + e.distanciaKm, 0),
    [entregas],
  );
  const lucroLiquido = totalBruto - totalGastos;

  const applyBoldHeader = (sheet: XLSX.WorkSheet, headers: string[]) => {
    headers.forEach((_, colIndex) => {
      const cellAddress = XLSX.utils.encode_cell({ r: 0, c: colIndex });
      const cell = sheet[cellAddress];
      if (!cell) return;
      (cell as XLSX.CellObject & { s?: unknown }).s = {
        font: { bold: true },
      };
    });
  };

  const exportToExcel = async () => {
    const workbook = XLSX.utils.book_new();

    const resumoHeaders = ["Indicador", "Valor"];
    const resumoData = [
      { Indicador: "Data de emissão", Valor: reportDate },
      { Indicador: "Lucro Líquido", Valor: formatCurrencyBr(lucroLiquido) },
      { Indicador: "Total Bruto", Valor: formatCurrencyBr(totalBruto) },
      { Indicador: "KM Total", Valor: `${kmTotal.toFixed(2)} km` },
      { Indicador: "Total de Entregas", Valor: String(entregas.length) },
      { Indicador: "Total de Gastos", Valor: String(gastos.length) },
    ];
    const resumoSheet = XLSX.utils.json_to_sheet(resumoData, {
      header: resumoHeaders,
    });
    resumoSheet["!cols"] = [{ wch: 24 }, { wch: 26 }];
    applyBoldHeader(resumoSheet, resumoHeaders);

    const entregasHeaders = [
      "Data",
      "Bairro",
      "Hora",
      "Valor Bruto",
      "Gorjeta",
      "Distância (KM)",
    ];
    const entregasRows = entregas.map((item) => ({
      Data: formatIsoDateBrShort(item.data),
      Bairro: item.bairro || "-",
      Hora: item.hora || "-",
      "Valor Bruto": formatCurrencyBr(item.valorBruto),
      Gorjeta: formatCurrencyBr(item.gorjeta),
      "Distância (KM)": item.distanciaKm.toFixed(2),
    }));
    const entregasSheet = XLSX.utils.json_to_sheet(entregasRows, {
      header: entregasHeaders,
    });
    entregasSheet["!cols"] = [
      { wch: 12 },
      { wch: 20 },
      { wch: 10 },
      { wch: 14 },
      { wch: 12 },
      { wch: 14 },
    ];
    applyBoldHeader(entregasSheet, entregasHeaders);

    const gastosHeaders = ["Data", "Categoria", "Descrição", "Valor"];
    const gastosRows = gastos.map((item) => ({
      Data: formatIsoDateBrShort(item.data),
      Categoria: item.categoria,
      Descrição: item.descricao || "-",
      Valor: formatCurrencyBr(item.valor),
    }));
    const gastosSheet = XLSX.utils.json_to_sheet(gastosRows, {
      header: gastosHeaders,
    });
    gastosSheet["!cols"] = [{ wch: 12 }, { wch: 18 }, { wch: 34 }, { wch: 14 }];
    applyBoldHeader(gastosSheet, gastosHeaders);

    XLSX.utils.book_append_sheet(workbook, resumoSheet, "Resumo Geral");
    XLSX.utils.book_append_sheet(
      workbook,
      entregasSheet,
      "Histórico de Entregas",
    );
    XLSX.utils.book_append_sheet(workbook, gastosSheet, "Lista de Gastos");

    const fileName = `relatorio_ifood_manager_${safeDate}.xlsx`;

    if (!isTauriRuntime) {
      XLSX.writeFile(workbook, fileName);
      return;
    }

    const filePath = await save({
      title: "Salvar relatório em Excel",
      defaultPath: fileName,
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });

    if (!filePath) return;

    const excelBuffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    }) as ArrayBuffer;
    await writeFile(filePath, new Uint8Array(excelBuffer));
  };

  const exportToPDF = async () => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Relatório de Atividades - iFood Manager", pageWidth / 2, 18, {
      align: "center",
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Emitido em: ${reportDate}`, pageWidth / 2, 24, {
      align: "center",
    });

    doc.setDrawColor(210, 210, 210);
    doc.setFillColor(250, 250, 250);
    doc.roundedRect(14, 30, pageWidth - 28, 24, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Lucro Líquido", 20, 38);
    doc.text("Total Bruto", pageWidth / 2 - 10, 38);
    doc.text("KM Total", pageWidth - 52, 38);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(formatCurrencyBr(lucroLiquido), 20, 45);
    doc.text(formatCurrencyBr(totalBruto), pageWidth / 2 - 10, 45);
    doc.text(`${kmTotal.toFixed(2)} km`, pageWidth - 52, 45);

    autoTable(doc, {
      startY: 60,
      head: [
        ["Data", "Bairro", "Hora", "Valor Bruto", "Gorjeta", "Distância (KM)"],
      ],
      body: entregas.map((item) => [
        formatIsoDateBrShort(item.data),
        item.bairro || "-",
        item.hora || "-",
        formatCurrencyBr(item.valorBruto),
        formatCurrencyBr(item.gorjeta),
        item.distanciaKm.toFixed(2),
      ]),
      theme: "grid",
      headStyles: { fillColor: [234, 29, 44] },
      styles: { font: "helvetica", fontSize: 9 },
      margin: { left: 14, right: 14 },
      didDrawPage: () => {
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Listagem de Entregas", 14, 56);
      },
    });

    const finalY =
      (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 80;

    autoTable(doc, {
      startY: finalY + 12,
      head: [["Data", "Categoria", "Descrição", "Valor"]],
      body: gastos.map((item) => [
        formatIsoDateBrShort(item.data),
        item.categoria,
        item.descricao || "-",
        formatCurrencyBr(item.valor),
      ]),
      theme: "grid",
      headStyles: { fillColor: [31, 41, 55] },
      styles: { font: "helvetica", fontSize: 9 },
      margin: { left: 14, right: 14 },
      didDrawPage: () => {
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Listagem de Gastos", 14, finalY + 8);
      },
    });

    const fileName = `relatorio_ifood_manager_${safeDate}.pdf`;

    if (!isTauriRuntime) {
      doc.save(fileName);
      return;
    }

    const filePath = await save({
      title: "Salvar relatório em PDF",
      defaultPath: fileName,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });

    if (!filePath) return;

    const pdfBuffer = doc.output("arraybuffer");
    await writeFile(filePath, new Uint8Array(pdfBuffer));
  };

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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle title="Relatórios" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void exportToExcel()}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Download size={16} /> Exportar Excel
          </button>
          <button
            type="button"
            onClick={() => void exportToPDF()}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/60 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            <Download size={16} /> Exportar PDF
          </button>
        </div>
      </div>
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
