import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { attemptChunkReload, isChunkLoadError } from "@/lib/chunkRecovery";
import { reportError } from "@/lib/errorReporter";

type Props = { children: ReactNode };
type State = { error: Error | null };

class RouteErrorBoundaryInner extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error)) attemptChunkReload();
    void reportError(
      error.message,
      { stack: error.stack, componentStack: info.componentStack },
      "route",
    );
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const staleDeployment = isChunkLoadError(error);
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12 text-foreground">
        <section className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center shadow-sm">
          <TriangleAlert className="mx-auto mb-5 h-9 w-9 text-primary" aria-hidden="true" />
          <h1 className="font-display text-2xl font-semibold">
            {staleDeployment ? "A new version is ready" : "This page couldn’t load"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {staleDeployment
              ? "This tab was opened before the latest update. Refresh to load the newest version."
              : "Refresh the page to try again. Your saved work is not changed by refreshing."}
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" />
            Refresh page
          </Button>
        </section>
      </main>
    );
  }
}

/** A fresh boundary per route lets successful navigation recover without remounting providers. */
export function RouteErrorBoundary({ children }: Props) {
  const location = useLocation();
  return <RouteErrorBoundaryInner key={location.pathname}>{children}</RouteErrorBoundaryInner>;
}
