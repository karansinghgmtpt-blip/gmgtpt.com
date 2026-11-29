import React, { Component, Suspense, lazy, type ComponentType, type ReactNode } from 'react';

interface Lazy3DErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface Lazy3DErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catches WebGL / async chunk load failures so the page gracefully keeps
 * rendering the lightweight 2D SVG fallback without breaking the UI.
 */
class Lazy3DErrorBoundary extends Component<
  Lazy3DErrorBoundaryProps,
  Lazy3DErrorBoundaryState
> {
  constructor(props: Lazy3DErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): Lazy3DErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    if (import.meta.env.DEV) {
      console.warn('[Lazy3DSceneWrapper] Falling back to 2D SVG view:', error);
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Helper to create a code-split React.lazy 3D component from a named export.
 * Keep 2D fallbacks in separate non-Three.js files so Vite isolates WebGL chunks cleanly.
 */
export function createLazy3DComponent<TProps extends object>(
  importer: () => Promise<ComponentType<TProps>>
) {
  return lazy(async () => {
    const Loaded = await importer();
    return { default: Loaded };
  });
}

export interface Lazy3DSceneWrapperProps {
  /** Lightweight interactive 2D SVG fallback shown while Three.js/R3F assets load or on failure */
  fallback: ReactNode;
  /** Lazy-loaded 3D component */
  children: ReactNode;
}

/**
 * Reusable React.lazy + Suspense + ErrorBoundary wrapper for 3D Three.js / R3F scenes.
 * Ensures pages stay interactive via a lightweight 2D SVG fallback while 3D chunks load.
 */
export function Lazy3DSceneWrapper({ fallback, children }: Lazy3DSceneWrapperProps) {
  return (
    <Lazy3DErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </Lazy3DErrorBoundary>
  );
}
