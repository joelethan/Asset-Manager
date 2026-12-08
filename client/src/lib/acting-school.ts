/** The school the app is currently working in; sent as X-School-Id on every API request. */
const KEY = "acting_school_id";

export function setActingSchoolId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(KEY, id);
  else localStorage.removeItem(KEY);
}

export function actingSchoolHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const id = localStorage.getItem(KEY);
  return id ? { "X-School-Id": id } : {};
}
