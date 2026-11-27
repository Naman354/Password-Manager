/**
 * MV3 service worker shell (M1).
 * Privileged vault crypto, unlock state, and exact-origin autofill live here starting in M6.
 */
chrome.runtime.onInstalled.addListener(() => {
  // Intentionally minimal lifecycle hook in M1.
});
