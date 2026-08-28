export default function GuestsLoading() {
  return (
    <main id="main" className="px-4 py-6 md:px-10 md:py-10">
      <div className="h-8 w-40 rounded-md bg-secondary" />
      <div className="mt-8 space-y-0 border-t border-rule">
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="flex h-12 items-center justify-between border-b border-rule"
          >
            <div className="h-4 w-40 rounded-md bg-secondary" />
            <div className="h-4 w-16 rounded-md bg-secondary" />
          </div>
        ))}
      </div>
    </main>
  );
}
