export function CounsellorAvatar({ name, hue, size = 48 }: { name: string; hue: number; size?: number }) {
  return <span className="grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: `hsl(${hue} 40% 45%)`, fontSize: size * 0.36 }} aria-hidden>{name.split(" ").map((w) => w[0]).join("")}</span>;
}
