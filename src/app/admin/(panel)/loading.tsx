/**
 * Shown the instant an admin link is tapped, while the next page's data is on
 * its way. On a slow connection this is the difference between "it heard me"
 * and "is it broken?". It fades in after a beat, so on a fast connection it
 * never flashes.
 */
export default function AdminLoading() {
  return (
    <div className="admin-skeleton flex flex-col gap-8" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="flex flex-col gap-3">
        <div className="sk h-10 w-56 max-w-[70%]" />
        <div className="sk h-4 w-80 max-w-[90%]" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sk h-24" style={{ animationDelay: `${i * 70}ms` }} />
        ))}
      </div>
      <div className="flex flex-col border-t border-line">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center justify-between gap-4 border-b border-line py-5">
            <div className="flex flex-1 flex-col gap-2">
              <div className="sk h-4" style={{ width: `${46 - i * 5}%`, animationDelay: `${i * 70}ms` }} />
              <div className="sk h-3" style={{ width: `${30 - i * 3}%`, animationDelay: `${i * 70}ms` }} />
            </div>
            <div className="sk h-6 w-20" style={{ animationDelay: `${i * 70}ms` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
