// Carries a photo from the assistant to the Menu page. It stays in this tab's memory and is given out once.
let waiting = /** @type {File[]} */ ([]);
export const handPhotos = (/** @type {File[]} */ files) => { waiting = files; };
export function takePhotos() {
  const files = waiting;
  waiting = [];
  return files;
}
