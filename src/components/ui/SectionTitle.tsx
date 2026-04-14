type SectionTitleProps = {
  title: string;
};

export function SectionTitle({ title }: SectionTitleProps) {
  return (
    <h2 className="mb-4 text-xl font-semibold tracking-tight text-zinc-100">
      {title}
    </h2>
  );
}
