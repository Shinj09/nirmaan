import { useNavigate } from "react-router-dom";
import { LogOut, SlidersHorizontal } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { useShell } from "../../contexts/ShellContext.js";

const button = "inline-flex min-h-11 items-center gap-2 rounded-xl border px-5 text-sm font-semibold transition-colors ";

/** The last card of Settings: how the app looks, and logging out. */
export default function AppCard() {
  const { signOut } = useAuth();
  const { openCustomise } = useShell();
  const navigate = useNavigate();
  return (
    <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
      <h2 className="font-semibold">This app</h2>
      <p className="mt-1 text-sm text-slate-600">Colours, text size, animations and where the menu sits on a computer.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={openCustomise} className={button + "border-sage-300 hover:bg-sage-100"}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Customise
        </button>
        <button type="button" onClick={async () => { await signOut(); navigate("/login"); }} className={button + "border-red-300 text-red-600 hover:bg-red-500/10"}>
          <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
        </button>
      </div>
    </div>
  );
}
