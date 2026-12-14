"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { SetupNotice } from "@/components/Shell";
import { rupiah, tanggal, tanggalWaktu } from "@/lib/format";
import { STATUS_LABEL, type PublicNota } from "@/lib/types";

export default function NotaPublik() {
  const params = useParams<{ token: string }>();
  const [nota, setNota] = useState<PublicNota | null>(null);
  const [status, setStatus] = useState<"memuat" | "ok" | "tidak-ada">("memuat");

  useEffect(() => {
    if (!supabase || !params.token) return;
    supabase
      .rpc("get_public_nota", { p_token: params.token })
      .then(({ data, error }) => {
        if (error || !data) {
          setStatus("tidak-ada");
        } else {
          setNota(data as PublicNota);
          setStatus("ok");
        }
      });
  }, [params.token]);

  if (!supabase) return <SetupNotice />;

  return (
    <main className="container">
      <div className="nota">
        {status === "memuat" && <p>Memuat nota...</p>}
        {status === "tidak-ada" && (
          <div className="card">
            <h1>Nota tidak ditemukan</h1>
            <p>Link nota ini tidak berlaku. Periksa kembali link dari kasir.</p>
          </div>
        )}
        {status === "ok" && nota && (
          <>
            <div className="card">
              <div className="nota-head">
                <h1 style={{ margin: "4px 0" }}>{nota.laundry_name}</h1>
                {nota.laundry_address && (
                  <div className="muted small">{nota.laundry_address}</div>
                )}
                {nota.laundry_phone && (
                  <div className="muted small">WA: {nota.laundry_phone}</div>
                )}
              </div>

              <table>
                <tbody>
                  <tr>
                    <td>Nomor order</td>
                    <td className="num">
                      <strong>{nota.order_number}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Pelanggan</td>
                    <td className="num">{nota.customer_name}</td>
                  </tr>
                  <tr>
                    <td>Tanggal masuk</td>
                    <td className="num">{tanggalWaktu(nota.created_at)}</td>
                  </tr>
                  <tr>
                    <td>Perkiraan selesai</td>
                    <td className="num">{tanggal(nota.estimated_done)}</td>
                  </tr>
                  <tr>
                    <td>Status cucian</td>
                    <td className="num">
                      <span className={`badge badge-${nota.status}`}>
                        {STATUS_LABEL[nota.status]}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td>Pembayaran</td>
                    <td className="num">
                      <span
                        className={`badge ${nota.payment_status === "lunas" ? "badge-lunas" : "badge-belum"}`}
                      >
                        {nota.payment_status === "lunas"
                          ? "Lunas"
                          : "Belum lunas"}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>

              <h3>Rincian</h3>
              <table>
                <thead>
                  <tr>
                    <th>Layanan</th>
                    <th className="num">Jumlah</th>
                    <th className="num">Harga</th>
                    <th className="num">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {nota.items.map((i, idx) => (
                    <tr key={idx}>
                      <td>{i.service_name}</td>
                      <td className="num">
                        {i.qty} {i.unit}
                      </td>
                      <td className="num">{rupiah(Number(i.price))}</td>
                      <td className="num">{rupiah(Number(i.subtotal))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="row spread" style={{ marginTop: 14 }}>
                <strong>Total</strong>
                <span className="nota-total">{rupiah(Number(nota.total))}</span>
              </div>
              {nota.notes && (
                <p className="muted small">Catatan: {nota.notes}</p>
              )}
              <p className="muted small" style={{ textAlign: "center" }}>
                Terima kasih sudah mempercayakan cucian Anda kepada kami.
              </p>
            </div>
            <button
              className="btn btn-block no-print"
              onClick={() => window.print()}
            >
              Cetak Nota
            </button>
          </>
        )}
      </div>
    </main>
  );
}
