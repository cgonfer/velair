const separateAction = [
  "button", "a[href]", "input", "select", "textarea", "summary", "label",
  '[role="button"]', '[role="link"]', '[contenteditable]:not([contenteditable="false"])',
  ".inline-help-wrapper",
].join(",");

/** Make row gaps select through the existing button, retaining its guards. */
export function handleLibraryItemClick(event: Event): void {
  const row = event.currentTarget;
  if (!(row instanceof HTMLElement) || event.defaultPrevented) return;
  for (const target of event.composedPath()) {
    if (target === row) break;
    if (target instanceof Element && target.matches(separateAction)) return;
  }
  const main = [...row.children].find((child): child is HTMLButtonElement =>
    child instanceof HTMLButtonElement && child.classList.contains("template-item-main"));
  if (main && !main.disabled) main.click();
}
