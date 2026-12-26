// Node 25+ has its own localStorage global, which hides the jsdom one in tests that use jsdom.
if (globalThis.jsdom) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: globalThis.jsdom.window.localStorage,
    configurable: true,
    writable: true,
  })
}
