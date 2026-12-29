import { Spinner } from "@/components/ui/Spinner";

interface LoadingStateProps {
  message?: string;
}

const LoadingState = ({ message = "Loading..." }: LoadingStateProps) => {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-2">
      <Spinner size="lg" />
      <p className="text-muted text-lg font-medium">{message}</p>
    </main>
  );
};

export default LoadingState;
