export function wrapUntrusted(data: unknown) {
  return JSON.stringify({ untrusted_data: data });
}
