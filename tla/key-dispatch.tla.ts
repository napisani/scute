import {
	defaultLeaderKey,
	defaultLeaderKeybindings,
	defaultNormalKeybindings,
	effectiveLeaderBindings,
	type KeyBindings,
} from "../src/config/key-bindings.ts";
import { footerKeyHints } from "../src/components/footer-key-hints.ts";
import { normalDecision, textDecision } from "../src/hooks/key-dispatch.ts";
import { leaderDecision } from "../src/hooks/leader-decision.ts";

const defaults: KeyBindings = {
	normalKeybindings: defaultNormalKeybindings,
	leaderKeybindings: defaultLeaderKeybindings,
	leaderKey: defaultLeaderKey,
};

let shadow = false;
let list = false;

export function configure(leaderTakesInsert: boolean, listView: boolean) {
	shadow = leaderTakesInsert;
	list = listView;
}

export function DefaultKeysDoNotConflictAndEachConfigurableActionHasAPath(): boolean {
	const normal = Object.values(defaultNormalKeybindings).flat();
	const leader = Object.values(defaultLeaderKeybindings).flat();

	return new Set(normal).size === normal.length &&
		new Set(leader).size === leader.length &&
		defaultLeaderKey.every((key) => !normal.includes(key)) &&
		Object.entries(defaultNormalKeybindings).every(([action, keys]) =>
			keys.some((key) =>
				action === "exitInsert"
					? textDecision(defaults, "insert", key) === "cancel"
					: normalDecision(defaults, "list", key) === action ||
						normalDecision(defaults, "annotated", key) === action
			)
		) &&
		Object.entries(defaultLeaderKeybindings).every(([action, keys]) =>
			keys.some((key) =>
				leaderDecision(
					true,
					key,
					false,
					defaults.leaderKey,
					effectiveLeaderBindings(defaults),
				) === action
			)
		);
}

export function TheFooterDoesNotAdvertiseBindingsTheLeaderTakesFirst(): boolean {
	const config = { ...defaults, leaderKey: shadow ? ["i"] : defaultLeaderKey };
	const view = list ? "list" : "annotated";
	const displayed = footerKeyHints(config, "normal", view, false);

	return displayed.every(({ key, label }) =>
		normalDecision(config, view, key) === label
	) &&
		displayed.some(({ label }) => label === "insert") === !shadow;
}

export function ConfiguredLeaderAndInsertHintsReachTheShownAction(): boolean {
	const config: KeyBindings = {
		...defaults,
		normalKeybindings: {
			...defaults.normalKeybindings,
			save: ["z"],
			exitInsert: shadow ? ["z"] : ["x"],
		},
		leaderKeybindings: {
			...defaults.leaderKeybindings,
			suggest: shadow ? ["e"] : ["s"],
		},
	};

	const view = list ? "list" : "annotated";
	const insert = footerKeyHints(config, "insert", view, false);
	const leader = footerKeyHints(config, "normal", view, true);

	const labels = new Map([
		["change view", "toggleView"],
		["explain tokens", "explain"],
		["suggest", "suggest"],
		["generate", "generate"],
		["history", "history"],
		["submit", "submit"],
		["quit", "quit"],
	]);

	return insert.every(({ key, label }) =>
		textDecision(config, "insert", key) === label
	) &&
		insert.some(({ label }) => label === "save") === !shadow &&
		leader.every(({ key, label }) =>
			leaderDecision(
				true,
				key,
				false,
				config.leaderKey,
				effectiveLeaderBindings(config),
			) === labels.get(label)
		) &&
		leader.some(({ label }) => label === "suggest") === !shadow;
}
