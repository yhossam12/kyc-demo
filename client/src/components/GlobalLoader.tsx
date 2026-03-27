import { useLoading } from "@/context/LoadingContext";
export function GlobalLoader() {
  const { isLoading, loadingMessage } = useLoading();

  if (!isLoading) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4">
        <img 
          src="/assets/loader.svg" 
          alt="Loading..." 
          className="h-24 w-24"
        />
        {loadingMessage && (
          <p className="text-lg font-medium text-foreground animate-pulse">{loadingMessage}</p>
        )}
      </div>
    </div>
  );
}