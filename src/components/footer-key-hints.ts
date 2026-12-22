import type {
	KeyBindings,
	LeaderAction,
	NormalAction,
} from "../config/key-bindings";
import {
	visibleInsertKey,
	visibleLeaderKey,
	visibleNormalKey,
} from "../hooks/key-dispatch";
import type { ViewMode, VimMode } from "../hooks/useVimMode";

const leaderActions: readonly [LeaderAction, string][] = [
	["toggleView", "change view"],
	["explain", "explain tokens"],
	["suggest", "suggest"],
	["generate", "generate"],
	["history", "history"],
	["submit", "submit"],
	["quit", "quit"],
];

const normalActions: readonly [NormalAction | "leader", string][] = [
	["leader", "leader"],
	["insert", "insert"],
	["append", "append"],
	["change", "change"],
];

export function footerKeyHints(
	config: KeyBindings,
	mode: VimMode,
	view: ViewMode,
	active: boolean,
) {
	if (mode === "suggest" || mode === "generate") {
		return [{ key: "enter", label: "submit" }, { key: "esc", label: "cancel" }];
	}

	if (mode === "history") {
		return [
			{ key: "up/k", label: "older" },
			{ key: "down/j", label: "newer" },
			{ key: "enter", label: "select" },
			{ key: "esc", label: "cancel" },
		];
	}

	if (mode === "insert") {
		const actions: readonly ("save" | "cancel")[] = ["cancel", "save"];

		return actions.flatMap((label) => {
			const key = visibleInsertKey(config, label);

			return key ? [{ key, label }] : [];
		});
	}

	return active
		? hints(leaderActions, (action) => visibleLeaderKey(config, action))
		: hints(normalActions, (action) => visibleNormalKey(config, view, action));
}

function hints<A>(
	actions: readonly [A, string][],
	keyFor: (action: A) => string | undefined,
) {
	return actions.flatMap(([action, label]) => {
		const key = keyFor(action);

		return key ? [{ key, label }] : [];
	});
}

export function navigationHelp(
	config: KeyBindings,
	mode: VimMode,
	view: ViewMode,
): string {
	if (mode !== "normal") {
		return "";
	}

	const groups: readonly [NormalAction[], string][] = view === "annotated"
		? [[["left", "right"], "move"], [["wordForward", "wordBackward"], "word"], [
			["lineStart", "lineEnd"],
			"line",
		]]
		: [[["down", "up"], "move"], [["firstToken", "lastToken"], "jump"]];

	return groups.flatMap(([actions, label]) => {
		const keys = actions.flatMap((action) => {
			const key = visibleNormalKey(config, view, action);

			return key ? [action === "firstToken" ? key.repeat(2) : key] : [];
		});

		return keys.length ? [`${keys.join("/")}: ${label}`] : [];
	}).join(", ");
}
