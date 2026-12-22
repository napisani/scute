import { expect, test } from "bun:test";
import { buildManPageContext } from "../src/core/manpage/index.ts";

const manual = {
	command: "example",
	fullText: "Example formats data.\n\nA second paragraph explains a flag.",
	name: "example - formats data",
};

test("a zero-character budget produces no manual context", () => {
	expect(buildManPageContext(manual, [], { maxChars: 0 })).toBe("");
});
