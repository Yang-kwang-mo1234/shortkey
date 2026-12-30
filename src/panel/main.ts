// Temporary: only a search field, until the panel UI exists.
const search = document.querySelector<HTMLInputElement>("#search")!;
window.addEventListener("focus", () => search.focus());
