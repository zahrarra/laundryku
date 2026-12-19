"use client";

import { useEffect, useState } from "react";
import NotaPublikView from "./NotaPublikView";

export default function NotaPublikQuery() {
  const [token, setToken] = useState("");

  useEffect(() => {
    const dariQuery = new URLSearchParams(window.location.search).get("token");
    const dariPath = window.location.pathname
      .replace(/^\/nota\/?/, "")
      .replace(/\/$/, "");
    setToken(dariQuery || dariPath || "");
  }, []);

  return <NotaPublikView token={token} />;
}
