// Registers Contest Scout's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Every action wraps an App.page method the page's own buttons use, so the rules live
// in contest-core.js only. Import App by the URL the page uses, so both share one state.
import { App } from "./script.js";

/**
 * Describes the page's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.getContestAction());
    actions.register(SiteActions.findConflictsAction());
    actions.register(SiteActions.addToPlanAction());
    actions.register(SiteActions.removeFromPlanAction());
  }

  /** :return: The read of the page state. */
  static getStateAction() {
    return {
      name: "get_state",
      description: "Read the visitor's plan (shortlisted contests with deadline, days left, first prize, AI rule), today's date, the date the data was checked by hand, the number of contests and the plan version. Call it before answering about the plan, and again in each turn that needs it: the visitor can also change the plan on the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /** :return: The contest search. */
  static searchAction() {
    return {
      name: "search_contests",
      description: "Search the hand-checked list of Korean student contests, sorted by deadline. Every filter is optional; send none to list all. Each result has id, English and Korean name, organizer, category, deadline in KST, status, days left, first prize (amount, currency, whether it is cash), AI rule, eligibility, team rule and whether it has in-person events. Call it before naming or recommending any contest.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 80, description: "Words to find in the name, Korean name, organizer or deliverable, such as video or KPR." },
          category: { type: "string", enum: App.page.categories(), description: "plan (proposal), video, design, code or writing." },
          cashOnly: { type: "boolean", description: "True to keep only contests whose first prize is cash." },
          excludeAiBanned: { type: "boolean", description: "True to hide contests that ban generative AI." },
          openOnly: { type: "boolean", description: "True to hide contests whose deadline has passed." },
          noOfflineEvents: { type: "boolean", description: "True to keep only contests with no in-person event." },
          deadlineBefore: { type: "string", format: "date", description: "Keep contests due on or before this date (YYYY-MM-DD, KST)." },
        },
      },
      execute: (args) => App.page.searchContests(args),
    };
  }

  /** :return: The read of one contest. */
  static getContestAction() {
    return {
      name: "get_contest",
      description: "Read one contest in full: the deliverable, every in-person event with dates (flexible true means the exact day is not announced yet), and the link to the official notice. Call it with an id from website_search_contests or website_get_state before giving details, and always give the official link.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", enum: App.page.contestIds(), description: "Contest id from website_search_contests." },
        },
      },
      execute: (args) => App.page.getContest(args.id),
    };
  }

  /** :return: The clash check. */
  static findConflictsAction() {
    return {
      name: "find_conflicts",
      description: "Check open contests against the days the visitor cannot attend in person, such as class days. Returns eventClashes (possible true means the event window overlaps a busy day but the exact day is not announced) and deadlineCrunches (deadlines within windowDays of each other). Use scope plan for the visitor's plan, or all to check every open contest. Ask for the busy weekdays if the visitor has not given them; send an empty list to check only deadlines.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["busyWeekdays"],
        properties: {
          busyWeekdays: { type: "array", maxItems: 7, items: { type: "integer", minimum: 0, maximum: 6 }, description: "Days the visitor cannot attend: 0 Sunday, 1 Monday … 6 Saturday." },
          busyUntil: { type: "string", format: "date", description: "Last date those days stay busy, such as the end of term (YYYY-MM-DD). Leave out if always busy." },
          scope: { type: "string", enum: ["plan", "all"], description: "plan checks the visitor's plan, all checks every open contest. Default plan." },
          windowDays: { type: "integer", minimum: 1, maximum: 14, description: "How many days apart two deadlines count as a crunch. Default 3." },
        },
      },
      execute: (args) => App.page.findConflicts(args),
    };
  }

  /** :return: The reversible add to the plan. */
  static addToPlanAction() {
    return {
      name: "add_to_plan",
      description: "Add one contest to the visitor's plan on this page, keeping the others. Call it only when the visitor asks, with an id from website_search_contests. The visitor can remove it on the page. Returns the updated state, or ok false with a reason. It does not apply to the contest.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", enum: App.page.contestIds(), description: "Contest id from website_search_contests." },
        },
      },
      execute: (args) => App.page.addToShortlist(args.id),
    };
  }

  /** :return: The reversible removal from the plan. */
  static removeFromPlanAction() {
    return {
      name: "remove_from_plan",
      description: "Remove one contest from the visitor's plan on this page. Call it only when the visitor asks, with an id from website_get_state. Returns the updated state, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", enum: App.page.contestIds(), description: "Contest id from website_get_state." },
        },
      },
      execute: (args) => App.page.removeFromShortlist(args.id),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
