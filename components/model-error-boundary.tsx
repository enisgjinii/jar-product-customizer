"use client";

import React, { Component, type ReactNode } from "react";

import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
  onRetry?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  retryCount: number;
  isRetrying: boolean;
}

/**
 * Error Boundary specifically designed for 3D model loading errors
 * Provides retry functionality with exponential backoff
 */
export class ModelErrorBoundary extends Component<Props, State> {
  private maxAutoRetries = 3;
  private retryTimeoutId: NodeJS.Timeout | null = null;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      retryCount: 0,
      isRetrying: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error("[ModelErrorBoundary] Caught error:", error, errorInfo);
    this.props.onError?.(error, errorInfo);

    // Auto-retry for network errors
    if (
      this.shouldAutoRetry(error) &&
      this.state.retryCount < this.maxAutoRetries
    ) {
      this.scheduleAutoRetry();
    }
  }

  componentWillUnmount(): void {
    if (this.retryTimeoutId) {
      clearTimeout(this.retryTimeoutId);
    }
  }

  private shouldAutoRetry(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes("network") ||
      message.includes("timeout") ||
      message.includes("fetch") ||
      message.includes("failed to load")
    );
  }

  private scheduleAutoRetry(): void {
    const delay = Math.pow(2, this.state.retryCount) * 1000; // Exponential backoff
    this.setState({ isRetrying: true });

    this.retryTimeoutId = setTimeout(() => {
      this.retry();
    }, delay);
  }

  private retry = (): void => {
    if (this.retryTimeoutId) {
      clearTimeout(this.retryTimeoutId);
    }

    this.setState((prevState) => ({
      hasError: false,
      error: null,
      retryCount: prevState.retryCount + 1,
      isRetrying: false,
    }));

    this.props.onRetry?.();
  };

  private resetAndRetry = (): void => {
    this.setState({ retryCount: 0 }, this.retry);
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <ModelLoadError
          error={this.state.error}
          retryCount={this.state.retryCount}
          isRetrying={this.state.isRetrying}
          onRetry={this.retry}
          onReset={this.resetAndRetry}
        />
      );
    }

    return this.props.children;
  }
}

/**
 * Error UI component for model loading failures
 */
interface ModelLoadErrorProps {
  error: Error | null;
  retryCount: number;
  isRetrying: boolean;
  onRetry: () => void;
  onReset: () => void;
}

function ModelLoadError({
  error,
  retryCount,
  isRetrying,
  onRetry,
  onReset,
}: ModelLoadErrorProps) {
  const getErrorMessage = (): string => {
    if (!error) return "An unexpected error occurred";

    const message = error.message.toLowerCase();
    if (message.includes("timeout")) {
      return "Loading took too long. Check your connection.";
    }
    if (message.includes("network") || message.includes("fetch")) {
      return "Network error. Please check your connection.";
    }
    if (message.includes("404") || message.includes("not found")) {
      return "Model not found. Please try a different model.";
    }
    if (message.includes("webgl") || message.includes("context")) {
      return "Graphics error. Your browser may not support 3D.";
    }
    return "Failed to load 3D model";
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-white p-8">
      <div className="flex flex-col items-center gap-4 text-center">
        {isRetrying ? (
          <>
            <div className="rounded-full bg-blue-50 p-4">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">
                Retrying... (Attempt {retryCount + 1})
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Please wait while we try again
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-full bg-amber-50 p-4">
              <AlertTriangle className="h-8 w-8 text-amber-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">
                {getErrorMessage()}
              </p>
              {retryCount > 0 && (
                <p className="mt-1 text-xs text-gray-500">
                  Failed after {retryCount} attempt{retryCount > 1 ? "s" : ""}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                onClick={onRetry}
                size="sm"
                className="gap-2"
                variant="default"
              >
                <RefreshCw className="h-4 w-4" />
                Retry
              </Button>
              {retryCount >= 3 && (
                <Button
                  onClick={onReset}
                  size="sm"
                  variant="outline"
                  className="gap-2"
                >
                  Reset & Try Again
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Loading skeleton for 3D model
 */
export function ModelLoadingSkeleton({
  progress,
  message = "Loading 3D Model",
}: {
  progress?: number;
  message?: string;
}) {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-gray-50 to-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.03),transparent_60%)]" />
      <div className="relative flex flex-col items-center gap-4">
        <div className="relative">
          {/* Animated rings */}
          <div className="absolute inset-0 animate-ping rounded-full border-2 border-gray-200 opacity-20" />
          <div
            className="absolute inset-0 animate-pulse rounded-full border-2 border-gray-300"
            style={{ animationDelay: "0.5s" }}
          />

          {/* Loading spinner */}
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-[var(--surface-shadow-md)]">
            <Loader2 className="h-8 w-8 animate-spin text-gray-600" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <span className="text-sm font-medium text-gray-700">{message}</span>

          {progress !== undefined && (
            <div className="w-40">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, progress)}%` }}
                />
              </div>
              <p className="mt-1 text-center text-xs text-gray-500">
                {progress}%
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ModelErrorBoundary;
