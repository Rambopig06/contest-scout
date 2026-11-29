// The reads Contest Scout shares with other agent sites, through its action bridge.
// The bridge frame has no page, so this imports only the DOM-free rules in
// contest-core.js and runs them on a fresh store with an empty plan: a partner never
// sees what one visitor put in their plan here.
import { ContestPage } from "../contest-core.js";

/**
 * Shares the public contest list with every agent site. Each read returns only what the
 * public page shows: the hand-checked contest data and the clash rules.
 */
class BridgeActions {
  /**
   * Every site on the web. The site owner confirmed that these reads return only facts the
   * public page shows. Writes are never shared.
   */
  static EVERY_SITE = ["*"];

  /**
   * A fresh store with no plan, as a first visit would see.
   *
   * :return: The contest rules on an empty plan.
   */
  static freshPage() {
    const page = new ContestPage();
    page.shortlist = [];
    return page;
  }

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const page = BridgeActions.freshPage();
    actions.register({
      name: "search_contests",
      description: "Search Contest Scout's hand-checked list of Korean student contests, sorted by deadline. Every filter is optional. Each result has id, name, organizer, category, deadline in KST, days left, first prize (amount, currency, whether it is cash), AI rule, eligibility and whether it has in-person events.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 80, description: "Words to find in the name, organizer or deliverable." },
          category: { type: "string", enum: page.categories(), description: "plan, video, design, code or writing." },
          cashOnly: { type: "boolean", description: "Only cash first prizes." },
          excludeAiBanned: { type: "boolean", description: "Hide contests that ban generative AI." },
          openOnly: { type: "boolean", description: "Hide closed contests." },
          noOfflineEvents: { type: "boolean", description: "Only contests with no in-person event." },
          deadlineBefore: { type: "string", format: "date", description: "Due on or before this date (YYYY-MM-DD, KST)." },
        },
      },
      execute: (args) => BridgeActions.freshPage().searchContests(args),
    });
    actions.register({
      name: "get_contest",
      description: "Read one Contest Scout contest in full: deliverable, in-person event dates and the official notice link. Use an id from search_contests.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", enum: page.contestIds(), description: "Contest id from search_contests." } },
      },
      execute: (args) => BridgeActions.freshPage().getContest(args.id),
    });
    actions.register({
      name: "find_conflicts",
      description: "Check every open Contest Scout contest against the weekdays someone cannot attend in person. Returns in-person event clashes and deadlines that fall close together.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["busyWeekdays"],
        properties: {
          busyWeekdays: { type: "array", maxItems: 7, items: { type: "integer", minimum: 0, maximum: 6 }, description: "0 Sunday … 6 Saturday." },
          busyUntil: { type: "string", format: "date", description: "Last busy date (YYYY-MM-DD)." },
          scope: { type: "string", enum: ["all"], description: "Always all: the bridge has no plan." },
          windowDays: { type: "integer", minimum: 1, maximum: 14, description: "Days apart that count as a crunch. Default 3." },
        },
      },
      execute: (args) => BridgeActions.freshPage().findConflicts({ ...args, scope: "all" }),
    });
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
