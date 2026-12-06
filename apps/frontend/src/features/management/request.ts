import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import api from '../../services/api';
export function errorText(error: unknown) {
  if (isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(', ');
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : 'Không thực hiện được. Vui lòng thử lại.';
}
export function useApi<T>(path: string | null) {
  const [revision, setRevision] = useState(0);
  const key = path + ':' + revision;
  const [state, setState] = useState<{ key: string; data: T | null; error: string }>({ key: '', data: null, error: '' });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api.get<T>(path, { signal: controller.signal })
      .then(({ data }) => setState({ key, data, error: '' }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ key, data: null, error: errorText(error) });
      });
    return () => controller.abort();
  }, [path, key]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : '',
    loading: !!path && state.key !== key, refresh: () => setRevision((value) => value + 1) };
}
