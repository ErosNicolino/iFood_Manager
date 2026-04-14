export type StatsToday = {
  turnos: number;
  entregas: number;
  total: number;
  km: number;
  gorjetas: number;
};

export type DailyTotal = {
  data: string;
  total: number;
};

export type Entrega = {
  id: number;
  data: string;
  hora: string;
  valorBruto: number;
  gorjeta: number;
  distanciaKm: number;
  quantidadeEntregas: number;
  bairro: string;
  status: string;
  observacao: string;
};

export type NovaEntrega = {
  data: string;
  hora: string;
  valorBruto: number;
  gorjeta: number;
  distanciaKm: number;
  quantidadeEntregas: number;
  bairro: string;
  status: "entregue" | "cancelado";
  observacao: string;
};

export type Gasto = {
  id: number;
  data: string;
  categoria: string;
  descricao: string;
  valor: number;
};

export type NovoGasto = {
  data: string;
  categoria: string;
  descricao: string;
  valor: number;
};

export type CategoryTotal = {
  categoria: string;
  total: number;
};

export type PredictionResult = {
  bairro: string;
  expectedEarningsPerKm: number;
  confidenceScore: number;
  reason: string;
};

export type WeatherNow = {
  tempC: number;
  condition: string;
  icon: string;
  isRaining: boolean;
};

export type WeatherTomorrow = {
  minTempC: number;
  maxTempC: number;
  condition: string;
  icon: string;
};

export type WeatherForecast = {
  locationLabel: string;
  current: WeatherNow;
  tomorrow: WeatherTomorrow;
};
