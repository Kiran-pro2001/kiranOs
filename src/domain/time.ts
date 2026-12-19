// Execution instants are integer Unix seconds. All civil inputs are IST.
export const clock = () => Math.floor(Date.now() / 1000);
export const local = (s: number) =>
  new Date((s + 19800) * 1000).toISOString().slice(0, 16);
export const date = (s: number) => local(s).slice(0, 10);
export const parse = (v: string) => Date.parse(v + "+05:30") / 1000;
export const time = (s: number) => local(s).slice(11);
export function duration(m: number) {
  const n = Math.round(m);
  return n < 60
    ? n + "m"
    : Math.floor(n / 60) + "h" + (n % 60 ? " " + (n % 60) + "m" : "");
}
export function digits(seconds: number) {
  const n = Math.abs(seconds);
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .slice(n >= 3600 ? 0 : 1)
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
