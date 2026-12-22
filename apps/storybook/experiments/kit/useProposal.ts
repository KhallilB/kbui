import { useReducer } from "react";

export type Proposal<State> = State & { committed: boolean };

/** Any change after a commit returns the thing to "proposed"; nothing changes silently. */
export function useProposal<State extends object>(initial: State) {
  type Change = Partial<State> | "commit" | "touch";
  return useReducer(
    (state: Proposal<State>, change: Change): Proposal<State> => {
      if (change === "commit") return { ...state, committed: true };
      if (change === "touch") return { ...state, committed: false };
      const same = Object.entries(change).every(
        ([key, value]) => state[key as keyof State] === value,
      );
      return same ? state : { ...state, ...change, committed: false };
    },
    { ...initial, committed: false },
  );
}
