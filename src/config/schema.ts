import { Effect, Schema } from "effect";
import {
	DEFAULT_MAX_TOKENS,
	DEFAULT_TEMPERATURE,
	SUPPORTED_PROVIDERS,
} from "../core/constants";

export const ProviderName = Schema.Literals(SUPPORTED_PROVIDERS);

const Provider = Schema.Struct({
	name: ProviderName,
	apiKey: Schema.optional(Schema.RedactedFromValue(Schema.String)),
	baseUrl: Schema.optional(Schema.String),
});

const Prompt = Schema.Struct({
	provider: Schema.optional(ProviderName),
	model: Schema.optional(Schema.String),
	temperature: Schema.Number.check(Schema.isFinite()).pipe(
		Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_TEMPERATURE)),
	),
	maxTokens: Schema.Number.check(Schema.isFinite()).pipe(
		Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_MAX_TOKENS)),
	),
	userPrompt: Schema.optional(Schema.String),
	systemPromptOverride: Schema.optional(Schema.String),
});

const PromptOverride = Schema.Struct({
	provider: Schema.optional(ProviderName),
	model: Schema.optional(Schema.String),
	temperature: Schema.optional(Schema.Number.check(Schema.isFinite())),
	maxTokens: Schema.optional(Schema.Number.check(Schema.isFinite())),
	userPrompt: Schema.optional(Schema.String),
	systemPromptOverride: Schema.optional(Schema.String),
}).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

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

function keys(fallback: readonly string[]) {
	return Schema.Array(Schema.String).pipe(
		Schema.withDecodingDefaultKey(Effect.succeed(fallback)),
	);
}

const NormalKeybindings = Schema.Struct({
	up: keys(defaultNormalKeybindings.up),
	down: keys(defaultNormalKeybindings.down),
	left: keys(defaultNormalKeybindings.left),
	right: keys(defaultNormalKeybindings.right),
	wordForward: keys(defaultNormalKeybindings.wordForward),
	wordBackward: keys(defaultNormalKeybindings.wordBackward),
	lineStart: keys(defaultNormalKeybindings.lineStart),
	lineEnd: keys(defaultNormalKeybindings.lineEnd),
	firstToken: keys(defaultNormalKeybindings.firstToken),
	lastToken: keys(defaultNormalKeybindings.lastToken),
	appendLine: keys(defaultNormalKeybindings.appendLine),
	insert: keys(defaultNormalKeybindings.insert),
	append: keys(defaultNormalKeybindings.append),
	change: keys(defaultNormalKeybindings.change),
	delete: keys(defaultNormalKeybindings.delete),
	deleteLine: keys(defaultNormalKeybindings.deleteLine),
	exitInsert: keys(defaultNormalKeybindings.exitInsert),
	save: keys(defaultNormalKeybindings.save),
}).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

const LeaderKeybindings = Schema.Struct({
	explain: keys(defaultLeaderKeybindings.explain),
	toggleView: keys(defaultLeaderKeybindings.toggleView),
	quit: keys(defaultLeaderKeybindings.quit),
	submit: keys(defaultLeaderKeybindings.submit),
	suggest: keys(defaultLeaderKeybindings.suggest),
	generate: keys(defaultLeaderKeybindings.generate),
	history: keys(defaultLeaderKeybindings.history),
}).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

const TokenColors = Schema.Struct({
	command: color("#A6E3A1"),
	option: color("#FAB387"),
	argument: color("#89B4FA"),
	assignment: color("#CBA6F7"),
	pipe: color("#94E2D5"),
	controlOperator: color("#F38BA8"),
	redirect: color("#CDD6F4"),
	unknown: color("#6C7086"),
}).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

function color(fallback: string) {
	return Schema.String.pipe(
		Schema.withDecodingDefaultKey(Effect.succeed(fallback)),
	);
}

const Theme = Schema.Struct({
	tokenColors: TokenColors,
	tokenDescription: color("#CDD6F4"),
	markerColor: color("#CDD6F4"),
	modeInsertColor: color("#A6E3A1"),
	modeNormalColor: color("#6C7086"),
	errorColor: color("#F38BA8"),
	hintLabelColor: color("#6C7086"),
	cursorColor: color("#F5E0DC"),
}).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

export const ShellKeybindingActions = ["build"] as const;

export type ShellKeybindingAction = (typeof ShellKeybindingActions)[number];

const NonEmptyKey = Schema.String.check(Schema.isMinLength(1));
export const defaultShellBuildKeys = ["Ctrl+E"];

export const ConfigSchema = Schema.Struct({
	viewMode: Schema.Literals(["horizontal", "vertical"]).pipe(
		Schema.withDecodingDefaultKey(Effect.succeed("horizontal")),
	),
	clipboardCommand: Schema.optional(Schema.String),
	historyCommand: Schema.optional(Schema.String),
	providers: Schema.Array(Provider).pipe(
		Schema.withDecodingDefaultKey(Effect.succeed([])),
	),
	normalKeybindings: NormalKeybindings,
	leaderKeybindings: LeaderKeybindings,
	leaderKey: keys(["space"]),
	theme: Theme,
	shellKeybindings: Schema.Struct({
		build: Schema.optional(
			Schema.Union([NonEmptyKey, Schema.Array(NonEmptyKey)]),
		),
	}).pipe(
		Schema.withDecodingDefaultKey(
			Effect.succeed({ build: defaultShellBuildKeys }),
		),
	),
	promptDefaults: Prompt.pipe(
		Schema.withDecodingDefaultKey(Effect.succeed({})),
	),
	prompts: Schema.Struct({
		explain: PromptOverride,
		suggest: PromptOverride,
		generate: PromptOverride,
		describeTokens: PromptOverride,
	}).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
});

export type Config = typeof ConfigSchema.Type;

export type PromptName = keyof Config["prompts"];

export type ProviderConfig = Config["providers"][number];

export type NormalKeybindingAction = keyof Config["normalKeybindings"];

export type LeaderKeybindingAction = keyof Config["leaderKeybindings"];

export type ThemeColorAttribute = Exclude<keyof Config["theme"], "tokenColors">;
