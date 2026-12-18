import { Schema } from "effect";
import { createContext, useContext } from "react";
import {
	type Config,
	ConfigSchema,
	defaultLeaderKeybindings,
	defaultNormalKeybindings,
	type LeaderKeybindingAction,
	type NormalKeybindingAction,
} from "./schema";

export type ViewConfig = Pick<
	Config,
	"viewMode" | "theme" | "normalKeybindings" | "leaderKeybindings" | "leaderKey"
>;

export const ViewConfigContext = createContext<ViewConfig>(
	Schema.decodeUnknownSync(ConfigSchema)({}),
);

export function useViewConfig() {
	return useContext(ViewConfigContext);
}

export function getNormalKeys(
	config: ViewConfig,
	action: NormalKeybindingAction,
) {
	const keys = config.normalKeybindings[action];

	return keys.length ? keys : defaultNormalKeybindings[action];
}

export function getLeaderKeys(
	config: ViewConfig,
	action: LeaderKeybindingAction,
) {
	const keys = config.leaderKeybindings[action];

	return keys.length ? keys : defaultLeaderKeybindings[action];
}

export function getLeaderKey(config: ViewConfig) {
	return config.leaderKey.length ? config.leaderKey : ["space"];
}
