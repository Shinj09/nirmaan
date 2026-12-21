import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// A text box with an icon and a visible label (the label defaults to the placeholder text).
// Password boxes get a show/hide button.
export default function Field({ icon: Icon, type = "text", label, placeholder, ...props }) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label ?? placeholder}</span>
      <span className="relative block">
      <Icon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
      <input
        type={isPassword && show ? "text" : type}
        className="w-full rounded-xl border border-sage-300 bg-white py-3 pl-11 pr-11 text-sm outline-none transition focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20"
        {...props}
      />
      {isPassword && (
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-sage-100"
        >
          {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      )}
      </span>
    </label>
  );
}