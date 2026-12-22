import {
	leaderDecision,
	type LeaderKeys,
} from "../src/hooks/leader-decision.ts";

type Key = "escape" | "space" | "s" | "x";

let pending = false;
let modified = false;
let key: Key = "space";

export function press(armed: boolean, modifier: boolean, next: Key) {
	pending = armed;
	modified = modifier;
	key = next;
}

export function OnlyOneUnmodifiedKeyConsumesTheLeaderAndBindingsKeepTheirPriority(): boolean {
	const commands: LeaderKeys = {
		toggleView: [],
		explain: [],
		quit: [],
		submit: ["s"],
		suggest: ["s"],
		generate: [],
		history: [],
	};

	const actual = leaderDecision(pending, key, modified, ["space"], commands);

	const after = leaderDecision(
		actual === "activate",
		"s",
		false,
		["space"],
		commands,
	);

	if (pending) {
		return actual === (!modified && key === "s" ? "submit" : "cancel") &&
			after === "pass";
	}

	return actual === (!modified && key === "space" ? "activate" : "pass") &&
		after === (!modified && key === "space" ? "submit" : "pass");
}
