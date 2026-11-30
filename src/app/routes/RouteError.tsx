// Fallback screen for when a route throws while loading or rendering.
import { isRouteErrorResponse, useRouteError } from "react-router";
import { ErrorState } from "@/components/common/States";

// Shown by the router in place of a broken screen. Reloading is the simplest way back.
export function RouteError() {
  const error = useRouteError();
  // The router can throw a response (like a 404) or a plain error; turn either into one line of text.
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "Unknown error";
  return (
    <div className="p-6">
      <ErrorState title="This screen failed to load" detail={message} onRetry={() => location.reload()} />
    </div>
  );
}
