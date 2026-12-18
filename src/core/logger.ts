import { DateTime, Effect, FileSystem } from "effect";
import { Settings } from "../config";
import { privateCacheFile } from "./private-cache";

export type TracePayload = Record<string, string | number | boolean | null>;

export const logDebug = Effect.fnUntraced(function* (message: string) {
	yield* writeDebug("scute.log", message);
});

export function logTrace(event: string, payload: TracePayload = {}) {
	return writeDebug("scute-trace.log", `[${event}] ${JSON.stringify(payload)}`);
}

const writeDebug = Effect.fnUntraced(function* (file: string, message: string) {
	const settings = yield* Settings;

	if (!settings.debug) {
		return;
	}

	const fs = yield* FileSystem.FileSystem;
	const now = yield* DateTime.now;
	const entry = `[${DateTime.formatIso(now)}] ${message.slice(0, 4000)}\n`;

	yield* privateCacheFile(file).pipe(
		Effect.flatMap((filename) =>
			fs.writeFileString(filename, entry, {
				flag: "a",
				mode: 0o600,
			}),
		),
		Effect.ignore,
	);
});
