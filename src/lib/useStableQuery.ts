import { useRef } from "react";
import { useQuery } from "convex/react";

/**
 * Wraps Convex's `useQuery` and retains the previous defined result while
 * query arguments (e.g. category filter) change, eliminating loading flicker.
 */
export const useStableQuery = ((query, ...args) => {
  const result = useQuery(query, ...args);
  const stored = useRef(result);

  if (result !== undefined) {
    stored.current = result;
  }

  return stored.current;
}) as typeof useQuery;
