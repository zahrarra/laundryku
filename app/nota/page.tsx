"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import NotaPublikView from "./NotaPublikView";

function NotaDariQuery() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  return <NotaPublikView token={token} />;
}

export default function NotaPublikQuery() {
  return (
    <Suspense fallback={null}>
      <NotaDariQuery />
    </Suspense>
  );
}
