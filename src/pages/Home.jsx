import { useEffect, useState } from "react";
import { Hammer } from "lucide-react";
import { supabase, supabaseConfigured } from "../lib/supabase.js";

export default function Home() {
  const [status, setStatus] = useState("Checking Supabase connection...");

  useEffect(() => {
    async function check() {
      if (!supabaseConfigured) {
        setStatus("Supabase not configured yet. Fill in the .env file, then restart npm run dev.");
        return;
      }
      const { error } = await supabase.auth.getSession();
      setStatus(error ? "Supabase error: " + error.message : "Supabase connected.");
    }
    check();
  }, []);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 text-slate-800 p-6">
      <Hammer className="w-10 h-10" />
      <h1 className="text-3xl font-bold">NIRMAAN</h1>
      <p className="text-slate-600">AI-powered websites for Nepali businesses</p>
      <p className="text-sm rounded-md bg-white border px-3 py-2">{status}</p>
    </main>
  );
}