import NotaPublikView from "../NotaPublikView";

export function generateStaticParams() {
  return [{ token: "placeholder" }];
}

export default async function NotaPublik({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <NotaPublikView token={token} />;
}
