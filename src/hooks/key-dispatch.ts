import {
	effectiveLeaderBindings,
	type KeyBindings,
	type LeaderAction,
	leaderPrefix,
	type NormalAction,
	normalKeys,
} from "../config/key-bindings";
import { leaderDecision } from "./leader-decision";
import type { ViewMode, VimMode } from "./useVimMode";

const edit: readonly NormalAction[] = [
	"insert",
	"append",
	"change",
	"deleteLine",
	"delete",
];

const annotated: readonly NormalAction[] = [
	"save",
	"appendLine",
	...edit,
	"left",
	"right",
	"wordBackward",
	"wordForward",
	"lineStart",
	"lineEnd",
	"lastToken",
];

const list: readonly NormalAction[] = [
	"save",
	...edit,
	"up",
	"down",
	"firstToken",
	"lastToken",
];

function normalCandidates(
	config: KeyBindings,
	action: NormalAction,
): readonly string[] {
	const keys = normalKeys(config, action);

	if (action === "up") {
		return [...keys, "k"];
	}

	if (action === "down") {
		return [...keys, "j"];
	}

	return keys;
}

export function normalDecision(
	config: KeyBindings,
	view: ViewMode,
	key: string,
): NormalAction | "leader" | undefined {
	if (leaderPrefix(config).includes(key)) {
		return "leader";
	}

	return (view === "list" ? list : annotated).find((action) =>
		normalCandidates(config, action).includes(key)
	);
}

export function textDecision(
	config: KeyBindings,
	mode: VimMode,
	key: string,
): "save" | "cancel" | undefined {
	if (mode === "insert") {
		if (normalKeys(config, "exitInsert").includes(key)) {
			return "cancel";
		}

		if (normalKeys(config, "save").includes(key)) {
			return "save";
		}
	} else if (mode === "suggest" || mode === "generate") {
		if (key === "escape") {
			return "cancel";
		}

		if (key === "return") {
			return "save";
		}
	}
}

export function visibleNormalKey(
	config: KeyBindings,
	view: ViewMode,
	action: NormalAction | "leader",
): string | undefined {
	const keys = action === "leader"
		? leaderPrefix(config)
		: normalCandidates(config, action);

	return keys.find((key) => normalDecision(config, view, key) === action);
}

export function visibleLeaderKey(
	config: KeyBindings,
	action: LeaderAction,
): string | undefined {
	const bindings = effectiveLeaderBindings(config);

	return bindings[action].find((key) =>
		leaderDecision(true, key, false, leaderPrefix(config), bindings) === action
	);
}

export function visibleInsertKey(
	config: KeyBindings,
	action: "save" | "cancel",
): string | undefined {
	const keys = normalKeys(config, action === "save" ? "save" : "exitInsert");

	return keys.find((key) => textDecision(config, "insert", key) === action);
}
