import { describe, expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Effect } from "effect";
import { extractManSections, getManPage } from "../src/core/manpage";

const commands = ["ls", "cat", "grep"];

describe("man page parsing", () => {
	for (const command of commands) {
		it(`parses options for ${command}`, () =>
			Effect.runPromise(
				Effect.gen(function* () {
					const page = yield* getManPage(command);
					expect(page).not.toBeNull();
					const sections = extractManSections(command, page ?? "");
					expect(sections.parsedOptions).toBeDefined();
					expect(sections.parsedOptions?.length ?? 0).toBeGreaterThan(0);
				}).pipe(Effect.provide(BunServices.layer)),
			));
	}

	it("strips OSC hyperlinks and styling from GNU options", () => {
		const text =
			"DESCRIPTION\n     \u001b]8;;https://example.test\u001b\\\u001b[1m-b, --number-nonblank\u001b[0m\u001b]8;;\u001b\\  number nonempty lines";

		expect(extractManSections("cat", text).parsedOptions).toEqual([
			{
				short: "-b",
				long: "--number-nonblank",
				description: "number nonempty lines",
			},
		]);
	});
});
