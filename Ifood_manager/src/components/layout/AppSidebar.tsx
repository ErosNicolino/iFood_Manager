import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  ChevronDown,
  ClipboardList,
  PackagePlus,
  Settings,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import type { PageKey } from "../../types/page";

type SideButtonProps = {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  onPrefetch?: () => void;
  compact?: boolean;
};

function SideButton({
  active,
  icon,
  label,
  onClick,
  onPrefetch,
  compact = false,
}: SideButtonProps) {
  return (
    <motion.button
      whileHover={{ x: 2 }}
      onClick={onClick}
      onMouseEnter={onPrefetch}
      onFocus={onPrefetch}
      onPointerDown={onPrefetch}
      className={`group relative flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
        compact ? "pl-9" : ""
      } ${
        active
          ? "text-white"
          : "bg-zinc-900/45 text-zinc-300 hover:bg-zinc-800/80"
      }`}
    >
      {active ? (
        <motion.div
          layoutId="activeNav"
          className="absolute inset-0 rounded-xl bg-ifood-accent shadow-[0_6px_20px_rgba(234,29,44,0.35)]"
          transition={{
            type: "spring",
            stiffness: 420,
            damping: 34,
            mass: 0.75,
          }}
        />
      ) : null}
      <span
        className={`relative z-10 ${active ? "text-white" : "text-zinc-400 group-hover:text-zinc-200"}`}
      >
        {icon}
      </span>
      <span className="relative z-10">{label}</span>
    </motion.button>
  );
}

type AppSidebarProps = {
  page: PageKey;
  onNavigate: (page: PageKey) => void;
  onPrefetch: (page: PageKey) => void;
};

export function AppSidebar({ page, onNavigate, onPrefetch }: AppSidebarProps) {
  const [opsOpen, setOpsOpen] = useState(true);
  const isOperacoesPage =
    page === "nova" || page === "historico" || page === "gastos";

  return (
    <aside className="h-fit rounded-2xl border border-zinc-700/50 bg-gradient-to-b from-ifood-card to-zinc-900/90 p-3 shadow-[0_20px_40px_rgba(0,0,0,0.35)] lg:sticky lg:top-6">
      <div className="mb-4 rounded-xl border border-zinc-700/50 bg-zinc-900/65 px-3 py-3">
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-400">
          iFood
        </p>
        <p className="text-lg font-semibold text-zinc-100">Delivery Manager</p>
      </div>

      <nav className="space-y-2">
        <SideButton
          active={page === "dashboard"}
          icon={<BarChart3 size={16} />}
          label="Dashboard"
          onClick={() => onNavigate("dashboard")}
          onPrefetch={() => onPrefetch("dashboard")}
        />

        <button
          onClick={() => setOpsOpen((v) => !v)}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
            isOperacoesPage
              ? "bg-zinc-800/90 text-zinc-100"
              : "bg-zinc-900/45 text-zinc-300 hover:bg-zinc-800/80"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <ClipboardList size={16} /> Operações
          </span>
          <ChevronDown
            size={16}
            className={`transition-transform ${opsOpen ? "rotate-180" : "rotate-0"}`}
          />
        </button>

        <AnimatePresence initial={false}>
          {opsOpen ? (
            <motion.div
              key="ops"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-2 overflow-hidden"
            >
              <SideButton
                compact
                active={page === "nova"}
                icon={<PackagePlus size={15} />}
                label="Lançar Dia"
                onClick={() => onNavigate("nova")}
                onPrefetch={() => onPrefetch("nova")}
              />
              <SideButton
                compact
                active={page === "historico"}
                icon={<ClipboardList size={15} />}
                label="Histórico"
                onClick={() => onNavigate("historico")}
                onPrefetch={() => onPrefetch("historico")}
              />
              <SideButton
                compact
                active={page === "gastos"}
                icon={<Wallet size={15} />}
                label="Gastos"
                onClick={() => onNavigate("gastos")}
                onPrefetch={() => onPrefetch("gastos")}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <SideButton
          active={page === "relatorios"}
          icon={<TrendingUp size={16} />}
          label="Relatórios"
          onClick={() => onNavigate("relatorios")}
          onPrefetch={() => onPrefetch("relatorios")}
        />
        <SideButton
          active={page === "config"}
          icon={<Settings size={16} />}
          label="Configurações"
          onClick={() => onNavigate("config")}
          onPrefetch={() => onPrefetch("config")}
        />
      </nav>
    </aside>
  );
}
