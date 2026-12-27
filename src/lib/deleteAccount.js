const many = (n, one, more) => (n ? [n + " " + (n === 1 ? one : more)] : []);

/** What the person must type: the name of their business, or DELETE. */
export const phraseFor = (summary) => summary.owned[0]?.name.trim() || "DELETE";

/** Capitals and extra spaces do not matter. */
export const phraseMatches = (typed, phrase) => {
  const clean = (t) => t.trim().replace(/\s+/g, " ").toLowerCase();
  return clean(typed) === clean(phrase);
};

/** Plain sentences about what goes. */
export function whatGoes(summary) {
  const list = summary.owned.map((b) => {
    const parts = [...many(b.orders, "order", "orders"), ...many(b.students, "student", "students")];
    return `${b.name}: its website, all its records and photos${parts.length ? ", with " + parts.join(" and ") : ""}`;
  });
  list.push("Your login, your name and your phone alerts");
  if (summary.messages) list.push(many(summary.messages, "chat message", "chat messages")[0] + " you sent, with their photos");
  if (summary.teams.length) list.push("Your place in the team of " + summary.teams.join(", "));
  if (summary.children) list.push("Your connection to " + many(summary.children, "child", "children")[0]);
  return list;
}

/** Things to settle first, for owners. */
export function warnings(summary) {
  return summary.owned.flatMap((b) => [
    ...(b.open_orders ? [`${b.name} has ${many(b.open_orders, "order", "orders")[0]} not finished. The customers will not be told.`] : []),
    ...(b.coming_bookings ? [`${b.name} has ${many(b.coming_bookings, "booking", "bookings")[0]} still to come. The customers will not be told.`] : []),
    ...(b.team ? [`${many(b.team, "other person", "other people")[0]} in the team of ${b.name} will lose it too.`] : []),
  ]);
}
