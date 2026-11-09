// src/hooks/useApi.js
// ─────────────────────────────────────────────────────────
//  Wraps any async API call with loading + error state.
//
//  Usage:
//    const { data, loading, error, execute } = useApi(electionsApi.list);
//    useEffect(() => { execute(); }, []);
//
//  Or with args:
//    const { execute } = useApi(electionsApi.create);
//    await execute({ title: 'Election 1', ... });
// ─────────────────────────────────────────────────────────
import { useState, useCallback } from 'react';

export function useApi(apiFn) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);

  const execute = useCallback(async (...args) => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFn(...args);
      setData(result);
      return result;          // caller can also await the return value
    } catch (err) {
      setError(err.message);
      throw err;              // re-throw so caller's catch works too
    } finally {
      setLoading(false);
    }
  }, [apiFn]);

  return { data, loading, error, execute, setData };
}
