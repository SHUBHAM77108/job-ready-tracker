// What the user did in a task: a note, resources / websites and image links. Stored on the task as task.work.

// Returns a safe http(s) address, "" for an empty field, or null when it is not a valid web address.
export function cleanUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (!/^https?:\/\//i.test(value)) {
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null;   // javascript:, data:, file: ... are never allowed
  }
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".") || url.hostname === "localhost" ? url.href : null;
  } catch { return null; }
}

export const workItemCount = (task) => {
  const w = task?.work;
  return w ? (w.note?.trim() ? 1 : 0) + (w.links?.length || 0) + (w.images?.length || 0) : 0;
};
export const hasWork = (task) => workItemCount(task) > 0;
export const emptyWork = () => ({ note: "", links: [], images: [] });
