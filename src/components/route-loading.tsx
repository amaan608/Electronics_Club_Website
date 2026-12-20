// "Loading_" screen shown instantly when a link is clicked, while the next page loads from the server.
// Used only by public pages that never redirect or show "not found": a loading screen makes a page
// stream, and a streamed page always answers 200, so redirects and 404s would lose their real status.
export function RouteLoading() {
  return (
    <div className="wrap route-loading" role="status" aria-live="polite">
      <span className="route-loading-dot" aria-hidden="true" />
      Loading
      <span className="route-loading-cursor" aria-hidden="true">_</span>
    </div>
  );
}
