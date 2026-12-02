export const money = (minor: number, currency = "NPR") => `${currency} ${(minor / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const date = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
