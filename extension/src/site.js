/**
 * Runs on the library's own pages only. Tells the site which version is installed (Review
 * offers the download, or a newer one, from that), and sends anything that was waiting for
 * you to sign in.
 */
document.documentElement.dataset.libraryExtension = chrome.runtime.getManifest().version;

chrome.runtime
  .sendMessage({ type: 'flush' })
  .then((r) => r?.sent && document.dispatchEvent(new CustomEvent('library:captured')))
  .catch(() => {});
