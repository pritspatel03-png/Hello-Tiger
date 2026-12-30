import { useReducedMotion } from 'react-native-reanimated';

// eslint-disable-next-line react-hooks/rules-of-hooks -- not a real hook: a value fixed when the app starts
const calm = useReducedMotion();
/** Wrap every `entering`, `exiting` and `layout`. With Reduce Motion on, Reanimated can leave the thing invisible, so it gets no animation at all. */
export const enter = <T,>(animation: T) => (calm ? undefined : animation);
