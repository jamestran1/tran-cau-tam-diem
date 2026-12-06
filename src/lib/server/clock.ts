/**
 * Reading the wall clock.
 *
 * Server Components must not read the clock during the build-time prerender,
 * only at request time — i.e. after `await connection()`. This helper is called
 * from request-time server code only; nothing in `src/app` or client
 * components should reach for it.
 */
export function nowMs(): number {
  return Date.now();
}
