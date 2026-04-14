# iFood Manager

[![Licença MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-green.svg)](LICENSE)

Aplicativo desktop para gestão financeira e operacional de entregas, construído com Tauri + React + TypeScript.

O projeto combina controle diário de turnos, gastos, histórico e relatórios com um módulo de predição de rentabilidade por bairro, utilizando dados históricos, contexto de horário/dia e clima.

## Visão Geral

Principais objetivos do app:

- Registrar turnos de entrega com faturamento, gorjetas, km e bairro.
- Acompanhar indicadores diários, semanais e mensais.
- Controlar gastos por categoria.
- Exibir previsão de clima para macro-região de São Paulo.
- Sugerir melhor bairro para atuar com base em heurística de rentabilidade.

## Funcionalidades

- Dashboard com KPIs de ganhos, entregas, km e gorjetas.
- Lançamento do dia com múltiplos turnos.
- Histórico com filtros por intervalo de datas.
- Gestão de gastos e análise por categoria.
- Relatórios com gráficos (Recharts).
- Configurações de usuário, meta, bairros e API key do OpenWeatherMap.
- Predição de melhor bairro com score contextual e confiança.

## Stack Tecnológica

Frontend:

- React 19
- TypeScript
- Vite
- TanStack Query
- Framer Motion
- Recharts
- Tailwind CSS + utilitários de estilo

Backend desktop (Tauri):

- Rust (Tauri v2)
- SQLite (rusqlite com `bundled`)
- Reqwest (HTTP blocking + rustls)
- Chrono / Serde

## Arquitetura

Estrutura principal:

```text
src/
	components/
		layout/
		ui/
		dashboard/
	pages/
	services/
		api.ts
	types/
		index.ts
		page.ts
	lib/

src-tauri/
	src/
		lib.rs
		weather.rs
	tauri.conf.json
```

Pontos de arquitetura:

- `src/services/api.ts`: camada de integração entre frontend e comandos Tauri, com fallback web/localStorage para execução sem runtime Tauri.
- `src-tauri/src/lib.rs`: comandos, persistência SQLite e motor de predição.
- `src-tauri/src/weather.rs`: integração com OpenWeatherMap e utilitários de geolocalização/distância.
- Clima do widget: macro-região de São Paulo.
- Geocoding: aplicado ao cálculo de predição (com cache local em SQLite).

## Pré-requisitos

- Node.js 20+
- npm 10+
- Rust toolchain (rustup + cargo)
- Dependências do Tauri para Windows/macOS/Linux

Referência oficial:

- https://tauri.app/start/prerequisites/

## Como Rodar em Desenvolvimento

1. Instale as dependências JS:

```bash
npm install
```

2. Rode o frontend (modo web):

```bash
npm run dev
```

3. Rode o app desktop Tauri:

```bash
npm run tauri dev
```

## Build de Produção (Release)

Gerar bundle desktop:

```bash
npm run tauri build
```

### Instalador Gerado (Windows)

Após o build, os instaladores ficam em:

- `src-tauri/target/release/bundle/`

Para instalação no Windows, o recomendado é usar o arquivo da pasta:

- `src-tauri/target/release/bundle/msi/`

Essa pasta contém o instalador `.msi` (mais estável para instalação local e distribuição).

Configuração de janela de produção em `src-tauri/tauri.conf.json`:

- `identifier`: `com.erosnico.ifoodmanager`
- largura inicial: `1024`
- altura inicial: `768`
- `resizable`: `true`
- `fullscreen`: `false`

## Configuração de Clima (OpenWeatherMap)

Para clima em tempo real e influência na predição:

- Defina a chave em Configurações (`openweather_api_key`), ou
- Exporte a variável de ambiente `OPENWEATHER_API_KEY`.

Sem chave, o frontend usa fallback local para não interromper o fluxo.

## Persistência de Dados

- Banco local SQLite criado no diretório de dados da aplicação (via Tauri).
- Tabela de cache geográfico para coordenadas de bairros.
- Em modo web sem Tauri, o app persiste em localStorage (`ifood_manager_web_db_v1`).

## Scripts Disponíveis

```bash
npm run dev       # frontend com Vite
npm run build     # type-check + build frontend
npm run preview   # preview do build web
npm run tauri     # comandos Tauri (ex.: dev, build)
```

## Qualidade e Manutenção

- Código orientado a exportações nomeadas no frontend.
- Separação por domínio em `pages`, `components`, `services`, `types` e `lib`.
- UI desktop com visual glassmorphism e transições suaves.

## Troubleshooting Rápido

`cargo` não reconhecido no terminal:

- Instale Rust via rustup.
- Reinicie o terminal após instalação.
- Valide com:

```bash
rustc --version
cargo --version
```

Falha ao subir Tauri no Windows:

- Verifique os pré-requisitos nativos do Tauri para Windows.
- Garanta que `WebView2` esteja disponível.

Erro de clima/API:

- Confira se a chave OpenWeather está válida.
- Verifique conectividade de rede.

## Licença

Este projeto está licenciado sob a licença MIT.

Copyright (c) 2026 Eros Nicolino da Rocha.

Consulte o arquivo LICENSE para mais detalhes.
