import { lazy, Suspense, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AppSidebar } from "./components/layout/AppSidebar";
import { AuroraBackground } from "./components/ui/aurora-background";
import { PageSkeleton } from "./components/ui/PageSkeleton";
import type { PageKey } from "./types/page";

const loadDashboardPage = () => import("./pages/DashboardPage");
const loadNovaEntregaPage = () => import("./pages/NovaEntregaPage");
const loadHistoricoPage = () => import("./pages/HistoricoPage");
const loadGastosPage = () => import("./pages/GastosPage");
const loadRelatoriosPage = () => import("./pages/RelatoriosPage");
const loadConfigPage = () => import("./pages/ConfigPage");

const pageLoaders: Record<PageKey, () => Promise<unknown>> = {
  dashboard: loadDashboardPage,
  nova: loadNovaEntregaPage,
  historico: loadHistoricoPage,
  gastos: loadGastosPage,
  relatorios: loadRelatoriosPage,
  config: loadConfigPage,
};

const DashboardPage = lazy(() =>
  loadDashboardPage().then((m) => ({ default: m.DashboardPage })),
);
const NovaEntregaPage = lazy(() =>
  loadNovaEntregaPage().then((m) => ({ default: m.NovaEntregaPage })),
);
const HistoricoPage = lazy(() =>
  loadHistoricoPage().then((m) => ({ default: m.HistoricoPage })),
);
const GastosPage = lazy(() =>
  loadGastosPage().then((m) => ({ default: m.GastosPage })),
);
const RelatoriosPage = lazy(() =>
  loadRelatoriosPage().then((m) => ({ default: m.RelatoriosPage })),
);
const ConfigPage = lazy(() =>
  loadConfigPage().then((m) => ({ default: m.ConfigPage })),
);

export function App() {
  const [page, setPage] = useState<PageKey>("dashboard");

  const prefetchPage = (target: PageKey) => {
    void pageLoaders[target]();
  };

  const content = useMemo(() => {
    if (page === "nova") return <NovaEntregaPage />;
    if (page === "historico") return <HistoricoPage />;
    if (page === "gastos") return <GastosPage />;
    if (page === "relatorios") return <RelatoriosPage />;
    if (page === "config") return <ConfigPage />;
    return <DashboardPage onNavigate={setPage} />;
  }, [page]);

  return (
    <AuroraBackground
      className="h-screen items-stretch justify-start overflow-hidden bg-[#0f111a] text-zinc-100"
      showRadialGradient
    >
      <div className="relative z-10 mx-auto grid h-full w-full max-w-[1400px] grid-cols-1 items-start gap-4 overflow-hidden p-4 lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
        <AppSidebar
          page={page}
          onNavigate={setPage}
          onPrefetch={prefetchPage}
        />

        <main className="h-full min-h-0 overflow-y-auto pr-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="min-h-full"
            >
              <Suspense fallback={<PageSkeleton />}>{content}</Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </AuroraBackground>
  );
}
