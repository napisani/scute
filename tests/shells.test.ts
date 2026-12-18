import { describe, expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Effect, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import {
	buildParsedCommand,
	initScripts,
	joinTokens,
	parseTokens,
	rebuildParsedCommandFromTokens,
	tokenizeInput,
} from "../src/core/shells";
import { supportedShells } from "../src/core/shells/common";
import { testSettings } from "./utils/settings";

describe("shell parsing", () => {
	for (const shell of supportedShells) {
		it(`identifies ${shell} and exposes readline input`, () => {
			const env = { SCUTE_SHELL: shell, SHELL: `/bin/${shell}` };
			const settings = testSettings({}, { ...env, READLINE_LINE: "ls -la" });

			expect(settings.shell).toBe(shell);
			expect(settings.environment.READLINE_LINE).toBe("ls -la");
			expect(testSettings({}, env).environment.READLINE_LINE).toBeUndefined();
		});
	}

	it("preserves quotes and escapes when joining and rebuilding", () => {
		const command = 'echo "test" && echo foo\\ bar';
		const tokens = tokenizeInput(command);

		expect(tokenizeInput('echo "hello world"')).toEqual([
			"echo",
			'"hello world"',
		]);
		expect(tokens).toEqual(["echo", '"test"', "&&", "echo", "foo\\ bar"]);
		expect(joinTokens(tokens)).toBe(command);
		expect(rebuildParsedCommandFromTokens(tokens)).toEqual(
			buildParsedCommand(command),
		);
	});

	it("parses options and arguments", () => {
		const parsed = parseTokens(tokenizeInput("grep -f file pattern"));

		expect(parsed.map((token) => token.type)).toEqual([
			"command",
			"option",
			"argument",
			"argument",
		]);
		expect(parsed[1]).toMatchObject({ value: "-f" });
		expect(parsed[2]).toMatchObject({ value: "file" });
		expect(parsed[3]).toMatchObject({ value: "pattern" });
	});

	it("parses pipes, control operators, and redirects", () => {
		const parsed = parseTokens(
			tokenizeInput("cat file | grep foo && echo done > out.txt"),
		);

		expect(parsed.map((token) => token.type)).toEqual([
			"command",
			"argument",
			"pipe",
			"command",
			"argument",
			"controlOperator",
			"command",
			"argument",
			"redirect",
			"argument",
		]);
	});
});

describe("shell init scripts", () => {
	for (const shell of ["bash", "sh"] as const) {
		it(`does not run ${shell} keybindings in non-interactive shells`, () =>
			Effect.runPromise(
				Effect.gen(function* () {
					const script = initScripts[shell]({ build: ["Ctrl+E"] });
					const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

					const child = yield* spawner.spawn(
						ChildProcess.make(shell, ["-c", script]),
					);

					expect(script).toContain(`bind -x '"\\C-e": _scute_build'`);
					expect(yield* Stream.mkString(Stream.decodeText(child.all))).toBe("");
					expect(Number(yield* child.exitCode)).toBe(0);
				}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
			));
	}
});
