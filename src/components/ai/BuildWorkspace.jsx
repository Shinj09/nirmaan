import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Camera, Check, ImagePlus, ListChecks, Loader2, Monitor, Palette, RotateCcw, Smartphone, Tablet, X } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { callBuilder } from "../../lib/aiBuilderApi.js";
import { validateSite } from "../../templates/schema.js";
import { switchedOff } from "../../platform/sitePromises.js";
import { polishSite, auditSite } from "../../templates/designPolish.js";
import { assemble } from "../../templates/assembleSite.js";
import { applyLinks, describeChanges, findLinks, placePhotos, siteSummary } from "../../templates/chatBuild.js";
import { deleteFreedImages, prepareImageForAi, uploadBusinessImage, validateImageFile } from "../../utils/imageUpload.js";
import { studioError } from "../../lib/websiteStudio.js";
import { SITE_THEMES } from "../../templates/siteThemes.js";
import { SOCIAL_SITES } from "../../templates/social.js";
import { industryFromType, industryInfo } from "../../templates/industries.js";
import SiteRenderer from "../builder/SiteRenderer.jsx";
import SiteThemePicker from "../editor/SiteThemePicker.jsx";
import AiOrb from "../ui/AiOrb.jsx";
import Button from "../ui/Button.jsx";
import InspirationPanel from "./InspirationPanel.jsx";
import DesignChecks from "./DesignChecks.jsx";
import PhotoImportTab from "./PhotoImportTab.jsx";

const GREETING = {
  en: {
    role: "assistant",
    text: "Tell me about your business, or answer a few quick questions and I will build your website. What should it help customers do most?",
    quickReplies: ["Take orders", "Show my products", "Get calls and visits", "Look professional"],
  },
  ne: {
    role: "assistant",
    text: "आफ्नो व्यवसायबारे भन्नुहोस्, वा केही छोटा प्रश्नको जवाफ दिनुहोस्, म वेबसाइट बनाइदिन्छु। तपाईंको वेबसाइटले ग्राहकलाई मुख्य रूपमा के गर्न मद्दत गरोस्?",
    quickReplies: ["अर्डर लिने", "सामान देखाउने", "फोन र भ्रमण बढाउने", "व्यावसायिक देखिने"],
  },
};
// Schools and consultancies get their own opening question, chips and example.
const FORM_GREETING = {
  school: {
    en: {
      text: "Tell me about your school, or answer a few quick questions and I will build your website. What should it help parents and students do most?",
      quickReplies: ["Get admission enquiries", "Show our programmes", "Share notices", "Build trust"],
      example: "For example: a secondary school in Butwal with +2 Science and Management, hostel and bus service…",
    },
    ne: {
      text: "आफ्नो विद्यालयबारे भन्नुहोस्, वा केही छोटा प्रश्नको जवाफ दिनुहोस्, म वेबसाइट बनाइदिन्छु। वेबसाइटले अभिभावक र विद्यार्थीलाई मुख्य रूपमा के गर्न मद्दत गरोस्?",
      quickReplies: ["भर्ना सोधपुछ लिने", "कार्यक्रमहरू देखाउने", "सूचना दिने", "विश्वास बढाउने"],
      example: "उदाहरण: बुटवलको माध्यमिक विद्यालय, +२ विज्ञान र व्यवस्थापन, होस्टल र बस सेवा…",
    },
  },
  consultancy: {
    en: {
      text: "Tell me about your consultancy, or answer a few quick questions and I will build your website. What should it help clients do most?",
      quickReplies: ["Get consultation bookings", "Explain our services", "Build trust", "Show who we help"],
      example: "For example: an education consultancy in Putalisadak for Australia, Japan and IELTS classes…",
    },
    ne: {
      text: "आफ्नो कन्सल्टेन्सीबारे भन्नुहोस्, वा केही छोटा प्रश्नको जवाफ दिनुहोस्, म वेबसाइट बनाइदिन्छु। वेबसाइटले ग्राहकलाई मुख्य रूपमा के गर्न मद्दत गरोस्?",
      quickReplies: ["परामर्श बुकिङ लिने", "सेवाहरू बुझाउने", "विश्वास बढाउने", "कसलाई सेवा दिन्छौं देखाउने"],
      example: "उदाहरण: पुतलीसडकको शैक्षिक कन्सल्टेन्सी, अस्ट्रेलिया, जापान र IELTS कक्षा…",
    },
  },
};

function greetingFor(language, industry) {
  const special = FORM_GREETING[industry]?.[language];
  if (special) return { role: "assistant", text: special.text, quickReplies: special.quickReplies };
  return GREETING[language];
}

// Quick replies that open the photo reader instead of being sent as text (the AI offers these).
const PHOTO_CHIPS = new Set(["Add product photos", "उत्पादनको फोटो थप्नुहोस्"]);
// Quick replies that open the photo picker for website photos.
const PICK_CHIPS = new Set(["I'll add photos", "Add photos", "फोटो थप्छु", "फोटो थप्नुहोस्"]);
const DEVICES = [
  { id: "desktop", icon: Monitor, label: "Computer", width: "100%" },
  { id: "tablet", icon: Tablet, label: "Tablet", width: "768px" },
  { id: "mobile", icon: Smartphone, label: "Phone", width: "390px" },
];
const spring = /** @type {const} */ ({ type: "spring", stiffness: 420, damping: 34 });

function Dots() {
  return (
    <span className="inline-flex gap-1" aria-label="The AI is thinking">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-slate-400"
          animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </span>
  );
}

const MAX_CHAT_PHOTOS = 6;

// Photos attached to the next message: small previews with a remove button.
function AttachedPhotos({ photos, onRemove }) {
  if (!photos.length) return null;
  return (
    <div className="flex flex-wrap gap-2 px-1 pb-2" aria-label="Attached photos">
      {photos.map((p) => (
        <span key={p.id} className="relative h-14 w-14 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-black/5">
          <img src={p.preview} alt="" className={"h-full w-full object-cover " + (p.url ? "" : "opacity-50")} />
          {!p.url && <Loader2 className="absolute inset-0 m-auto h-5 w-5 animate-spin text-slate-600" aria-label="Uploading" />}
          <button
            type="button"
            onClick={() => onRemove(p.id)}
            aria-label="Remove photo"
            className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/55 text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

// The prompt box: calm glass, a soft light glow while the AI works, photo buttons and send arrow.
function Composer({ value, onChange, onSend, onPhotos, onAttach, attached = [], onRemove, busy, large = false, placeholder }) {
  const uploading = attached.some((p) => !p.url);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSend(value);
      }}
      data-busy={busy}
      style={/** @type {any} */ ({ "--edge-r": large ? "1.75rem" : "1rem" })}
      className={"ai-edge glass text-left shadow-xl shadow-forest-900/10 " + (large ? "rounded-[1.75rem] p-3" : "rounded-2xl p-2")}
    >
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSend(value);
          }
        }}
        rows={large ? 3 : 2}
        maxLength={600}
        disabled={busy}
        aria-label="Message to the AI builder"
        placeholder={placeholder}
        className={"block w-full resize-none bg-transparent px-2 py-1 outline-none placeholder:text-slate-400 disabled:opacity-60 " + (large ? "text-base" : "text-sm")}
      />
      <AttachedPhotos photos={attached} onRemove={onRemove} />
      <div className="flex items-center justify-between gap-2 px-1 pt-1">
        <div className="flex items-center gap-1">
          {onAttach && (
            <>
              <button
                type="button"
                onClick={onAttach}
                disabled={busy || attached.length >= MAX_CHAT_PHOTOS}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900 disabled:opacity-40"
              >
                <ImagePlus className="h-4 w-4" /> Photos
              </button>
            </>
          )}
          {onPhotos && (
            <button
              type="button"
              onClick={onPhotos}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900"
            >
              <Camera className="h-4 w-4" /> Product photos
            </button>
          )}
        </div>
        <motion.button
          whileTap={{ scale: 0.9 }}
          disabled={busy || uploading || (!value.trim() && attached.length === 0)}
          aria-label="Send"
          className="grid h-10 w-10 place-items-center rounded-full bg-forest-900 text-white shadow-lg transition hover:bg-forest-800 disabled:opacity-30"
        >
          <ArrowUp className="h-5 w-5" />
        </motion.button>
      </div>
    </form>
  );
}

function Chips({ items, onPick }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((c, i) => (
        <motion.button
          key={c}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => onPick(c)}
          className={
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-sm transition " +
            (PHOTO_CHIPS.has(c) ? "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100" : "border-sage-300 bg-white/80 text-slate-700 hover:border-forest-700/40 hover:bg-white")
          }
        >
          {PHOTO_CHIPS.has(c) && <Camera className="h-3.5 w-3.5" />}
          {c}
        </motion.button>
      ))}
    </div>
  );
}

function Modal({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] overflow-y-auto bg-forest-950/35 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1, pointerEvents: "auto" }} exit={{ opacity: 0, pointerEvents: "none" }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="mx-auto my-8 max-w-3xl"
            initial={{ opacity: 0, y: 30, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16 }}
            transition={spring}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex justify-end">
              <button onClick={onClose} aria-label="Close" className="glass grid h-9 w-9 place-items-center rounded-full"><X className="h-4 w-4" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Shown in the preview while the first version is being designed.
function Skeleton() {
  return (
    <div className="space-y-4 p-6" aria-hidden="true">
      <div className="h-56 animate-pulse rounded-2xl bg-gradient-to-br from-sage-200 to-sage-100" />
      <div className="mx-auto h-6 w-1/2 animate-pulse rounded-full bg-sage-200" />
      <div className="mx-auto h-4 w-2/3 animate-pulse rounded-full bg-sage-100" />
      <div className="grid grid-cols-3 gap-3 pt-4">
        {[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-sage-100" />)}
      </div>
    </div>
  );
}

export default function BuildWorkspace({ business, existing, setExisting, products, reloadProducts, language, inspiration, setInspiration }) {
  const industry = industryFromType(business.business_type);
  // Schools and consultancies take enquiries; they have no product photos to read.
  const sells = industryInfo(industry).ordering;
  const openPhotos = sells ? () => setPhotosOpen(true) : undefined;
  const [messages, setMessages] = useState(() => [greetingFor(language, industry)]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [polishNotes, setPolishNotes] = useState([]);
  const [preset, setPreset] = useState("");
  const [device, setDevice] = useState("desktop");
  const [panel, setPanel] = useState(null); // null | "theme" | "checks"
  const [photosOpen, setPhotosOpen] = useState(false);
  // Photos attached in the chat: uploaded at once, placed on the website by the next build.
  const [attached, setAttached] = useState([]);
  const photoCount = useRef(0);
  // The example whose look the draft already has, so a later rebuild does not undo the owner's own changes.
  const usedLook = useRef(null);
  // Links and email the owner typed anywhere in this chat; they always win over the AI's copy.
  const [typedLinks, setTypedLinks] = useState({});
  const boxRef = useRef(null);
  const fileRef = useRef(null);
  const pickPhotos = () => fileRef.current?.click();
  const started = messages.length > 1 || draft !== null;

  // The newest choice wins: studying an example clears a look picked before it.
  useEffect(() => {
    if (inspiration) setPreset("");
  }, [inspiration]);

  useEffect(() => {
    setMessages((m) => (m.length === 1 ? [greetingFor(language, industry)] : m));
  }, [language, industry]);
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [messages, busy]);

  async function attach(files) {
    setError("");
    const room = MAX_CHAT_PHOTOS - attached.length;
    if (files.length > room) setError("You can add up to " + MAX_CHAT_PHOTOS + " photos at a time.");
    for (const file of files.slice(0, Math.max(0, room))) {
      const problem = validateImageFile(file);
      if (problem) {
        setError(problem);
        continue;
      }
      photoCount.current += 1;
      const id = "photo" + photoCount.current;
      const preview = URL.createObjectURL(file);
      setAttached((list) => [...list, { id, preview, url: "", ai: null }]);
      // The full photo goes to your storage for the website; a small copy is shown to the AI.
      Promise.all([uploadBusinessImage(business.id, file, 1600), prepareImageForAi(file, 768)])
        .then(([up, ai]) => setAttached((list) => list.map((x) => (x.id === id ? { ...x, url: up.url, ai } : x))))
        .catch((e) => {
          setAttached((list) => list.filter((x) => x.id !== id));
          setError("Could not add a photo: " + (e?.message || "please try again."));
        });
    }
  }

  function removeAttached(id) {
    setAttached((list) => list.filter((x) => x.id !== id));
  }

  async function send(text) {
    const typed = text.trim();
    if (busy || attached.some((p) => !p.url)) return;
    if (!typed && attached.length === 0) return;
    const clean = typed || (language === "ne" ? "यी फोटोहरू मेरो वेबसाइटमा राख्नुहोस्।" : "Here are some photos for my website.");
    const found = findLinks(clean);
    const links = { ...typedLinks, ...found };
    if (Object.keys(found).length) setTypedLinks(links);
    const photos = attached;
    const shown = photos.length ? clean + "\n📷 " + photos.length + (photos.length === 1 ? " photo" : " photos") : clean;
    const next = [...messages, { role: "user", text: shown, apiText: clean }];
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    const savedContact = existing?.contact || {};
    const res = await callBuilder({
      business_id: business.id,
      mode: "chat",
      language,
      messages: next.map(({ role, text: t, apiText }) => ({ role, text: apiText || t })),
      photos: photos.length ? photos.map((ph) => ({ id: ph.id, mime: ph.ai.mime, data: ph.ai.data })) : undefined,
      current: draft ? siteSummary(draft) : undefined,
      inspiration: inspiration || undefined,
      off: switchedOff(business),
      products: products.slice(0, 20).map((p) => ({ name: p.name, category: p.category })),
      // Only whether a link is already saved, so the AI does not ask for it again.
      links: Object.fromEntries(["email", ...Object.keys(SOCIAL_SITES)].map((k) => [k, Boolean(savedContact[k])])),
    });
    setBusy(false);
    if (res.error) {
      setMessages(messages);
      setInput(clean);
      return setError(res.error);
    }
    const { action, message, quickReplies, site } = res.data;
    const ne = language === "ne";
    let reply = { role: "assistant", text: message, quickReplies: quickReplies || [] };
    if (action === "build") {
      // The AI proposes; plain code builds the site from it (keeping everything already in the draft),
      // adds typed links and the attached photos, fixes unreadable colours and checks every field.
      const before = draft || existing || null;
      const built = placePhotos(applyLinks(assemble(site, business, before, preset, { firstBuild: !draft, hasProducts: products.length > 0 }), links), site?.photos, photos);
      const { site: polished, notes } = polishSite(built, inspiration, Boolean(inspiration) && inspiration !== usedLook.current && !preset);
      const result = validateSite(polished);
      if (result.ok) {
        // The reply lists what REALLY changed, so the assistant can never claim a change it did not make.
        const changes = describeChanges(draft || null, result.data, language);
        const text = changes.length
          ? (ne ? "भयो। यी परिवर्तन गरियो:" : "Done. Here is what changed:") + "\n" + changes.map((c) => "• " + c).join("\n")
          : ne
            ? "मैले फेरि बनाएँ, तर केही फरक परेन। के बदल्ने हो, स्पष्ट भन्नुहोस्।"
            : "I rebuilt it, but nothing visible changed. Tell me exactly what to change, for example \"make the banner text shorter\".";
        reply = { role: "assistant", text, quickReplies: quickReplies || [] };
        usedLook.current = inspiration;
        setDraft(result.data);
        setPolishNotes(notes);
        setSaved(false);
        setAttached([]);
      } else {
        reply = { role: "assistant", text: ne ? "बनाएँ, तर सुरक्षा जाँचमा पास भएन। फेरि प्रयास गर्न भन्नुहोस्।" : "I built something, but it did not pass our safety checks. Please ask me to try again.", quickReplies: ["Try again"] };
      }
    } else if (draft && Object.keys(found).length) {
      // A question back, but the links the owner typed are added to the draft straight away.
      const result = validateSite(applyLinks(draft, found));
      if (result.ok) {
        const changes = describeChanges(draft, result.data, language);
        setDraft(result.data);
        setSaved(false);
        if (changes.length) reply = { ...reply, text: changes.map((c) => "• " + c).join("\n") + "\n\n" + message };
      }
    }
    setMessages([...next, reply]);
  }

  function pickChip(c) {
    if (PHOTO_CHIPS.has(c)) setPhotosOpen(true);
    else if (PICK_CHIPS.has(c)) pickPhotos();
    else send(c);
  }

  // Theme changes apply to the draft at once and are remembered for the next rebuild.
  function changeTheme(patch) {
    if (patch.preset !== undefined) setPreset(patch.preset);
    if (!draft) return;
    const result = validateSite({ ...draft, theme: { ...draft.theme, ...patch } });
    if (result.ok) {
      setDraft(result.data);
      setSaved(false);
    }
  }

  function photosAdded(count) {
    setPhotosOpen(false);
    reloadProducts();
    setMessages((m) => [
      ...m,
      {
        role: "assistant",
        text:
          "Added " + count + " product" + (count === 1 ? "" : "s") + " with prices. " +
          (draft ? "They already show on your website preview." : "They will show on your website when I build it."),
        quickReplies: draft ? ["Looks good", "Add more photos"] : ["Build my website now", "Add product photos"],
      },
    ]);
  }

  async function publish() {
    if (existing && !window.confirm("This replaces your banner text, text sections, pages, colours, layout and links with this version. Your logo, banner photo, gallery, menu items and orders are kept. Continue?")) return;
    setSaving(true);
    setError("");
    // Saved as a draft, then published, so the version history keeps a copy to go back to.
    const saved = await supabase.rpc("save_website_draft", { p_business_id: business.id, p_config: draft });
    const published = saved.error ? saved : await supabase.rpc("publish_website", { p_business_id: business.id });
    setSaving(false);
    if (published.error) return setError("Error: " + studioError(published.error, "Could not publish. Please try again."));
    deleteFreedImages(saved.data?.freed_images);
    deleteFreedImages(published.data?.freed_images);
    setExisting(draft);
    setSaved(true);
  }

  function startOver() {
    if ((messages.length > 1 || draft) && !window.confirm("Start again? The draft will be cleared.")) return;
    usedLook.current = null;
    setMessages([greetingFor(language, industry)]);
    setDraft(null);
    setAttached([]);
    setTypedLinks({});
    setSaved(false);
    setError("");
    setPanel(null);
  }

  const last = messages[messages.length - 1];
  const chips = !busy && last?.role === "assistant" ? last.quickReplies || [] : [];
  const off = switchedOff(business);
  const fixes = draft ? auditSite(draft, off).filter((i) => i.level === "fix").length : 0;
  const photoModal = (
    <>
    <input
      ref={fileRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      multiple
      className="hidden"
      aria-label="Choose photos for your website"
      onChange={(e) => {
        attach(Array.from(e.target.files || []));
        e.target.value = "";
      }}
    />
    <Modal open={photosOpen} onClose={() => setPhotosOpen(false)} title="Add products from photos">
      <PhotoImportTab business={business} onAdded={photosAdded} />
    </Modal>
    </>
  );

  // ---------- Before the first message: one big prompt, like the best builders ----------
  if (!started) {
    return (
      <div className="relative mx-auto max-w-3xl space-y-8 pb-10 pt-6 text-center sm:pt-12">
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
          <AiOrb className="h-24 w-24" busy={busy} typing={Boolean(input)} look={(input.length % 50) / 50} />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05, ...spring }} className="space-y-3">
          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">
            What should we build for{" "}
            <span className="text-forest-800">{business.name}</span>?
          </h1>
          <p className="mx-auto max-w-xl text-balance text-slate-600">{greetingFor(language, industry).text}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, ...spring }} className="space-y-4">
          <Composer
            large
            value={input}
            onChange={setInput}
            onSend={send}
            onPhotos={openPhotos}
            onAttach={pickPhotos}
            attached={attached}
            onRemove={removeAttached}
            busy={busy}
            placeholder={FORM_GREETING[industry]?.[language]?.example || "For example: a cosmetics shop in Kathmandu with Korean skincare, delivery inside the valley…"}
          />
          <div className="flex justify-center"><Chips items={greetingFor(language, industry).quickReplies} onPick={pickChip} /></div>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        </motion.div>

        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="space-y-3" aria-label="Pick a look">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Pick a look (optional)</p>
          <div className="flex flex-wrap justify-center gap-2">
            {SITE_THEMES.map((t) => (
              <motion.button
                key={t.id}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.95 }}
                aria-pressed={preset === t.id}
                onClick={() => setPreset(preset === t.id ? "" : t.id)}
                className={
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition " +
                  (preset === t.id ? "border-forest-800 bg-forest-900 text-white shadow-lg" : "border-sage-300 bg-white/70 text-slate-700 hover:bg-white")
                }
              >
                <span className="flex -space-x-1">
                  <span className="h-3.5 w-3.5 rounded-full ring-2 ring-white" style={{ backgroundColor: t.primaryColor }} />
                  <span className="h-3.5 w-3.5 rounded-full ring-2 ring-white" style={{ backgroundColor: t.accentColor }} />
                </span>
                {t.name}
              </motion.button>
            ))}
          </div>
        </motion.section>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="text-left">
          <InspirationPanel business={business} brief={inspiration} setBrief={setInspiration} />
        </motion.div>
        {photoModal}
      </div>
    );
  }

  // ---------- Workspace: chat on the left, live preview on the right ----------
  return (
    <div className="grid gap-5 lg:h-[calc(100vh-9.5rem-var(--shell-bottom,0px))] lg:grid-cols-[minmax(320px,400px)_1fr]">
      <section className="glass-card flex min-h-[28rem] flex-col overflow-hidden" aria-label="Chat with the AI builder">
        <div className="flex items-center justify-between border-b border-white/60 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><AiOrb className="h-11 w-11" busy={busy} typing={Boolean(input)} look={(input.length % 40) / 40} /> NIRMAAN AI</p>
          <button onClick={startOver} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-slate-600 hover:bg-white">
            <RotateCcw className="h-3.5 w-3.5" /> Start over
          </button>
        </div>

        <div ref={boxRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
          {messages.map((m, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring} className={"flex gap-2 " + (m.role === "user" ? "justify-end" : "justify-start")}>
              {m.role === "assistant" && <AiOrb className="mt-0.5 h-6 w-6" still />}
              <p className={"max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 " + (m.role === "user" ? "rounded-br-md bg-forest-900 text-white" : "rounded-tl-md bg-white/85 text-slate-900 shadow-sm")}>
                {m.text}
              </p>
            </motion.div>
          ))}
          {busy && (
            <div className="flex gap-2"><AiOrb className="h-6 w-6" busy /><p className="rounded-2xl rounded-tl-md bg-white/85 px-4 py-3 shadow-sm"><Dots /></p></div>
          )}
        </div>

        <div className="space-y-2 p-3">
          <Chips items={chips} onPick={pickChip} />
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <Composer
            value={input}
            onChange={setInput}
            onSend={send}
            onPhotos={openPhotos}
            onAttach={pickPhotos}
            attached={attached}
            onRemove={removeAttached}
            busy={busy}
            placeholder="Ask for a change, or add photos"
          />
        </div>
      </section>

      <section className="flex min-h-[32rem] flex-col gap-3" aria-label="Website preview">
        <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2">
          <div className="inline-flex rounded-xl bg-white/70 p-1" role="group" aria-label="Preview size">
            {DEVICES.map((d) => (
              <button
                key={d.id}
                onClick={() => setDevice(d.id)}
                aria-pressed={device === d.id}
                aria-label={d.label}
                title={d.label}
                className="relative grid h-8 w-9 place-items-center rounded-lg"
              >
                {device === d.id && <motion.span layoutId="device-pill" className="absolute inset-0 rounded-lg bg-forest-900" transition={spring} />}
                <d.icon className={"relative h-4 w-4 " + (device === d.id ? "text-white" : "text-slate-600")} />
              </button>
            ))}
          </div>
          <Button variant={panel === "theme" ? "primary" : "secondary"} size="sm" onClick={() => setPanel(panel === "theme" ? null : "theme")} disabled={!draft}>
            <Palette className="h-4 w-4" /> Theme
          </Button>
          <Button variant={panel === "checks" ? "primary" : "secondary"} size="sm" onClick={() => setPanel(panel === "checks" ? null : "checks")} disabled={!draft}>
            <ListChecks className="h-4 w-4" /> Checks
            {fixes > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[10px] text-white">{fixes}</span>}
          </Button>
          <div className="ml-auto flex items-center gap-2">
            {saved && (
              <span className="hidden items-center gap-1 text-xs text-green-700 sm:inline-flex">
                <Check className="h-4 w-4" /> Live. <Link to="/editor" className="underline">Fine-tune</Link>
              </span>
            )}
            <Button variant="accent" size="sm" onClick={publish} disabled={!draft || saved} loading={saving}>
              {saved ? "Published" : "Publish to my website"}
            </Button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {panel && draft && (
            <motion.div key={panel} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring} className="overflow-hidden">
              <div className="glass-card max-h-[22rem] overflow-y-auto p-4">
                {panel === "theme" ? <SiteThemePicker theme={draft.theme} onChange={changeTheme} compact /> : <DesignChecks off={off} site={draft} notes={polishNotes} />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* A browser window around the preview. Width follows the chosen device. */}
        <div className="flex min-h-0 flex-1 justify-center">
          <motion.div
            layout
            transition={spring}
            style={{ width: DEVICES.find((d) => d.id === device).width, maxWidth: "100%" }}
            className="flex min-h-[28rem] flex-col overflow-hidden rounded-[1.5rem] border border-white/70 bg-white shadow-2xl shadow-forest-950/15"
          >
            <div className="flex items-center gap-2 border-b bg-slate-50 px-4 py-2.5">
              <span className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
              </span>
              <span className="mx-auto truncate rounded-full bg-white px-4 py-1 text-xs text-slate-500 shadow-inner">
                {business.slug ? business.slug + ".nirmaan" : business.name}
              </span>
            </div>
            {/* translateZ on a wrapper that does not scroll keeps the site's floating buttons (WhatsApp, cart)
                pinned to the corner of the preview instead of the whole screen. */}
            <div className="relative min-h-0 flex-1" style={{ transform: "translateZ(0)" }}>
            <div className="absolute inset-0 overflow-y-auto">
              {draft ? (
                <motion.div key={draft.theme.primaryColor + draft.sections.length} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
                  <SiteRenderer site={draft} products={products} />
                </motion.div>
              ) : busy ? (
                <div>
                  <p className="pt-6 text-center text-sm font-medium text-slate-500">Designing your website…</p>
                  <Skeleton />
                </div>
              ) : (
                <div className="grid h-full min-h-[24rem] place-items-center p-8 text-center">
                  <div className="max-w-xs space-y-3">
                    <AiOrb className="h-12 w-12" still />
                    <p className="font-semibold">Your website appears here</p>
                    <p className="text-sm text-slate-600">Answer a question or two. I only use what you tell me, and I never make up prices or opening hours.</p>
                    <Button variant="secondary" size="sm" onClick={() => send(language === "ne" ? "भएको जानकारीले नै अहिले बनाइदिनुहोस्।" : "Just build it with what you know.")} disabled={busy}>
                      Skip the questions and build now
                    </Button>
                  </div>
                </div>
              )}
            </div>
            </div>
          </motion.div>
        </div>
      </section>
      {photoModal}
    </div>
  );
}
