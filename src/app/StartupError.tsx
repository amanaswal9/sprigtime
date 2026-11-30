import { ErrorState } from "@/components/common/States";

// Shown if local storage cannot be opened at launch. No data is touched.
export function StartupError({ error }: { error: unknown }) {
  const detail = error instanceof Error ? error.message : String(error);
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-md">
        <ErrorState
          title="The app could not open its local storage"
          detail={`${detail}. Your data has not been changed. Close the app completely and open it again; if this keeps happening, free up some storage space.`}
          onRetry={() => location.reload()}
        />
      </div>
    </div>
  );
}
