export default function PlanLoading() {
  return (
    <main id="main" className="px-4 py-6 md:px-10 md:py-10">
      <div className="h-8 w-24 rounded-md bg-secondary" />
      <div className="mx-auto mt-10 max-w-[816px]">
        <div className="min-h-[70vh] rounded-md border border-rule bg-surface p-10">
          <div className="h-4 w-32 rounded-md bg-secondary" />
          <div className="mt-8 h-8 w-48 rounded-md bg-secondary" />
          <div className="mt-6 space-y-3">
            <div className="h-4 w-full rounded-md bg-secondary" />
            <div className="h-4 w-5/6 rounded-md bg-secondary" />
            <div className="h-4 w-2/3 rounded-md bg-secondary" />
          </div>
        </div>
      </div>
    </main>
  );
}
