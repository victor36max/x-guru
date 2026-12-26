export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === "undefined") {
    return false;
  }
  const clipboard: Clipboard | null | undefined = navigator.clipboard;
  if (clipboard === undefined || clipboard === null || typeof clipboard.writeText !== "function") {
    return false;
  }
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
