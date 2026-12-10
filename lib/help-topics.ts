// Context help: which Help guide belongs to which page. Kept apart from lib/help.ts so the top bar (client) does
// not have to load the whole user guide.

/** Context help: the guide for the page at this path (the "?" button opens /help?topic=…). */
export function helpTopicForPath(pathname: string): string | null {
  const map: [string, string][] = [
    ["/dashboard", "getting-started"],
    ["/chapters", "affiliations"],
    ["/sub-chapters", "affiliations"],
    ["/board-members", "affiliations"],
    ["/volunteers", "volunteers"],
    ["/events", "events"],
    ["/programs", "programs"],
    ["/tasks", "tasks"],
    ["/management", "management"],
    ["/reports", "reports"],
    ["/import-export", "import-export"],
    ["/users", "users"],
    ["/settings", "settings"],
  ];
  const hit = map.find(([p]) => pathname === p || pathname.startsWith(p + "/"));
  return hit ? hit[1] : null;
}
