// Shown while a page's code is downloading.
export default function PageLoading() {
  return (
    <div className="appear-late flex min-h-[60vh] items-center justify-center" role="status" aria-label="Loading">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent opacity-40" />
    </div>
  );
}
