export const defaultNormalKeybindings = {
	up: ["up"],
	down: ["down"],
	left: ["left", "h"],
	right: ["right", "l"],
	wordForward: ["w"],
	wordBackward: ["b"],
	lineStart: ["0", "^"],
	lineEnd: ["$"],
	firstToken: ["g"],
	lastToken: ["G"],
	appendLine: ["A"],
	insert: ["i"],
	append: ["a"],
	change: ["c"],
	delete: ["d"],
	deleteLine: ["D"],
	exitInsert: ["escape"],
	save: ["return"],
};

export const defaultLeaderKeybindings = {
	explain: ["e"],
	toggleView: ["m"],
	quit: ["q"],
	submit: ["return"],
	suggest: ["s"],
	generate: ["g"],
	history: ["r"],
};

export const defaultLeaderKey = ["space"];

export type NormalAction = keyof typeof defaultNormalKeybindings;

export type NormalBindings = Readonly<Record<NormalAction, readonly string[]>>;

export type LeaderAction = keyof typeof defaultLeaderKeybindings;

export type LeaderBindings = Readonly<Record<LeaderAction, readonly string[]>>;

export interface KeyBindings {
	normalKeybindings: NormalBindings;
	leaderKeybindings: LeaderBindings;
	leaderKey: readonly string[];
}

export function normalKeys(
	config: KeyBindings,
	action: NormalAction,
): readonly string[] {
	const keys = config.normalKeybindings[action];

	return keys.length ? keys : defaultNormalKeybindings[action];
}

export function leaderKeys(
	config: KeyBindings,
	action: LeaderAction,
): readonly string[] {
	const keys = config.leaderKeybindings[action];

	return keys.length ? keys : defaultLeaderKeybindings[action];
}

export function leaderPrefix(config: KeyBindings): readonly string[] {
	return config.leaderKey.length ? config.leaderKey : defaultLeaderKey;
}

export function effectiveLeaderBindings(config: KeyBindings): LeaderBindings {
	return {
		toggleView: leaderKeys(config, "toggleView"),
		explain: leaderKeys(config, "explain"),
		quit: leaderKeys(config, "quit"),
		submit: leaderKeys(config, "submit"),
		suggest: leaderKeys(config, "suggest"),
		generate: leaderKeys(config, "generate"),
		history: leaderKeys(config, "history"),
	};
}
