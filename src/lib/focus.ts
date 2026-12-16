/**
 * After a row is deleted, the button that opened its dialog is gone, so the browser drops focus to <body> and a keyboard or
 * screen-reader user loses their place. Move it to the list heading (or the page title when the list is now empty).
 *
 * Why a delay: the dialog hands focus back to its trigger while it closes, and that happens after our state update. Running
 * earlier gets overwritten. Only act when focus really ended up on <body>, so we never steal it from something the user moved to.
 */
export function focusListHeadingAfterDelete() {
  window.setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const heading = document.querySelector<HTMLElement>("[data-list-heading]") ?? document.querySelector<HTMLElement>("main h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, 350);
}
