export const DEFAULT_GASTOS_CATEGORIAS = [
  "Manutenção Bike",
  "Câmara/Pneu",
  "Corrente/Câmbio",
  "Freios",
  "Alimentação",
  "Equipamento/Acessório",
  "Saúde",
  "Outros",
];

export function parseGastosCategoriasConfig(
  raw: string | null | undefined,
): string[] {
  if (!raw) return [...DEFAULT_GASTOS_CATEGORIAS];

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .map((v) => String(v).trim())
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i);

      if (normalized.length > 0) {
        return normalized;
      }
    }
  } catch {
    // Keep fallback parser for legacy comma-separated values.
  }

  const fromCsv = raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i);

  return fromCsv.length > 0 ? fromCsv : [...DEFAULT_GASTOS_CATEGORIAS];
}

export function serializeGastosCategoriasConfig(categorias: string[]): string {
  const normalized = categorias
    .map((v) => v.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i);

  const safe =
    normalized.length > 0 ? normalized : [...DEFAULT_GASTOS_CATEGORIAS];

  return JSON.stringify(safe);
}
