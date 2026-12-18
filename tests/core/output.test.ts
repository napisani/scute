import { describe, expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Effect, FileSystem, Path, Sink, Stdio } from "effect";
import { Settings } from "../../src/config";
import { emitOutput, resolveClipboardCommand } from "../../src/core/output";
import { testHome, testSettings } from "../utils/settings";

function captureOutput() {
	const stdout: Array<string | Uint8Array> = [];
	const stderr: Array<string | Uint8Array> = [];

	function append(chunks: Array<string | Uint8Array>) {
		return Sink.forEachArray((batch: readonly (string | Uint8Array)[]) =>
			Effect.sync(() => {
				chunks.push(...batch);
			}),
		);
	}

	const stdio = Stdio.layerTest({
		stdout: () => append(stdout),
		stderr: () => append(stderr),
	});

	return { stdout, stderr, stdio };
}

describe("emitOutput", () => {
	for (const input of ["hello", "hello\n"]) {
		it(`writes one trailing newline for ${JSON.stringify(input)}`, () =>
			Effect.runPromise(
				Effect.gen(function* () {
					const captured = captureOutput();

					yield* emitOutput(input).pipe(
						Effect.provide(captured.stdio),
						Effect.provideService(Settings, testSettings()),
					);

					expect(captured.stdout).toEqual(["hello\n"]);
					expect(captured.stderr).toEqual(["hello\n"]);
				}).pipe(Effect.provide(BunServices.layer)),
			));
	}

	it("writes only to the file channel and copies stdin without an added newline", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const home = yield* testHome;
				const fs = yield* FileSystem.FileSystem;
				const path = yield* Path.Path;
				const file = path.join(home, "output");
				const clipboard = path.join(home, "clipboard");

				const settings = testSettings(
					{ clipboardCommand: `/bin/cat > '${clipboard}'` },
					{ SCUTE_OUTPUT_FILE: file },
					home,
				);

				const captured = captureOutput();

				yield* emitOutput("hello from file").pipe(
					Effect.provide(captured.stdio),
					Effect.provideService(Settings, settings),
				);

				expect(yield* fs.readFileString(file)).toBe("hello from file\n");
				expect(yield* fs.readFileString(clipboard)).toBe("hello from file");
				expect(captured.stdout).toEqual([]);
				expect(captured.stderr).toEqual(["(Copied to clipboard!)\n"]);
			}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
		));

	it("does not report a copy when the configured helper exits unsuccessfully", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const captured = captureOutput();
				const settings = testSettings({ clipboardCommand: "exit 1" });

				yield* emitOutput("hello").pipe(
					Effect.provide(captured.stdio),
					Effect.provideService(Settings, settings),
				);

				expect(captured.stdout).toEqual(["hello\n"]);
				expect(captured.stderr).toEqual(["hello\n"]);
			}).pipe(Effect.provide(BunServices.layer)),
		));
});

describe("resolveClipboardCommand", () => {
	for (const [input, output] of [
		[undefined, null],
		["", null],
		["pbcopy", "pbcopy"],
		["xclip -selection clipboard", "xclip -selection clipboard"],
	] as const) {
		it(`resolves ${JSON.stringify(input)} without spawning a probe`, () =>
			Effect.runPromise(
				Effect.gen(function* () {
					expect(yield* resolveClipboardCommand(input ?? undefined)).toBe(
						output,
					);
				}).pipe(Effect.provide(BunServices.layer)),
			));
	}

	it("detects a known auto helper without executing the clipboard command", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const result = yield* resolveClipboardCommand("auto");

				if (process.platform === "darwin") {
					expect(result).toBe("pbcopy");
				} else {
					expect([
						null,
						"xclip -selection clipboard",
						"xsel --clipboard --input",
						"wl-copy",
					]).toContain(result);
				}
			}).pipe(Effect.provide(BunServices.layer)),
		));
});
