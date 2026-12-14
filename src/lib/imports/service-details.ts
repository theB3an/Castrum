export type ServiceDetails = {
  serviceName: string | null;
  product: string | null;
  version: string | null;
  banner: string | null;
};

export function knownValue(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return !trimmed || /^(unknown|general|unassigned|n\/a|\?)$/i.test(trimmed) ? null : trimmed;
}

// The preferred source wins conflicts, but missing fields can come from either
// report. Never attach one product's version to a different product.
export function mergeServiceDetails(preferred: ServiceDetails, fallback?: ServiceDetails): ServiceDetails {
  const product = knownValue(preferred.product);
  const otherProduct = knownValue(fallback?.product);
  const conflict = product && otherProduct && product.toLowerCase() !== otherProduct.toLowerCase();
  return {
    serviceName: knownValue(preferred.serviceName) ?? knownValue(fallback?.serviceName),
    product: product ?? otherProduct,
    version: knownValue(preferred.version) ?? (conflict ? null : knownValue(fallback?.version)),
    banner: knownValue(preferred.banner) ?? knownValue(fallback?.banner),
  };
}
