import { useNavigation } from 'expo-router';
import { Component, lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';

type Load<P> = () => Promise<{ default: ComponentType<P> }>;
class Catch extends Component<{ children: ReactNode; broken: (again: () => void) => ReactNode; again: () => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? this.props.broken(() => { this.props.again(); this.setState({ bad: false }); }) : this.props.children; }
}

/** A heavy page that loads only when someone opens it. `warm()` starts early, for onPressIn.
 *  const Rope = lazyPage(() => import('../games/Rope'), <GameSkeleton />, (again) => <EmptyState state="error" on={{ retry: again }} />); */
export function lazyPage<P extends object>(load: Load<P>, waiting: ReactNode, broken: (again: () => void) => ReactNode) {
  let started: ReturnType<Load<P>> | null = null;
  const once = () => (started ??= load().catch((e) => { started = null; throw e; })); // a failed load can be tried again
  function Page(props: P) {
    const [Inner, set] = useState(() => lazy(once));
    return <Catch broken={broken} again={() => set(() => lazy(once))}><Suspense fallback={waiting}><Inner {...(props as any)} /></Suspense></Catch>;
  }
  return Object.assign(Page, { warm: () => void once().catch(() => {}) });
}

/** Waits for the page change to finish before drawing something heavy, so the animation never stutters. */
export function AfterMove({ children, waiting = null }: { children: ReactNode; waiting?: ReactNode }) {
  const [ready, set] = useState(false), nav = useNavigation();
  useEffect(() => {
    const go = () => set(true), off = nav.addListener('transitionEnd' as never, go), t = setTimeout(go, 500); // some page changes never say they ended
    return () => { off(); clearTimeout(t); };
  }, [nav]);
  return <>{ready ? children : waiting}</>;
}
