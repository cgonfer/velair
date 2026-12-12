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

/** Move focus to the selected editor when its library and detail are stacked. */
export async function revealLibraryEditor(event: Event, rendered: Promise<unknown>): Promise<void> {
  const control = event.currentTarget;
  if (!(control instanceof HTMLElement)) return;
  const layout = control.closest(".template-library-layout, .preset-library-layout");
  if (!layout) return;

  await rendered;
  if (!layout.isConnected) return;

  const list = layout.querySelector<HTMLElement>(":scope > .template-list-wrap");
  const editor = layout.querySelector<HTMLElement>(":scope > .template-detail");
  if (!list?.offsetWidth || !editor?.offsetWidth) return;
  if (editor.getBoundingClientRect().top < list.getBoundingClientRect().bottom) return;

  editor.focus({ preventScroll: true });
  editor.scrollIntoView({ behavior: "instant", block: "start", inline: "nearest" });
}
