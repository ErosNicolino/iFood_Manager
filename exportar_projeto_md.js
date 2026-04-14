#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const DEFAULT_OUTPUT_NAME = "PROJETO_SNAPSHOT.md";
const MAX_FILE_SIZE_BYTES = 1024 * 300; // 300 KB por arquivo

const IGNORE_DIRS = new Set([
  ".git",
  ".github",
  ".idea",
  ".vscode",
  "node_modules",
  "dist",
  "build",
  ".next",
  ".nuxt",
  "coverage",
  ".turbo",
  ".cache",
  ".venv",
  "venv",
  "__pycache__",
  "target",
  "out",
  "bin",
  "obj",
  "release",
  "debug",
  "tmp",
  "temp",
]);

const IGNORE_FILES = new Set([
  ".DS_Store",
  "Thumbs.db",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
]);

const IGNORE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".svg",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".7z",
  ".rar",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".class",
  ".jar",
  ".pyc",
  ".pyo",
  ".mp3",
  ".mp4",
  ".wav",
  ".mov",
  ".avi",
]);

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function escapeMarkdownText(text) {
  return text.replace(/\|/g, "\\|");
}

function shouldIgnoreEntry(fullPath, name, stats) {
  if (IGNORE_FILES.has(name)) return true;

  if (stats.isDirectory()) {
    if (IGNORE_DIRS.has(name)) return true;
    if (name.startsWith(".")) return true;
  }

  const ext = path.extname(name).toLowerCase();
  if (IGNORE_EXTENSIONS.has(ext)) return true;

  if (stats.isFile() && stats.size > MAX_FILE_SIZE_BYTES) return true;

  const normalized = fullPath.replace(/\\/g, "/");
  if (normalized.includes("/node_modules/")) return true;
  if (normalized.includes("/.git/")) return true;

  return false;
}

function detectLanguage(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    ".js": "javascript",
    ".cjs": "javascript",
    ".mjs": "javascript",
    ".ts": "typescript",
    ".tsx": "tsx",
    ".jsx": "jsx",
    ".json": "json",
    ".md": "markdown",
    ".py": "python",
    ".rs": "rust",
    ".css": "css",
    ".scss": "scss",
    ".html": "html",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".toml": "toml",
    ".bat": "bat",
    ".sh": "bash",
    ".txt": "text",
    ".env": "dotenv",
  };
  return map[ext] || "text";
}

function isLikelyText(buffer) {
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] === 0) return false;
  }
  return true;
}

function walkProject(rootDir) {
  const treeLines = [];
  const textFiles = [];
  let totalEntries = 0;

  function walk(currentDir, prefix) {
    let entries = fs.readdirSync(currentDir, { withFileTypes: true });

    entries = entries
      .map((e) => {
        const fullPath = path.join(currentDir, e.name);
        const stats = fs.statSync(fullPath);
        return { e, fullPath, stats };
      })
      .filter(
        ({ e, fullPath, stats }) => !shouldIgnoreEntry(fullPath, e.name, stats),
      )
      .sort((a, b) => {
        if (a.e.isDirectory() && !b.e.isDirectory()) return -1;
        if (!a.e.isDirectory() && b.e.isDirectory()) return 1;
        return a.e.name.localeCompare(b.e.name);
      });

    entries.forEach(({ e, fullPath, stats }, index) => {
      totalEntries++;
      const isLast = index === entries.length - 1;
      const branch = isLast ? "└── " : "├── ";
      const rel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
      treeLines.push(
        `${prefix}${branch}${e.name}${e.isDirectory() ? "/" : ""}`,
      );

      if (e.isDirectory()) {
        const childPrefix = `${prefix}${isLast ? "    " : "│   "}`;
        walk(fullPath, childPrefix);
      } else {
        try {
          const buf = fs.readFileSync(fullPath);
          if (!isLikelyText(buf)) return;
          const content = buf.toString("utf8");
          textFiles.push({
            relPath: rel,
            absPath: fullPath,
            size: stats.size,
            content,
          });
        } catch {
          // Ignora arquivo que falhar na leitura.
        }
      }
    });
  }

  walk(rootDir, "");

  return {
    treeLines,
    textFiles,
    totalEntries,
  };
}

function buildMarkdown(rootDir, data) {
  const { treeLines, textFiles, totalEntries } = data;
  const generatedAt = new Date().toLocaleString("pt-BR");

  const md = [];
  md.push("# Snapshot do Projeto");
  md.push("");
  md.push(`- Pasta raiz: ${escapeMarkdownText(rootDir.replace(/\\/g, "/"))}`);
  md.push(`- Gerado em: ${generatedAt}`);
  md.push(`- Itens mapeados: ${totalEntries}`);
  md.push(`- Arquivos de texto exportados: ${textFiles.length}`);
  md.push(
    "- Filtros aplicados: node_modules, dist/build, binários, caches, lockfiles e arquivos muito grandes",
  );
  md.push("");

  md.push("## Estrutura de Pastas");
  md.push("");
  md.push("```text");
  md.push(path.basename(rootDir) + "/");
  md.push(...treeLines);
  md.push("```");
  md.push("");

  md.push("## Arquivos Exportados");
  md.push("");
  for (const file of textFiles) {
    const lang = detectLanguage(file.relPath);
    const safeContent = file.content.replace(/```/g, "``\\`");

    md.push(`### ${escapeMarkdownText(file.relPath)}`);
    md.push("");
    md.push(`- Tamanho: ${formatBytes(file.size)}`);
    md.push("");
    md.push("```" + lang);
    md.push(safeContent);
    md.push("```");
    md.push("");
  }

  return md.join("\n");
}

function main() {
  const rootDir = path.resolve(process.argv[2] || process.cwd());
  const outputArg = process.argv[3] || DEFAULT_OUTPUT_NAME;
  const outputPath = path.isAbsolute(outputArg)
    ? outputArg
    : path.join(process.cwd(), outputArg);

  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    console.error("Erro: pasta raiz inválida.");
    process.exit(1);
  }

  const data = walkProject(rootDir);
  const markdown = buildMarkdown(rootDir, data);
  fs.writeFileSync(outputPath, markdown, "utf8");

  console.log("Arquivo Markdown gerado com sucesso.");
  console.log(`Raiz analisada: ${rootDir}`);
  console.log(`Saída: ${outputPath}`);
  console.log(`Arquivos exportados: ${data.textFiles.length}`);
}

main();
