/**
 * First stop for the keyboard on every page: jumps past the menu to the page's <main id="main">.
 * Invisible until it has focus.
 */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:inline-flex focus:h-11 focus:items-center focus:rounded-full focus:bg-ink focus:px-5 focus:text-[15px] focus:font-semibold focus:text-white"
    >
      ข้ามไปที่เนื้อหา
    </a>
  );
}

/** props for the <main> a SkipLink lands on: focusable by script, and it draws no ring of its own */
export const MAIN_TARGET = { id: "main", tabIndex: -1, style: { outline: "none", boxShadow: "none" } } as const;
