import { useEffect, useRef } from 'preact/hooks';
import { onChange } from './context';

/** Load again when another tab changes the register, or when someone comes back to this one. */
export function useRefresh(load: () => void): void {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    const refresh = () => latest.current();
    const onShow = () => { if (document.visibilityState === 'visible') refresh(); };
    const stop = onChange(refresh);
    document.addEventListener('visibilitychange', onShow);
    return () => { stop(); document.removeEventListener('visibilitychange', onShow); };
  }, []);
}
