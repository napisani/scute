import { useCallback, useRef, useState } from "react";
import { getLeaderKey, getLeaderKeys, useViewConfig } from "../config/view";
import type { TracePayload } from "../core/logger";
import {
	hasModifierKey,
	type KeyboardKey,
	normalizeKeyId,
} from "../utils/keyboard";
import type { ViewMode } from "./useVimMode";

export interface UseLeaderModeOptions {
	trace?: (event: string, payload: TracePayload) => void;
	viewMode: ViewMode;
	setViewMode: (mode: ViewMode) => void;
	loadDescriptions: () => void;
	onExit?: (submitted: boolean) => void;
	onSuggest?: () => void;
	onGenerate?: () => void;
	onHistory?: () => void;
}

export interface LeaderModeState {
	leaderActive: boolean;
	handleLeaderKey: (key: KeyboardKey) => boolean;
	resetLeader: () => void;
}

export function useLeaderMode({
	viewMode,
	setViewMode,
	loadDescriptions,
	onExit,
	onSuggest,
	onGenerate,
	onHistory,
	trace,
}: UseLeaderModeOptions): LeaderModeState {
	const config = useViewConfig();
	const [leaderActive, setLeaderActive] = useState(false);
	const leaderPending = useRef(false);
	const leaderKeys = getLeaderKey(config);
	const toggleViewKeys = getLeaderKeys(config, "toggleView");
	const explainKeys = getLeaderKeys(config, "explain");
	const quitKeys = getLeaderKeys(config, "quit");
	const submitKeys = getLeaderKeys(config, "submit");
	const suggestKeys = getLeaderKeys(config, "suggest");
	const generateKeys = getLeaderKeys(config, "generate");
	const historyKeys = getLeaderKeys(config, "history");

	const resetLeader = useCallback(() => {
		leaderPending.current = false;
		setLeaderActive(false);
	}, []);

	const handleLeaderKey = useCallback(
		(key: KeyboardKey) => {
			const keyId = normalizeKeyId(key);
			const traceLeader = (event: string) => trace?.(event, { via: "leader" });

			if (leaderPending.current) {
				resetLeader();

				if (keyId === "escape") {
					return true;
				}

				if (hasModifierKey(key)) {
					return true;
				}

				if (toggleViewKeys.includes(keyId)) {
					const nextMode = viewMode === "list" ? "annotated" : "list";
					trace?.("vim:toggleView", {
						from: viewMode,
						to: nextMode,
						via: "leader",
					});
					setViewMode(nextMode);

					return true;
				}

				if (explainKeys.includes(keyId)) {
					traceLeader("vim:loadDescriptions");
					loadDescriptions();

					return true;
				}

				if (quitKeys.includes(keyId)) {
					onExit?.(false);

					return true;
				}

				if (submitKeys.includes(keyId)) {
					onExit?.(true);

					return true;
				}

				if (suggestKeys.includes(keyId)) {
					traceLeader("vim:suggest:enter");
					onSuggest?.();

					return true;
				}

				if (generateKeys.includes(keyId)) {
					traceLeader("vim:generate:enter");
					onGenerate?.();

					return true;
				}

				if (historyKeys.includes(keyId)) {
					traceLeader("vim:history:enter");
					onHistory?.();

					return true;
				}

				return true;
			}

			if (hasModifierKey(key)) {
				return false;
			}

			if (leaderKeys.includes(keyId)) {
				// Multiple terminal key events can arrive before React commits.
				leaderPending.current = true;
				setLeaderActive(true);

				return true;
			}

			return false;
		},
		[
			explainKeys,
			generateKeys,
			historyKeys,
			resetLeader,
			leaderKeys,
			loadDescriptions,
			onExit,
			onGenerate,
			onHistory,
			onSuggest,
			submitKeys,
			suggestKeys,
			quitKeys,
			setViewMode,
			toggleViewKeys,
			viewMode,
			trace,
		],
	);

	return {
		leaderActive,
		handleLeaderKey,
		resetLeader,
	};
}
