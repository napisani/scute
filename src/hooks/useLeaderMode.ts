import { useCallback, useMemo, useRef, useState } from "react";
import { effectiveLeaderBindings, leaderPrefix } from "../config/key-bindings";
import { useViewConfig } from "../config/view";
import type { TracePayload } from "../core/logger";
import {
	hasModifierKey,
	type KeyboardKey,
	normalizeKeyId,
} from "../utils/keyboard";
import type { ViewMode } from "./useVimMode";
import { leaderDecision } from "./leader-decision";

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
	const leaderKeys = leaderPrefix(config);
	const bindings = useMemo(() => effectiveLeaderBindings(config), [config]);

	const resetLeader = useCallback(() => {
		leaderPending.current = false;
		setLeaderActive(false);
	}, []);

	const handleLeaderKey = useCallback(
		(key: KeyboardKey) => {
			const keyId = normalizeKeyId(key);
			const traceLeader = (event: string) => trace?.(event, { via: "leader" });

			const decision = leaderDecision(
				leaderPending.current,
				keyId,
				hasModifierKey(key),
				leaderKeys,
				bindings,
			);

			if (decision === "pass") {
				return false;
			}

			if (decision === "activate") {
				// Multiple terminal key events can arrive before React commits.
				leaderPending.current = true;
				setLeaderActive(true);

				return true;
			}

			resetLeader();

			switch (decision) {
				case "toggleView": {
					const nextMode = viewMode === "list" ? "annotated" : "list";
					trace?.("vim:toggleView", {
						from: viewMode,
						to: nextMode,
						via: "leader",
					});
					setViewMode(nextMode);
					break;
				}

				case "explain":
					traceLeader("vim:loadDescriptions");
					loadDescriptions();
					break;
				case "quit":
					onExit?.(false);
					break;
				case "submit":
					onExit?.(true);
					break;
				case "suggest":
					traceLeader("vim:suggest:enter");
					onSuggest?.();
					break;
				case "generate":
					traceLeader("vim:generate:enter");
					onGenerate?.();
					break;
				case "history":
					traceLeader("vim:history:enter");
					onHistory?.();
					break;
				case "cancel":
					break;
			}

			return true;
		},
		[
			bindings,
			resetLeader,
			leaderKeys,
			loadDescriptions,
			onExit,
			onGenerate,
			onHistory,
			onSuggest,
			setViewMode,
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
