import { Component, type ReactNode } from 'react';
import { hintClass } from './fieldClasses';

/**
 * Keeps a lazy part of the Plan page that failed to load, or to draw, from
 * taking the page and the typed values with it. There is no retry: React keeps
 * the failed import, and reloading would clear the form.
 */
export default class ChunkBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="alert" className={`py-10 text-center ${hintClass}`}>
        The {this.props.name} could not be shown. The form still works.
      </p>
    );
  }
}
