import { Room } from "./room";

export const metadata = { title: "Interview" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Room id={(await params).id} />;
}
