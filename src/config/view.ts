import { Schema } from "effect";
import { createContext, useContext } from "react";
import { type Config, ConfigSchema } from "./schema";

export {
	leaderKeys as getLeaderKeys,
	leaderPrefix as getLeaderKey,
	normalKeys as getNormalKeys,
} from "./key-bindings";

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
