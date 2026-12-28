import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { call, type Cause, type Draft, EMOTIONS } from "./api";

interface Causes { list: Cause[]; name: (key: string) => string; add: (name: string) => Promise<Cause> }
const Context = createContext<Causes>({ list: [], name: (key) => key, add: () => Promise.reject() });
export const useCauses = () => useContext(Context);

/** Keeps the list of causes, including ones added on another device. */
export function CausesProvider({ ownCauses, onError, children }: { ownCauses: number | undefined; onError: (e: unknown) => void; children: ReactNode }) {
  const [list, setList] = useState<Cause[]>([]);
  const load = useCallback(() => call<Cause[]>("/causes").then(setList, onError), [onError]);
  useEffect(() => { if (ownCauses !== undefined) void load(); }, [load, ownCauses]);
  const value = useMemo<Causes>(() => ({
    list,
    name: (key) => list.find((cause) => cause.key === key)?.name ?? key,
    add: async (name) => {
      const cause = await call<Cause>("/causes", { name });
      await load();
      return cause;
    },
  }), [list, load]);
  return <Context value={value}>{children}</Context>;
}

/** "Person, with doorbell. Alert, excited" */
export function useDescribe() {
  const { name } = useCauses();
  return ({ cause, extras, emotions }: Pick<Draft, "cause" | "extras" | "emotions">) => {
    const why = [name(cause), ...extras.map((extra) => name(extra).toLowerCase())].join(", with ");
    const felt = emotions.map((emotion, i) => (i ? EMOTIONS[emotion].toLowerCase() : EMOTIONS[emotion])).join(", ");
    return felt === EMOTIONS.cant_tell ? `${why}. Emotion unclear` : felt ? `${why}. ${felt}` : why;
  };
}
