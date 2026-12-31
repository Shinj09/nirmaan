// The shape of what is coming, shown while it loads. It only appears when loading takes a moment (.appear-late).
const Bar = ({ className = "" }) => <span className={"block animate-pulse rounded-full bg-sage-200 " + className} />;

function Rows({ rows }) {
  return Array.from({ length: rows }, (_, i) => (
    <div key={i} className="flex items-center gap-4 rounded-2xl border border-sage-200 bg-white p-5">
      <Bar className="h-10 w-10 shrink-0" />
      <div className="flex-1 space-y-2.5">
        <Bar className={"h-3.5 " + ["w-2/5", "w-1/2", "w-1/3"][i % 3]} />
        <Bar className={"h-3 " + ["w-3/4", "w-2/3", "w-4/5"][i % 3]} />
      </div>
    </div>
  ));
}

/** @param {{ rows?: number, className?: string }} props */
export function ListSkeleton({ rows = 3, className = "" }) {
  return (
    <div role="status" className={"appear-late space-y-3 " + className}>
      <span className="sr-only">Loading...</span>
      <Rows rows={rows} />
    </div>
  );
}

/** A whole page: its name, a line of text and a few rows. */
export function PageSkeleton() {
  return (
    <div role="status" className="appear-late mx-auto max-w-4xl space-y-6 px-4 py-5 sm:p-6">
      <span className="sr-only">Loading...</span>
      <div className="space-y-3 py-1">
        <Bar className="h-7 w-44" />
        <Bar className="h-3.5 w-72 max-w-full" />
      </div>
      <Bar className="h-12 w-64 max-w-full" />
      <div className="space-y-3"><Rows rows={4} /></div>
    </div>
  );
}
