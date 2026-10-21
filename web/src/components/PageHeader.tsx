export function PageHeader({ title, lead, children }: { title: string; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="container-site pb-12 pt-14 sm:pt-20">
      <h1 className="max-w-3xl text-5xl font-extrabold sm:text-6xl">{title}</h1>
      {lead && <p className="mt-5 max-w-[60ch] text-lg text-muted">{lead}</p>}
      {children && <div className="mt-8">{children}</div>}
    </section>
  );
}
