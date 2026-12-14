"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, isSupabaseConfigured } from "./supabase";
import type { Laundry, Profile } from "./types";

export interface AuthState {
  loading: boolean;
  configured: boolean;
  profile: Profile | null;
  laundry: Laundry | null;
  error: string;
}

/** Memastikan kasir sudah login dan punya profil laundry. */
export function useAuth(): AuthState {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({
    loading: true,
    configured: isSupabaseConfigured,
    profile: null,
    laundry: null,
    error: "",
  });

  useEffect(() => {
    if (!supabase) {
      setState((s) => ({ ...s, loading: false }));
      return;
    }
    let aktif = true;
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        router.replace("/login");
        return;
      }
      const userId = sessionData.session.user.id;
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();
      if (!aktif) return;
      if (error || !profile) {
        setState({
          loading: false,
          configured: true,
          profile: null,
          laundry: null,
          error:
            "Akun ini belum terhubung ke laundry. Jalankan langkah terakhir di supabase/schema.sql (insert ke tabel profiles) memakai UUID user ini: " +
            userId,
        });
        return;
      }
      const { data: laundry } = await supabase
        .from("laundries")
        .select("*")
        .eq("id", profile.laundry_id)
        .single();
      if (!aktif) return;
      setState({
        loading: false,
        configured: true,
        profile: profile as Profile,
        laundry: (laundry as Laundry) ?? null,
        error: "",
      });
    })();
    return () => {
      aktif = false;
    };
  }, [router]);

  return state;
}
