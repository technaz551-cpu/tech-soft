import { api } from "@/lib/api";

/** Update a list cache entry when that query slice is already loaded. */
export function updateListCache(dispatch, endpointName, arg, update) {
  dispatch(
    api.util.updateQueryData(endpointName, arg, (draft) => {
      if (!draft) return;
      update(draft);
    }),
  );
}

export function upsertById(draft, item) {
  const index = draft.findIndex((row) => row.id === item.id);
  if (index >= 0) draft[index] = item;
  else draft.unshift(item);
}

export function removeById(draft, id) {
  const index = draft.findIndex((row) => row.id === id);
  if (index >= 0) draft.splice(index, 1);
}

export function sortByFullName(draft) {
  draft.sort((left, right) => String(left.fullName).localeCompare(String(right.fullName)));
}

/** Income is cached for the dashboard (no arg) and per-month pages. */
export function patchIncomeCaches(dispatch, monthKey, update) {
  updateListCache(dispatch, "getIncome", undefined, update);
  if (monthKey) {
    updateListCache(dispatch, "getIncome", monthKey, update);
  }
}