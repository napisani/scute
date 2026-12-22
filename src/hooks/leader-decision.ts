export type LeaderCommand =
	| "toggleView"
	| "explain"
	| "quit"
	| "submit"
	| "suggest"
	| "generate"
	| "history";

export type LeaderKeys = Readonly<Record<LeaderCommand, readonly string[]>>;

const priority: readonly LeaderCommand[] = [
	"toggleView",
	"explain",
	"quit",
	"submit",
	"suggest",
	"generate",
	"history",
];

export function leaderDecision(
	pending: boolean,
	keyId: string,
	modified: boolean,
	prefix: readonly string[],
	bindings: LeaderKeys,
): LeaderCommand | "pass" | "activate" | "cancel" {
	if (!pending) {
		return !modified && prefix.includes(keyId) ? "activate" : "pass";
	}

	if (modified || keyId === "escape") {
		return "cancel";
	}

	return priority.find((command) => bindings[command].includes(keyId)) ??
		"cancel";
}
