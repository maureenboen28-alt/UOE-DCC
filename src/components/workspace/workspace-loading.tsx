export function WorkspaceLoading({ label = 'Loading workspace' }: { label?: string }) {
  return <div aria-label={label} aria-busy="true" className="animate-pulse space-y-5" role="status">
    <div className="h-8 w-64 rounded-lg bg-slate-200" />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl border border-slate-200 bg-white" />)}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
      <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
    </div>
  </div>
}
