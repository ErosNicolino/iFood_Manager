import { motion } from "framer-motion";

type CardProps = {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
};

export function Card({ title, value, subtitle, icon }: CardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="glass-panel rounded-2xl p-5"
    >
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-zinc-400">{title}</p>
        <span className="text-zinc-300">{icon}</span>
      </div>
      <p className="text-3xl font-semibold tracking-tight text-zinc-100">
        {value}
      </p>
      {subtitle ? (
        <p className="mt-2 text-xs text-zinc-400">{subtitle}</p>
      ) : null}
    </motion.div>
  );
}
