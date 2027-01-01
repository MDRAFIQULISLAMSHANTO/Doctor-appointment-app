/** Changes the address without asking the server for the page, so it works without internet. */
export function goTo(url: string, replace = false) {
  if (replace) window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}
