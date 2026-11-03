import type { Consultancy } from "@/lib/mock-ai/consultancies";

export function ConsultancyLogo({ c, size = 44 }: { c: Consultancy; size?: number }) {
  return <span className="grid shrink-0 place-items-center rounded-[10px] font-bold text-white" style={{ width: size, height: size, background: `hsl(${c.hue} 45% 40%)`, fontSize: size * 0.34 }} aria-hidden>{c.name.split(" ").slice(0, 2).map((w) => w[0]).join("")}</span>;
}
