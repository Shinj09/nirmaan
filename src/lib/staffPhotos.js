import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { STAFF_BUCKET } from "../utils/imageUpload.js";

// A photo link works for an hour. When one runs out, the page asks for a new one (once per photo).
export const PHOTO_LINK_SECONDS = 3600;

/**
 * Where a staff member's photo comes from. Since migration 0022 it is a file in the private staff-photos bucket
 * (photo_path), opened through a short-lived link. A photo saved before that keeps its old public link (photo_url)
 * until it is replaced. Students never have photos.
 * @param {{ kind?: string, photo_path?: string | null, photo_url?: string | null } | null | undefined} person
 * @returns {{ path: string } | { url: string } | null}
 */
export function photoSource(person) {
  if (!person || person.kind !== "staff") return null;
  if (typeof person.photo_path === "string" && person.photo_path) return { path: person.photo_path };
  if (typeof person.photo_url === "string" && /^https?:\/\//.test(person.photo_url)) return { url: person.photo_url };
  return null;
}

/**
 * Short-lived links for the staff photos of a list of people, asked for in one request.
 * photoFor(person) gives the address to show: "" while it loads, or if the photo cannot be opened.
 * Call retry(person) when an image fails to load, because its link may have run out.
 * @param {Array<{ kind?: string, photo_path?: string | null, photo_url?: string | null }>} people
 */
export function useStaffPhotoLinks(people) {
  const [links, setLinks] = useState(/** @type {Record<string, string>} */ ({}));
  const asking = useRef(new Set());
  const retried = useRef(new Set());

  const paths = useMemo(() => {
    const found = new Set();
    for (const person of people) {
      const source = photoSource(person);
      if (source && "path" in source) found.add(source.path);
    }
    return [...found];
  }, [people]);

  useEffect(() => {
    const missing = paths.filter((p) => !(p in links) && !asking.current.has(p));
    if (!missing.length) return;
    for (const p of missing) asking.current.add(p);
    /** @param {Array<{ path: string | null, signedUrl: string | null }> | null} data */
    const done = (data) => {
      for (const p of missing) asking.current.delete(p);
      setLinks((old) => {
        const next = { ...old };
        // A photo the person may not open gets "", so the letters show and it is not asked for again.
        for (const p of missing) next[p] = data?.find((d) => d.path === p)?.signedUrl || "";
        return next;
      });
    };
    supabase.storage.from(STAFF_BUCKET).createSignedUrls(missing, PHOTO_LINK_SECONDS).then(({ data }) => done(data), () => done(null));
  }, [paths, links]);

  const photoFor = useCallback(
    /** @param {Parameters<typeof photoSource>[0]} person */
    (person) => {
      const source = photoSource(person);
      if (!source) return "";
      return "url" in source ? source.url : links[source.path] || "";
    },
    [links],
  );

  const retry = useCallback(
    /** @param {Parameters<typeof photoSource>[0]} person */
    (person) => {
      const source = photoSource(person);
      if (!source || !("path" in source) || retried.current.has(source.path)) return;
      retried.current.add(source.path);
      setLinks((old) => {
        const next = { ...old };
        delete next[source.path];
        return next;
      });
    },
    [],
  );

  return { photoFor, retry };
}
