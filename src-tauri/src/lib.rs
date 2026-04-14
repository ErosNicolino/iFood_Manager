use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration as StdDuration;

use chrono::{Datelike, Duration, Local, NaiveDate, Timelike, Weekday};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::Manager;

mod weather;
use weather::{coords_for_bairro, distance_km_from_coords, mapped_coords_for_bairro, WeatherForecast, WeatherService};

type CommandResult<T> = Result<T, String>;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Entrega {
    id: i64,
    data: String,
    hora: String,
    valor_bruto: f64,
    gorjeta: f64,
    distancia_km: f64,
    quantidade_entregas: i64,
    bairro: String,
    status: String,
    observacao: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NovaEntrega {
    data: String,
    hora: String,
    valor_bruto: f64,
    gorjeta: f64,
    distancia_km: f64,
    quantidade_entregas: i64,
    bairro: String,
    status: String,
    observacao: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Gasto {
    id: i64,
    data: String,
    categoria: String,
    descricao: String,
    valor: f64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NovoGasto {
    data: String,
    categoria: String,
    descricao: String,
    valor: f64,
}

#[derive(Debug, Serialize, Deserialize)]
struct StatsToday {
    turnos: i64,
    entregas: i64,
    total: f64,
    km: f64,
    gorjetas: f64,
}

#[derive(Debug, Serialize, Deserialize)]
struct DailyTotal {
    data: String,
    total: f64,
}

#[derive(Debug, Serialize, Deserialize)]
struct CategoryTotal {
    categoria: String,
    total: f64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PredictionResult {
    bairro: String,
    expected_earnings_per_km: f64,
    confidence_score: f64,
    reason: String,
}

#[derive(Debug, Clone)]
struct EntregaSample {
    date: NaiveDate,
    hour: u32,
    earnings_per_km: f64,
    deliveries: i64,
    bairro: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TimeBucket {
    Morning,
    Afternoon,
    Night,
}

impl TimeBucket {
    fn from_hour(hour: u32) -> Self {
        if hour < 12 {
            Self::Morning
        } else if hour < 18 {
            Self::Afternoon
        } else {
            Self::Night
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::Morning => "manhã",
            Self::Afternoon => "tarde",
            Self::Night => "noite",
        }
    }
}

fn clamp(value: f64, min: f64, max: f64) -> f64 {
    value.max(min).min(max)
}

fn parse_hour_from_hora(raw: &str) -> Option<u32> {
    let mut digits = String::with_capacity(5);
    for ch in raw.chars() {
        if ch.is_ascii_digit() || ch == ':' {
            digits.push(ch);
        }
        if digits.len() == 5 {
            break;
        }
    }

    if digits.len() != 5 {
        return None;
    }

    let mut parts = digits.split(':');
    let hour = parts.next()?.parse::<u32>().ok()?;
    let minute = parts.next()?.parse::<u32>().ok()?;
    if hour <= 23 && minute <= 59 {
        Some(hour)
    } else {
        None
    }
}

fn linear_regression_predict(points: &[(f64, f64)], target_x: f64) -> Option<f64> {
    if points.len() < 2 {
        return None;
    }

    let n = points.len() as f64;
    let sum_x = points.iter().map(|(x, _)| *x).sum::<f64>();
    let sum_y = points.iter().map(|(_, y)| *y).sum::<f64>();
    let sum_xy = points.iter().map(|(x, y)| *x * *y).sum::<f64>();
    let sum_x2 = points.iter().map(|(x, _)| *x * *x).sum::<f64>();

    let denom = n * sum_x2 - sum_x * sum_x;
    if denom.abs() < f64::EPSILON {
        return None;
    }

    let slope = (n * sum_xy - sum_x * sum_y) / denom;
    let intercept = (sum_y - slope * sum_x) / n;
    Some(intercept + slope * target_x)
}

fn weekday_to_pt_br(weekday: Weekday) -> &'static str {
    match weekday {
        Weekday::Mon => "segunda",
        Weekday::Tue => "terça",
        Weekday::Wed => "quarta",
        Weekday::Thu => "quinta",
        Weekday::Fri => "sexta",
        Weekday::Sat => "sábado",
        Weekday::Sun => "domingo",
    }
}

fn is_peak_hour(hour: u32) -> bool {
    (11..=14).contains(&hour) || (18..=22).contains(&hour)
}

trait DeliveryDataService {
    fn get_config(&self, key: &str) -> rusqlite::Result<Option<String>>;
    fn set_config(&self, key: &str, value: &str) -> rusqlite::Result<()>;
    fn add_entrega(&self, input: NovaEntrega) -> rusqlite::Result<()>;
    fn get_entregas(&self, ini: Option<String>, fim: Option<String>) -> rusqlite::Result<Vec<Entrega>>;
    fn delete_entrega(&self, entrega_id: i64) -> rusqlite::Result<()>;
    fn stats_today(&self) -> rusqlite::Result<StatsToday>;
    fn ganhos_semana(&self) -> rusqlite::Result<Vec<DailyTotal>>;
    fn ganhos_mes(&self) -> rusqlite::Result<f64>;
    fn add_gasto(&self, input: NovoGasto) -> rusqlite::Result<()>;
    fn get_gastos(&self, ini: Option<String>, fim: Option<String>) -> rusqlite::Result<Vec<Gasto>>;
    fn delete_gasto(&self, gasto_id: i64) -> rusqlite::Result<()>;
    fn gastos_mes(&self) -> rusqlite::Result<f64>;
    fn gastos_por_categoria(&self) -> rusqlite::Result<Vec<CategoryTotal>>;
    fn predict_best_neighborhood(&self, bairro_base: &str, is_raining: bool) -> rusqlite::Result<PredictionResult>;
}

struct SqliteService {
    conn: Connection,
}

impl SqliteService {
    fn new(db_path: PathBuf) -> rusqlite::Result<Self> {
        if let Some(parent) = db_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }

        let conn = Connection::open(db_path)?;
        let service = Self { conn };
        service.apply_pragmas()?;
        service.create_tables()?;
        Ok(service)
    }

    fn apply_pragmas(&self) -> rusqlite::Result<()> {
        self.conn.busy_timeout(StdDuration::from_secs(5))?;
        self.conn.pragma_update(None, "journal_mode", "WAL")?;
        self.conn.pragma_update(None, "synchronous", "NORMAL")?;
        self.conn.pragma_update(None, "temp_store", "MEMORY")?;
        self.conn.pragma_update(None, "cache_size", -20000)?;
        Ok(())
    }

    fn create_tables(&self) -> rusqlite::Result<()> {
        self.conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS entregas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                data TEXT NOT NULL,
                hora TEXT,
                valor_bruto REAL DEFAULT 0,
                gorjeta REAL DEFAULT 0,
                distancia_km REAL DEFAULT 0,
                quantidade_entregas INTEGER DEFAULT 1,
                bairro TEXT DEFAULT '',
                status TEXT DEFAULT 'entregue',
                observacao TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS gastos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                data TEXT NOT NULL,
                categoria TEXT NOT NULL,
                descricao TEXT DEFAULT '',
                valor REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS config (
                chave TEXT PRIMARY KEY,
                valor TEXT
            );

            CREATE TABLE IF NOT EXISTS geocode_cache (
                bairro_key TEXT PRIMARY KEY,
                bairro_original TEXT NOT NULL,
                lat REAL NOT NULL,
                lon REAL NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_entregas_data_status ON entregas(data, status);
            CREATE INDEX IF NOT EXISTS idx_gastos_data ON gastos(data);
            ",
        )?;

        self.conn.execute(
            "ALTER TABLE entregas ADD COLUMN quantidade_entregas INTEGER DEFAULT 1",
            [],
        ).ok();

        for (k, v) in [
            ("meta_diaria", "120"),
            ("nome", "Entregador"),
            ("veiculo", "Bicicleta"),
        ] {
            self.conn.execute(
                "INSERT OR IGNORE INTO config(chave, valor) VALUES (?1, ?2)",
                params![k, v],
            )?;
        }

        Ok(())
    }

    fn get_cached_coords(&self, bairro: &str) -> rusqlite::Result<Option<(f64, f64)>> {
        let key = normalize_bairro_key(bairro);
        let mut stmt = self.conn.prepare(
            "SELECT lat, lon FROM geocode_cache WHERE bairro_key = ?1 LIMIT 1",
        )?;
        let mut rows = stmt.query(params![key])?;
        if let Some(row) = rows.next()? {
            Ok(Some((row.get(0)?, row.get(1)?)))
        } else {
            Ok(None)
        }
    }

    fn upsert_cached_coords(&self, bairro: &str, lat: f64, lon: f64) -> rusqlite::Result<()> {
        let key = normalize_bairro_key(bairro);
        let now = Local::now().to_rfc3339();
        self.conn.execute(
            "
            INSERT INTO geocode_cache(bairro_key, bairro_original, lat, lon, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5)
            ON CONFLICT(bairro_key) DO UPDATE SET
              bairro_original = excluded.bairro_original,
              lat = excluded.lat,
              lon = excluded.lon,
              updated_at = excluded.updated_at
            ",
            params![key, bairro.trim(), lat, lon, now],
        )?;
        Ok(())
    }
}

fn normalize_bairro_key(input: &str) -> String {
    input
        .trim()
        .to_lowercase()
        .replace('ã', "a")
        .replace('á', "a")
        .replace('à', "a")
        .replace('â', "a")
        .replace('é', "e")
        .replace('ê', "e")
        .replace('í', "i")
        .replace('ó', "o")
        .replace('ô', "o")
        .replace('õ', "o")
        .replace('ú', "u")
        .replace('ç', "c")
}

impl DeliveryDataService for SqliteService {
    fn get_config(&self, key: &str) -> rusqlite::Result<Option<String>> {
        let mut stmt = self
            .conn
            .prepare("SELECT valor FROM config WHERE chave = ?1 LIMIT 1")?;
        let mut rows = stmt.query(params![key])?;
        if let Some(row) = rows.next()? {
            Ok(Some(row.get(0)?))
        } else {
            Ok(None)
        }
    }

    fn set_config(&self, key: &str, value: &str) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT OR REPLACE INTO config(chave, valor) VALUES (?1, ?2)",
            params![key, value],
        )?;
        Ok(())
    }

    fn add_entrega(&self, input: NovaEntrega) -> rusqlite::Result<()> {
        self.conn.execute(
            "
            INSERT INTO entregas(data, hora, valor_bruto, gorjeta, distancia_km, quantidade_entregas, bairro, status, observacao)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
            ",
            params![
                input.data,
                input.hora,
                input.valor_bruto,
                input.gorjeta,
                input.distancia_km,
                input.quantidade_entregas,
                input.bairro,
                input.status,
                input.observacao
            ],
        )?;
        Ok(())
    }

    fn get_entregas(&self, ini: Option<String>, fim: Option<String>) -> rusqlite::Result<Vec<Entrega>> {
        let mut out = Vec::new();
        if let (Some(ini), Some(fim)) = (ini, fim) {
            let mut stmt = self.conn.prepare(
                "
                SELECT id, data, COALESCE(hora, ''), COALESCE(valor_bruto, 0), COALESCE(gorjeta, 0),
                      COALESCE(distancia_km, 0), COALESCE(quantidade_entregas, 1), COALESCE(bairro, ''), COALESCE(status, ''), COALESCE(observacao, '')
                FROM entregas
                WHERE data BETWEEN ?1 AND ?2
                ORDER BY data DESC, hora DESC
                ",
            )?;
            let rows = stmt.query_map(params![ini, fim], |row| {
                Ok(Entrega {
                    id: row.get(0)?,
                    data: row.get(1)?,
                    hora: row.get(2)?,
                    valor_bruto: row.get(3)?,
                    gorjeta: row.get(4)?,
                    distancia_km: row.get(5)?,
                    quantidade_entregas: row.get(6)?,
                    bairro: row.get(7)?,
                    status: row.get(8)?,
                    observacao: row.get(9)?,
                })
            })?;
            for r in rows {
                out.push(r?);
            }
            return Ok(out);
        }

        let mut stmt = self.conn.prepare(
            "
            SELECT id, data, COALESCE(hora, ''), COALESCE(valor_bruto, 0), COALESCE(gorjeta, 0),
                     COALESCE(distancia_km, 0), COALESCE(quantidade_entregas, 1), COALESCE(bairro, ''), COALESCE(status, ''), COALESCE(observacao, '')
            FROM entregas
            ORDER BY data DESC, hora DESC
            ",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(Entrega {
                id: row.get(0)?,
                data: row.get(1)?,
                hora: row.get(2)?,
                valor_bruto: row.get(3)?,
                gorjeta: row.get(4)?,
                distancia_km: row.get(5)?,
                quantidade_entregas: row.get(6)?,
                bairro: row.get(7)?,
                status: row.get(8)?,
                observacao: row.get(9)?,
            })
        })?;
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    fn delete_entrega(&self, entrega_id: i64) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM entregas WHERE id = ?1", params![entrega_id])?;
        Ok(())
    }

    fn stats_today(&self) -> rusqlite::Result<StatsToday> {
        let today = Local::now().date_naive().format("%Y-%m-%d").to_string();
        let mut stmt = self.conn.prepare(
            "
            SELECT COUNT(*) AS turnos,
                   COALESCE(SUM(quantidade_entregas), 0) AS entregas,
                   COALESCE(SUM(valor_bruto + gorjeta), 0) AS total,
                   COALESCE(SUM(distancia_km), 0) AS km,
                   COALESCE(SUM(gorjeta), 0) AS gorjetas
            FROM entregas
            WHERE data = ?1 AND status = 'entregue'
            ",
        )?;
        stmt.query_row(params![today], |row| {
            Ok(StatsToday {
                turnos: row.get(0)?,
                entregas: row.get(1)?,
                total: row.get(2)?,
                km: row.get(3)?,
                gorjetas: row.get(4)?,
            })
        })
    }

    fn ganhos_semana(&self) -> rusqlite::Result<Vec<DailyTotal>> {
        let today = Local::now().date_naive();
        let offset_from_monday = i64::from(today.weekday().num_days_from_monday());
        let monday = today - Duration::days(offset_from_monday);
        let sunday = monday + Duration::days(6);
        let ini = monday.format("%Y-%m-%d").to_string();
        let fim = sunday.format("%Y-%m-%d").to_string();
        let mut out = Vec::new();

        let mut stmt = self.conn.prepare(
            "
            SELECT data, COALESCE(SUM(valor_bruto + gorjeta), 0) AS total
            FROM entregas
            WHERE data BETWEEN ?1 AND ?2 AND status = 'entregue'
            GROUP BY data
            ORDER BY data
            ",
        )?;
        let rows = stmt.query_map(params![ini, fim], |row| {
            Ok(DailyTotal {
                data: row.get(0)?,
                total: row.get(1)?,
            })
        })?;
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    fn ganhos_mes(&self) -> rusqlite::Result<f64> {
        let today = Local::now().date_naive();
        let ini = today
            .with_day(1)
            .unwrap_or(today)
            .format("%Y-%m-%d")
            .to_string();
        let fim = today.format("%Y-%m-%d").to_string();
        self.conn.query_row(
            "
            SELECT COALESCE(SUM(valor_bruto + gorjeta), 0)
            FROM entregas
            WHERE data BETWEEN ?1 AND ?2 AND status = 'entregue'
            ",
            params![ini, fim],
            |row| row.get(0),
        )
    }

    fn add_gasto(&self, input: NovoGasto) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO gastos(data, categoria, descricao, valor) VALUES (?1, ?2, ?3, ?4)",
            params![input.data, input.categoria, input.descricao, input.valor],
        )?;
        Ok(())
    }

    fn get_gastos(&self, ini: Option<String>, fim: Option<String>) -> rusqlite::Result<Vec<Gasto>> {
        let mut out = Vec::new();
        if let (Some(ini), Some(fim)) = (ini, fim) {
            let mut stmt = self.conn.prepare(
                "
                SELECT id, data, categoria, COALESCE(descricao, ''), valor
                FROM gastos
                WHERE data BETWEEN ?1 AND ?2
                ORDER BY data DESC
                ",
            )?;
            let rows = stmt.query_map(params![ini, fim], |row| {
                Ok(Gasto {
                    id: row.get(0)?,
                    data: row.get(1)?,
                    categoria: row.get(2)?,
                    descricao: row.get(3)?,
                    valor: row.get(4)?,
                })
            })?;
            for r in rows {
                out.push(r?);
            }
            return Ok(out);
        }

        let mut stmt = self.conn.prepare(
            "
            SELECT id, data, categoria, COALESCE(descricao, ''), valor
            FROM gastos
            ORDER BY data DESC
            ",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(Gasto {
                id: row.get(0)?,
                data: row.get(1)?,
                categoria: row.get(2)?,
                descricao: row.get(3)?,
                valor: row.get(4)?,
            })
        })?;
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    fn delete_gasto(&self, gasto_id: i64) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM gastos WHERE id = ?1", params![gasto_id])?;
        Ok(())
    }

    fn gastos_mes(&self) -> rusqlite::Result<f64> {
        let today = Local::now().date_naive();
        let ini = today
            .with_day(1)
            .unwrap_or(today)
            .format("%Y-%m-%d")
            .to_string();
        let fim = today.format("%Y-%m-%d").to_string();
        self.conn.query_row(
            "SELECT COALESCE(SUM(valor), 0) FROM gastos WHERE data BETWEEN ?1 AND ?2",
            params![ini, fim],
            |row| row.get(0),
        )
    }

    fn gastos_por_categoria(&self) -> rusqlite::Result<Vec<CategoryTotal>> {
        let today = Local::now().date_naive();
        let ini = today
            .with_day(1)
            .unwrap_or(today)
            .format("%Y-%m-%d")
            .to_string();
        let fim = today.format("%Y-%m-%d").to_string();
        let mut out = Vec::new();

        let mut stmt = self.conn.prepare(
            "
            SELECT categoria, SUM(valor) AS total
            FROM gastos
            WHERE data BETWEEN ?1 AND ?2
            GROUP BY categoria
            ORDER BY total DESC
            ",
        )?;

        let rows = stmt.query_map(params![ini, fim], |row| {
            Ok(CategoryTotal {
                categoria: row.get(0)?,
                total: row.get(1)?,
            })
        })?;

        for r in rows {
            out.push(r?);
        }

        Ok(out)
    }

    fn predict_best_neighborhood(&self, bairro_base: &str, is_raining: bool) -> rusqlite::Result<PredictionResult> {
        let now = Local::now();
        let current_date = now.date_naive();
        let current_weekday = current_date.weekday();
        let current_bucket = TimeBucket::from_hour(now.hour());

        let mut stmt = self.conn.prepare(
            "
            SELECT data, COALESCE(hora, ''), COALESCE(valor_bruto, 0), COALESCE(gorjeta, 0),
                     COALESCE(distancia_km, 0), COALESCE(quantidade_entregas, 1), COALESCE(bairro, '')
            FROM entregas
            WHERE status = 'entregue'
            ORDER BY data ASC
            ",
        )?;

        let rows = stmt.query_map([], |row| {
            let data: String = row.get(0)?;
            let hora: String = row.get(1)?;
            let valor_bruto: f64 = row.get(2)?;
            let gorjeta: f64 = row.get(3)?;
            let distancia_km: f64 = row.get(4)?;
            let quantidade_entregas: i64 = row.get(5)?;
            let bairro: String = row.get(6)?;

            Ok((
                data,
                hora,
                valor_bruto,
                gorjeta,
                distancia_km,
                quantidade_entregas,
                bairro,
            ))
        })?;

        let mut samples: Vec<EntregaSample> = Vec::new();
        for row in rows {
            let (data, hora, valor_bruto, gorjeta, distancia_km, quantidade_entregas, bairro) = row?;
            if distancia_km <= 0.0 {
                continue;
            }

            let deliveries = quantidade_entregas.max(1);

            let bairro = bairro.trim().to_string();
            if bairro.is_empty() {
                continue;
            }

            let date = match NaiveDate::parse_from_str(&data, "%Y-%m-%d") {
                Ok(v) => v,
                Err(_) => continue,
            };

            let hour = parse_hour_from_hora(&hora).unwrap_or(14);
            let total_earnings = valor_bruto + gorjeta;
            let earnings_per_km = total_earnings / distancia_km;
            if !earnings_per_km.is_finite() || earnings_per_km <= 0.0 {
                continue;
            }

            samples.push(EntregaSample {
                date,
                hour,
                earnings_per_km,
                deliveries,
                bairro,
            });
        }

        if samples.is_empty() {
            return Err(rusqlite::Error::InvalidQuery);
        }

        use std::collections::HashMap;
        let mut by_bairro: HashMap<String, Vec<EntregaSample>> = HashMap::new();
        for sample in samples {
            by_bairro
                .entry(sample.bairro.clone())
                .or_default()
                .push(sample);
        }

        let mut best: Option<PredictionResult> = None;
        let mut best_rank = f64::MIN;

        let weather_for_geo = resolve_openweather_api_key(self)
            .and_then(|key| WeatherService::new(key).ok());
        let weather_ref = weather_for_geo.as_ref();
        let base_coords = resolve_bairro_coords_for_prediction(self, weather_ref, bairro_base);

        for (bairro, mut entries) in by_bairro {
            if entries.is_empty() {
                continue;
            }

            entries.sort_by_key(|e| e.date);
            let first_date = entries.first().map(|e| e.date).unwrap_or(current_date);

            let mut weighted_sum = 0.0;
            let mut weight_total = 0.0;
            let mut weighted_square_sum = 0.0;
            let mut context_matches = 0usize;
            let mut total_deliveries = 0.0;
            let mut context_deliveries = 0.0;
            let mut reg_points: Vec<(f64, f64)> = Vec::with_capacity(entries.len());

            for e in &entries {
                let weekday = e.date.weekday();
                let bucket = TimeBucket::from_hour(e.hour);

                let mut weight = 1.0;
                if weekday == current_weekday {
                    weight *= 1.75;
                } else if weekday.number_from_monday() >= 6 && current_weekday.number_from_monday() >= 6 {
                    // Saturday/Sunday usually behaves similarly for delivery demand.
                    weight *= 1.25;
                }
                if bucket == current_bucket {
                    weight *= 1.6;
                } else {
                    let bucket_dist = e.hour.abs_diff(now.hour());
                    if bucket_dist <= 3 {
                        weight *= 1.1;
                    }
                }

                if is_peak_hour(e.hour) && is_peak_hour(now.hour()) {
                    weight *= 1.2;
                }

                weight *= 1.0 + 0.08 * (e.deliveries as f64).ln_1p();

                if weekday == current_weekday && bucket == current_bucket {
                    context_matches += 1;
                    context_deliveries += e.deliveries as f64;
                }

                total_deliveries += e.deliveries as f64;

                let days_ago = (current_date - e.date).num_days().max(0) as f64;
                let recency_decay = (-days_ago / 45.0).exp();
                weight *= recency_decay;

                weighted_sum += weight * e.earnings_per_km;
                weighted_square_sum += weight * e.earnings_per_km * e.earnings_per_km;
                weight_total += weight;

                let x = (e.date - first_date).num_days() as f64;
                reg_points.push((x, e.earnings_per_km));
            }

            if weight_total <= 0.0 {
                continue;
            }

            let weighted_mean = weighted_sum / weight_total;
            let weighted_var = (weighted_square_sum / weight_total) - (weighted_mean * weighted_mean);
            let stability = 1.0 / (1.0 + weighted_var.max(0.0));

            let target_x = (current_date - first_date).num_days().max(0) as f64;
            let reg_prediction = linear_regression_predict(&reg_points, target_x).unwrap_or(weighted_mean);
            let expected = (weighted_mean * 0.65) + (reg_prediction * 0.35);
            if !expected.is_finite() || expected <= 0.0 {
                continue;
            }

            let sample_count = entries.len() as f64;
            let sample_factor = clamp((1.0 + sample_count).ln() / 31.0_f64.ln(), 0.0, 1.0);
            let context_factor = clamp(context_matches as f64 / 5.0, 0.0, 1.0);
            let deliveries_factor = clamp((1.0 + total_deliveries).ln() / 181.0_f64.ln(), 0.0, 1.0);
            let context_delivery_factor = if total_deliveries > 0.0 {
                clamp(context_deliveries / total_deliveries, 0.0, 1.0)
            } else {
                0.0
            };
            let confidence = clamp(
                0.08
                    + (0.35 * sample_factor)
                    + (0.2 * context_factor)
                    + (0.22 * deliveries_factor)
                    + (0.15 * context_delivery_factor)
                    + (0.1 * stability),
                0.0,
                0.99,
            );

            let volume_boost = 1.0 + 0.1 * (1.0 + sample_count).ln();
            let context_boost = 1.0 + 0.15 * context_factor;
            let deliveries_boost = 1.0 + 0.22 * deliveries_factor + 0.18 * context_delivery_factor;
            let historical_score = expected * volume_boost * context_boost * deliveries_boost;

            let bairro_coords = resolve_bairro_coords_for_prediction(self, weather_ref, &bairro);
            let distance_km = distance_km_from_coords(base_coords, bairro_coords);
            let (rent_weight, proximity_weight) = if is_raining { (0.45, 0.55) } else { (0.6, 0.4) };
            let final_score = (historical_score * rent_weight) - (distance_km * proximity_weight);

            let reason_context = if is_raining {
                format!(
                    "Alta rentabilidade histórica e proximidade de {} em dia de chuva.",
                    bairro_base
                )
            } else {
                format!(
                    "Alta rentabilidade histórica com boa relação de distância para {}.",
                    bairro_base
                )
            };

            let reason = format!(
                "Recomendado: {}. Motivo: {} Distância estimada: {:.1} km. Contexto atual: {} de {}. Previsão: R$ {:.2}/km com confiança {:.0}% ({} turnos, {:.0} entregas).",
                bairro,
                reason_context,
                distance_km,
                current_bucket.as_str(),
                weekday_to_pt_br(current_weekday),
                expected,
                confidence * 100.0,
                entries.len(),
                total_deliveries,
            );

            let candidate = PredictionResult {
                bairro,
                expected_earnings_per_km: expected,
                confidence_score: confidence,
                reason,
            };

            if final_score > best_rank {
                best_rank = final_score;
                best = Some(candidate);
            }
        }

        best.ok_or(rusqlite::Error::InvalidQuery)
    }
}

struct AppState {
    service: Mutex<SqliteService>,
}

fn with_service<T, F>(state: tauri::State<'_, AppState>, f: F) -> CommandResult<T>
where
    F: FnOnce(&SqliteService) -> rusqlite::Result<T>,
{
    let guard = state
        .service
        .lock()
        .map_err(|_| "Falha ao acessar o serviço de dados".to_string())?;
    f(&guard).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_config(state: tauri::State<'_, AppState>, key: String) -> CommandResult<Option<String>> {
    with_service(state, |svc| svc.get_config(&key))
}

#[tauri::command]
fn set_config(state: tauri::State<'_, AppState>, key: String, value: String) -> CommandResult<()> {
    with_service(state, |svc| svc.set_config(&key, &value))
}

#[tauri::command]
fn add_entrega(state: tauri::State<'_, AppState>, payload: NovaEntrega) -> CommandResult<()> {
    with_service(state, |svc| svc.add_entrega(payload))
}

#[tauri::command]
fn get_entregas(
    state: tauri::State<'_, AppState>,
    ini: Option<String>,
    fim: Option<String>,
) -> CommandResult<Vec<Entrega>> {
    with_service(state, |svc| svc.get_entregas(ini, fim))
}

#[tauri::command]
fn delete_entrega(state: tauri::State<'_, AppState>, entrega_id: i64) -> CommandResult<()> {
    with_service(state, |svc| svc.delete_entrega(entrega_id))
}

#[tauri::command]
fn stats_today(state: tauri::State<'_, AppState>) -> CommandResult<StatsToday> {
    with_service(state, |svc| svc.stats_today())
}

#[tauri::command]
fn ganhos_semana(state: tauri::State<'_, AppState>) -> CommandResult<Vec<DailyTotal>> {
    with_service(state, |svc| svc.ganhos_semana())
}

#[tauri::command]
fn ganhos_mes(state: tauri::State<'_, AppState>) -> CommandResult<f64> {
    with_service(state, |svc| svc.ganhos_mes())
}

#[tauri::command]
fn add_gasto(state: tauri::State<'_, AppState>, payload: NovoGasto) -> CommandResult<()> {
    with_service(state, |svc| svc.add_gasto(payload))
}

#[tauri::command]
fn get_gastos(
    state: tauri::State<'_, AppState>,
    ini: Option<String>,
    fim: Option<String>,
) -> CommandResult<Vec<Gasto>> {
    with_service(state, |svc| svc.get_gastos(ini, fim))
}

#[tauri::command]
fn delete_gasto(state: tauri::State<'_, AppState>, gasto_id: i64) -> CommandResult<()> {
    with_service(state, |svc| svc.delete_gasto(gasto_id))
}

#[tauri::command]
fn gastos_mes(state: tauri::State<'_, AppState>) -> CommandResult<f64> {
    with_service(state, |svc| svc.gastos_mes())
}

#[tauri::command]
fn gastos_por_categoria(state: tauri::State<'_, AppState>) -> CommandResult<Vec<CategoryTotal>> {
    with_service(state, |svc| svc.gastos_por_categoria())
}

fn resolve_openweather_api_key(svc: &SqliteService) -> Option<String> {
    svc.get_config("openweather_api_key")
        .ok()
        .flatten()
        .and_then(|v| {
            let trimmed = v.trim().to_string();
            if trimmed.is_empty() { None } else { Some(trimmed) }
        })
        .or_else(|| std::env::var("OPENWEATHER_API_KEY").ok())
}

fn resolve_bairro_coords_for_prediction(
    svc: &SqliteService,
    weather: Option<&WeatherService>,
    bairro: &str,
) -> (f64, f64) {
    if let Some(mapped) = mapped_coords_for_bairro(bairro) {
        return mapped;
    }

    if let Ok(Some(cached)) = svc.get_cached_coords(bairro) {
        return cached;
    }

    if let Some(ws) = weather {
        if let Ok(Some(geo)) = ws.geocode_bairro(bairro) {
            let _ = svc.upsert_cached_coords(bairro, geo.0, geo.1);
            return geo;
        }
    }

    coords_for_bairro(bairro)
}

#[tauri::command]
fn get_weather_forecast(
    state: tauri::State<'_, AppState>,
    _bairro_base: Option<String>,
) -> CommandResult<WeatherForecast> {
    let (api_key_opt, location_label) = {
        let guard = state
            .service
            .lock()
            .map_err(|_| "Falha ao acessar o serviço de dados".to_string())?;
        (resolve_openweather_api_key(&guard), "São Paulo, SP".to_string())
    };

    let api_key = api_key_opt.ok_or_else(|| {
        "API key do OpenWeatherMap não configurada. Defina em Configurações (openweather_api_key) ou OPENWEATHER_API_KEY.".to_string()
    })?;

    let weather = WeatherService::new(api_key)?;
    let (lat, lon) = WeatherService::sao_paulo_coords();
    weather.fetch_forecast(lat, lon, &location_label)
}

#[tauri::command]
fn predict_best_neighborhood(
    state: tauri::State<'_, AppState>,
    bairro_base: Option<String>,
) -> CommandResult<PredictionResult> {
    let (base, api_key) = {
        let guard = state
            .service
            .lock()
            .map_err(|_| "Falha ao acessar o serviço de dados".to_string())?;
        let base = bairro_base
            .and_then(|v| {
                let trimmed = v.trim().to_string();
                if trimmed.is_empty() { None } else { Some(trimmed) }
            })
            .or_else(|| guard.get_config("bairro_base").ok().flatten())
            .unwrap_or_else(|| "Cidade Dutra".to_string());
        (base, resolve_openweather_api_key(&guard))
    };

    let is_raining = if let Some(key) = api_key {
        if let Ok(weather) = WeatherService::new(key) {
            let (lat, lon) = WeatherService::sao_paulo_coords();
            weather
                .fetch_forecast(lat, lon, "São Paulo, SP")
                .map(|f| f.current.is_raining)
                .unwrap_or(false)
        } else {
            false
        }
    } else {
        false
    };

    with_service(state, |svc| svc.predict_best_neighborhood(&base, is_raining)).map_err(|e| {
        if e.contains("invalid query") {
            "Sem dados suficientes para prever o melhor bairro. Registre mais entregas com bairro e quilometragem.".to_string()
        } else {
            e
        }
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let db_base = app
                .path()
                .app_data_dir()
                .map_err(|e| tauri::Error::Io(std::io::Error::other(e.to_string())))?;
            let db_path = db_base.join("ifood_manager.db");
            let service = SqliteService::new(db_path)
                .map_err(|e| tauri::Error::Io(std::io::Error::other(e.to_string())))?;
            app.manage(AppState {
                service: Mutex::new(service),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            set_config,
            add_entrega,
            get_entregas,
            delete_entrega,
            stats_today,
            ganhos_semana,
            ganhos_mes,
            add_gasto,
            get_gastos,
            delete_gasto,
            gastos_mes,
            gastos_por_categoria,
            get_weather_forecast,
            predict_best_neighborhood
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
