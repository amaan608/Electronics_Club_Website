// Shown instantly when a link is clicked, while the next page loads from the server.
// Prefetched with the layout, so navigation never waits on a blank screen.
export default function Loading() {
  return (
    <div className="wrap route-loading" role="status" aria-live="polite">
      <span className="route-loading-dot" aria-hidden="true" />
      Loading
      <span className="route-loading-cursor" aria-hidden="true">_</span>
    </div>
  );
}
