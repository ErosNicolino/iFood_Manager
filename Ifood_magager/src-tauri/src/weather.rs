use chrono::{Duration, Local, Timelike};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};

const CIDADE_DUTRA_LAT: f64 = -23.7242;
const CIDADE_DUTRA_LON: f64 = -46.7019;
const SAO_PAULO_LAT: f64 = -23.5505;
const SAO_PAULO_LON: f64 = -46.6333;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherNow {
    pub temp_c: f64,
    pub condition: String,
    pub icon: String,
    pub is_raining: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherTomorrow {
    pub min_temp_c: f64,
    pub max_temp_c: f64,
    pub condition: String,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherForecast {
    pub location_label: String,
    pub current: WeatherNow,
    pub tomorrow: WeatherTomorrow,
}

#[derive(Debug, Deserialize)]
struct OwmWeatherResponse {
    weather: Vec<OwmWeather>,
    main: OwmMain,
}

#[derive(Debug, Deserialize)]
struct OwmMain {
    temp: f64,
}

#[derive(Debug, Deserialize)]
struct OwmWeather {
    id: i32,
    main: String,
    description: String,
}

#[derive(Debug, Deserialize)]
struct OwmForecastResponse {
    list: Vec<OwmForecastItem>,
}

#[derive(Debug, Deserialize)]
struct OwmForecastItem {
    dt: i64,
    main: OwmForecastMain,
    weather: Vec<OwmWeather>,
}

#[derive(Debug, Deserialize)]
struct OwmForecastMain {
    temp_min: f64,
    temp_max: f64,
}

#[derive(Debug, Deserialize)]
struct OwmGeoItem {
    lat: f64,
    lon: f64,
}

pub struct WeatherService {
    api_key: String,
    client: Client,
}

impl WeatherService {
    pub fn new(api_key: String) -> Result<Self, String> {
        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(8))
            .build()
            .map_err(|e| format!("Falha ao iniciar HTTP client: {e}"))?;

        Ok(Self { api_key, client })
    }

    pub fn cidade_dutra_coords() -> (f64, f64) {
        (CIDADE_DUTRA_LAT, CIDADE_DUTRA_LON)
    }

    pub fn sao_paulo_coords() -> (f64, f64) {
        (SAO_PAULO_LAT, SAO_PAULO_LON)
    }

    pub fn fetch_forecast(&self, lat: f64, lon: f64, label: &str) -> Result<WeatherForecast, String> {
        let current_url = format!(
            "https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={}&units=metric&lang=pt_br",
            self.api_key
        );
        let forecast_url = format!(
            "https://api.openweathermap.org/data/2.5/forecast?lat={lat}&lon={lon}&appid={}&units=metric&lang=pt_br",
            self.api_key
        );

        let current_resp = self
            .client
            .get(current_url)
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|e| format!("Erro ao buscar clima atual: {e}"))?
            .json::<OwmWeatherResponse>()
            .map_err(|e| format!("Erro ao decodificar clima atual: {e}"))?;

        let forecast_resp = self
            .client
            .get(forecast_url)
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|e| format!("Erro ao buscar previsão: {e}"))?
            .json::<OwmForecastResponse>()
            .map_err(|e| format!("Erro ao decodificar previsão: {e}"))?;

        let current_weather = current_resp.weather.first().ok_or_else(|| "Resposta de clima atual sem dados".to_string())?;

        let tomorrow = Local::now().date_naive() + Duration::days(1);
        let mut min_temp = f64::MAX;
        let mut max_temp = f64::MIN;
        let mut condition = String::from("Sem dados");
        let mut icon = String::from("cloud");
        let mut found_any = false;

        for item in &forecast_resp.list {
            let dt = chrono::DateTime::from_timestamp(item.dt, 0)
                .ok_or_else(|| "Timestamp inválido na previsão".to_string())?
                .with_timezone(&Local);
            let date = dt.date_naive();
            if date != tomorrow {
                continue;
            }

            found_any = true;
            min_temp = min_temp.min(item.main.temp_min);
            max_temp = max_temp.max(item.main.temp_max);
            if dt.hour() >= 12 && dt.hour() <= 15 {
                if let Some(w) = item.weather.first() {
                    condition = normalize_condition(&w.main, &w.description);
                    icon = icon_from_weather_id(w.id);
                }
            }
        }

        if !found_any {
            return Err("Sem previsão disponível para amanhã".to_string());
        }

        if condition == "Sem dados" {
            if let Some(first_tomorrow) = forecast_resp.list.iter().find(|item| {
                chrono::DateTime::from_timestamp(item.dt, 0)
                    .map(|dt| dt.with_timezone(&Local).date_naive() == tomorrow)
                    .unwrap_or(false)
            }) {
                if let Some(w) = first_tomorrow.weather.first() {
                    condition = normalize_condition(&w.main, &w.description);
                    icon = icon_from_weather_id(w.id);
                }
            }
        }

        Ok(WeatherForecast {
            location_label: label.to_string(),
            current: WeatherNow {
                temp_c: current_resp.main.temp,
                condition: normalize_condition(&current_weather.main, &current_weather.description),
                icon: icon_from_weather_id(current_weather.id),
                is_raining: is_rain_weather(current_weather.id),
            },
            tomorrow: WeatherTomorrow {
                min_temp_c: min_temp,
                max_temp_c: max_temp,
                condition,
                icon,
            },
        })
    }

    pub fn geocode_bairro(&self, bairro: &str) -> Result<Option<(f64, f64)>, String> {
        let q = format!("{bairro}, São Paulo, BR");
        let url = format!(
            "https://api.openweathermap.org/geo/1.0/direct?q={}&limit=1&appid={}",
            urlencoding::encode(&q),
            self.api_key
        );

        let items = self
            .client
            .get(url)
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|e| format!("Erro ao geocodificar bairro: {e}"))?
            .json::<Vec<OwmGeoItem>>()
            .map_err(|e| format!("Erro ao decodificar geocoding: {e}"))?;

        Ok(items.first().map(|i| (i.lat, i.lon)))
    }
}

pub fn distance_km_between_bairros(base: &str, target: &str) -> f64 {
    let base_coords = coords_for_bairro(base);
    let target_coords = bairro_coords(target).unwrap_or(base_coords);
    distance_km_from_coords(base_coords, target_coords)
}

pub fn distance_km_from_coords(a: (f64, f64), b: (f64, f64)) -> f64 {
    haversine_km(a.0, a.1, b.0, b.1)
}

pub fn mapped_coords_for_bairro(raw: &str) -> Option<(f64, f64)> {
    bairro_coords(raw)
}

pub fn coords_for_bairro(raw: &str) -> (f64, f64) {
    bairro_coords(raw).unwrap_or(WeatherService::cidade_dutra_coords())
}

fn haversine_km(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> f64 {
    let r = 6371.0_f64;
    let dlat = (lat2 - lat1).to_radians();
    let dlon = (lon2 - lon1).to_radians();
    let a = (dlat / 2.0).sin() * (dlat / 2.0).sin()
        + lat1.to_radians().cos() * lat2.to_radians().cos() * (dlon / 2.0).sin() * (dlon / 2.0).sin();
    let c = 2.0 * a.sqrt().atan2((1.0 - a).sqrt());
    r * c
}

fn bairro_coords(raw: &str) -> Option<(f64, f64)> {
    let name = normalize_bairro(raw);
    let coords = match name.as_str() {
        "cidade dutra" => (-23.7242, -46.7019),
        "interlagos" => (-23.7070, -46.7014),
        "grajau" => (-23.7673, -46.6641),
        "jardim angela" => (-23.7091, -46.7689),
        "santo amaro" => (-23.6531, -46.7076),
        "socorro" => (-23.6879, -46.7042),
        "capela do socorro" => (-23.7028, -46.6990),
        "campo grande" => (-23.6691, -46.6875),
        "pedreira" => (-23.6761, -46.6620),
        "jabaquara" => (-23.6466, -46.6412),
        "moema" => (-23.6033, -46.6657),
        "brooklin" => (-23.6252, -46.6959),
        "vila mariana" => (-23.5895, -46.6347),
        "centro" => (-23.5505, -46.6333),
        _ => return None,
    };
    Some(coords)
}

fn normalize_bairro(value: &str) -> String {
    value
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

fn normalize_condition(main: &str, description: &str) -> String {
    if !description.trim().is_empty() {
        return description.trim().to_string();
    }
    main.trim().to_string()
}

fn icon_from_weather_id(id: i32) -> String {
    if is_rain_weather(id) {
        "rain".to_string()
    } else if (801..=804).contains(&id) {
        "cloud".to_string()
    } else {
        "sun".to_string()
    }
}

fn is_rain_weather(id: i32) -> bool {
    (200..=531).contains(&id)
}

