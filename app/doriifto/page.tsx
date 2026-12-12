import { redirect } from "next/navigation";

export default async function DoriiftoRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const lobby = params.lobby;
  if (typeof lobby === "string") {
    redirect(lobby ? `/dorifto?lobby=${encodeURIComponent(lobby)}` : "/dorifto?lobby");
  }
  redirect("/dorifto");
}
