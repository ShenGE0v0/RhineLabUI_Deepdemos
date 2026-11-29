/** Public resources work at the origin root and at a static-hosting subpath. */
declare const __RHINE_MODELS__: Record<string, string>;
export const assetUrl = (path: string) => {
  const key = path.replace(/^\//, "");
  const versioned = __RHINE_MODELS__[key] ?? key;
  return `${import.meta.env.BASE_URL}${versioned}`;
};
