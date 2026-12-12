/** Verify complete resource rows, including the actions predating ordering. */
import { expect } from "@playwright/test";

export async function assertLibraryGeometry(card, library, viewportWidth, expectedCount = 3) {
  const controls = card.locator(`.library-order-controls[data-library="${library}"]`);
  await expect(controls).toHaveCount(expectedCount);
  const rows = await controls.evaluateAll(nodes => nodes.map(control => {
    const row = control.closest(".library-order-item") ?? control.closest(".template-item");
    if (!row) throw new Error("Ordering controls must belong to a resource row");
    const bounds = element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height,
        visible: style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0 };
    };
    const style = getComputedStyle(row);
    const pixels = value => parseFloat(value) || 0;
    return { id: control.dataset.orderId, ...bounds(row),
      coarsePointer: matchMedia("(any-pointer: coarse)").matches,
      orderColumnWidth: pixels(style.gridTemplateColumns.split(/\s+/)[0]),
      columnGap: pixels(style.columnGap),
      verticalInsets: pixels(style.paddingTop) + pixels(style.paddingBottom) + pixels(style.borderTopWidth) + pixels(style.borderBottomWidth),
      tallestChild: Math.max(...[...row.children].map(child => {
        const childStyle = getComputedStyle(child);
        return child.getBoundingClientRect().height + pixels(childStyle.marginTop) + pixels(childStyle.marginBottom);
      })),
      leadingIcon: row.querySelector(".library-item-leading-icon") ? bounds(row.querySelector(".library-item-leading-icon")) : null,
      orderControls: bounds(control),
      main: row.querySelector(".template-item-main") ? bounds(row.querySelector(".template-item-main")) : null,
      buttons: [...row.querySelectorAll("button")].map(button => ({
        label: button.getAttribute("aria-label") ?? button.getAttribute("title") ?? button.className,
        ordering: control.contains(button), ...bounds(button),
        glyph: button.querySelector("ha-icon") ? bounds(button.querySelector("ha-icon")) : null,
      })),
      headings: [...row.querySelectorAll(".template-item-main strong")].map(heading => bounds(heading)),
    };
  }));
  for (const row of rows) {
    expect(row.height, `${library}/${row.id} row fits its content without surplus height`).toBeLessThanOrEqual(row.verticalInsets + row.tallestChild + 1);
    expect(row.orderControls.width, `${library}/${row.id} shared 28px ordering column`).toBeCloseTo(28, 1);
    expect(row.orderColumnWidth, `${library}/${row.id} row reserves the shared ordering column`).toBeCloseTo(28, 1);
    expect(row.columnGap, `${library}/${row.id} shared ordering column gap`).toBeCloseTo(8, 1);
    const arrows = row.buttons.filter(button => button.ordering);
    const centreY = rect => (rect.top + rect.bottom) / 2;
    const arrowDistance = centreY(arrows[1].glyph) - centreY(arrows[0].glyph);
    expect(arrowDistance, `${library}/${row.id} visually grouped arrow glyphs`).toBeGreaterThanOrEqual(24);
    expect(arrowDistance, `${library}/${row.id} visually grouped arrow glyphs`).toBeLessThanOrEqual(30);
    expect(row.left, `${library}/${row.id} row left at ${viewportWidth}px`).toBeGreaterThanOrEqual(-1);
    expect(row.right, `${library}/${row.id} row right at ${viewportWidth}px`).toBeLessThanOrEqual(viewportWidth + 1);
    if (row.leadingIcon) {
      expect(centreY(arrows[0].glyph) - centreY(row.leadingIcon), `${library}/${row.id} arrows relate more closely to each other than to the identity icon`).toBeGreaterThan(arrowDistance);
      expect(row.orderControls.top, `${library}/${row.id} arrows below identity icon`).toBeGreaterThanOrEqual(row.leadingIcon.bottom - 1);
      expect(Math.abs((row.leadingIcon.left + row.leadingIcon.right - row.orderControls.left - row.orderControls.right) / 2), `${library}/${row.id} shared icon/arrow centre`).toBeLessThanOrEqual(1);
      if (row.headings[0]) expect(Math.abs(row.headings[0].top - row.leadingIcon.top), `${library}/${row.id} name aligned with identity icon`).toBeLessThanOrEqual(6);
      if (row.main) expect(row.orderControls.right, `${library}/${row.id} ordering hit targets do not overlap selection`).toBeLessThanOrEqual(row.main.left + 1);
    }
    for (const button of row.buttons) {
      const label = `${library}/${row.id} ${button.label} at ${viewportWidth}px`;
      expect(button.visible, `${label} visible`).toBe(true);
      expect(button.width, `${label} has width`).toBeGreaterThan(0);
      expect(button.height, `${label} has height`).toBeGreaterThan(0);
      expect(button.left, `${label} inside row left`).toBeGreaterThanOrEqual(row.left - 1);
      expect(button.right, `${label} inside row right`).toBeLessThanOrEqual(row.right + 1);
      expect(button.top, `${label} inside row top`).toBeGreaterThanOrEqual(row.top - 1);
      expect(button.bottom, `${label} inside row bottom`).toBeLessThanOrEqual(row.bottom + 1);
      expect(button.left, `${label} inside viewport left`).toBeGreaterThanOrEqual(-1);
      expect(button.right, `${label} inside viewport right`).toBeLessThanOrEqual(viewportWidth + 1);
      if (button.ordering) {
        expect(button.width, `${label} 44px touch width`).toBeGreaterThanOrEqual(43.5);
        expect(Math.abs((button.left + button.right - row.orderControls.left - row.orderControls.right) / 2), `${label} centred in shared column`).toBeLessThanOrEqual(1);
        if (row.main) expect(button.right, `${label} hit target does not overlap selection`).toBeLessThanOrEqual(row.main.left + 1);
        expect(button.height, `${label} pointer-appropriate target height`).toBeGreaterThanOrEqual(row.coarsePointer ? 43.5 : 27.5);
        expect(button.glyph.top, `${label} glyph inside its own touch target`).toBeGreaterThanOrEqual(button.top);
        expect(button.glyph.bottom, `${label} glyph inside its own touch target`).toBeLessThanOrEqual(button.bottom);
      }
    }
    for (const heading of row.headings) {
      expect(heading.visible, `${library}/${row.id} heading visible`).toBe(true);
      expect(heading.width, `${library}/${row.id} heading has available width`).toBeGreaterThan(0);
      expect(heading.left).toBeGreaterThanOrEqual(row.left - 1);
      expect(heading.right).toBeLessThanOrEqual(row.right + 1);
    }
  }
  return rows;
}
