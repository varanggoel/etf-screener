'use client';

interface ChartErrorProps {
  message: string;
  onRetry?: () => void;
}

export function ChartError({ message, onRetry }: ChartErrorProps) {
  return (
    <div className="w-full h-[500px] flex flex-col items-center justify-center rounded-lg bg-gray-900/50 border border-gray-800">
      <p className="text-gray-400 mb-3">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="text-sm text-blue-400 hover:text-blue-300 underline"
        >
          Retry
        </button>
      )}
    </div>
  );
}
