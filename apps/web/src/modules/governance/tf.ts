/** Adapts an i18next TFunction to the plain (key, options) => string signature used by withErrors(). */
export const tf =
  (t: unknown) =>
  (k: string, o?: Record<string, unknown>): string =>
    (t as (k: string, o?: Record<string, unknown>) => string)(k, o);
