#!/usr/bin/env bun

import { createHash } from "node:crypto";
import { BunRuntime, BunServices } from "@effect/platform-bun";
import {
	Console,
	Effect,
	FileSystem,
	Layer,
	Path,
	Schema,
	Stdio,
} from "effect";
import {
	FetchHttpClient,
	HttpClient,
	HttpClientRequest,
	HttpClientResponse,
} from "effect/http";

const Version = Schema.String.check(
	Schema.isPattern(/^v?[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?$/),
);

const Release = Schema.Struct({
	tag_name: Version,
	assets: Schema.Array(
		Schema.Struct({
			id: Schema.Number,
			name: Schema.String,
			browser_download_url: Schema.String.check(
				Schema.isPattern(
					/^https:\/\/github\.com\/napisani\/scute\/releases\/download\//,
				),
			),
		}),
	),
});

class BrewUpdateError extends Schema.TaggedError<BrewUpdateError>()(
	"BrewUpdateError",
	{ message: Schema.String },
) {}

const fetchRelease = Effect.fn("fetchRelease")(function* (versionArg: string) {
	const suffix =
		versionArg === "latest"
			? "latest"
			: `tags/${versionArg.startsWith("v") ? versionArg : `v${versionArg}`}`;

	const request = HttpClientRequest.get(
		`https://api.github.com/repos/napisani/scute/releases/${suffix}`,
		{
			headers: {
				Accept: "application/vnd.github+json",
				"User-Agent": "scute-update-brew",
			},
		},
	);

	const response = yield* HttpClient.execute(request).pipe(
		Effect.flatMap(HttpClientResponse.filterStatusOk),
	);

	return yield* HttpClientResponse.schemaBodyJson(Release)(response);
}, Effect.timeout("30 seconds"));

function findAsset(
	assets: (typeof Release.Type)["assets"],
	platform: "macos" | "linux",
) {
	return assets.find((asset) => {
		const lower = asset.name.toLowerCase();

		return lower.includes(platform) && lower.endsWith(".tar.gz");
	})?.browser_download_url;
}

const computeSha256 = Effect.fn("computeSha256")(function* (url: string) {
	const response = yield* HttpClient.get(url).pipe(
		Effect.flatMap(HttpClientResponse.filterStatusOk),
	);

	const data = yield* response.arrayBuffer;

	return createHash("sha256").update(new Uint8Array(data)).digest("hex");
}, Effect.timeout("2 minutes"));

export function updateFormula(
	formula: string,
	version: string,
	macSha: string,
	linuxSha: string,
) {
	const replacements = [
		{ pattern: /version "[^"]+"/, replacement: `version "${version}"` },
		{
			pattern: /(on_macos do\s+url "[^"]+"\s+sha256 ")[^"]+("\s+)/,
			replacement: `$1${macSha}$2`,
		},
		{
			pattern: /(on_linux do\s+url "[^"]+"\s+sha256 ")[^"]+("\s+)/,
			replacement: `$1${linuxSha}$2`,
		},
	];

	let updated = formula;

	for (const { pattern, replacement } of replacements) {
		if (!pattern.test(updated)) {
			return Effect.fail(
				new BrewUpdateError({
					message: `Pattern ${pattern} not found in formula`,
				}),
			);
		}

		updated = updated.replace(pattern, replacement);
	}

	return Effect.succeed(updated);
}

const main = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem;
	const path = yield* Path.Path;
	const stdio = yield* Stdio.Stdio;
	const [arg] = yield* stdio.args;

	const versionArg = yield* Schema.decodeUnknownEffect(
		Schema.Union([Version, Schema.Literal("latest")]),
	)(arg).pipe(
		Effect.mapError(
			() =>
				new BrewUpdateError({
					message: "Usage: bun scripts/update-brew.ts <version>|latest",
				}),
		),
	);

	const release = yield* fetchRelease(versionArg);
	const version = release.tag_name.replace(/^v/, "");
	const mac = findAsset(release.assets, "macos");
	const linux = findAsset(release.assets, "linux");

	if (!mac || !linux) {
		return yield* new BrewUpdateError({
			message: "Missing macOS or Linux release asset",
		});
	}

	yield* Console.log(`Downloading assets for ${release.tag_name}…`);

	const [macSha, linuxSha] = yield* Effect.all(
		[computeSha256(mac), computeSha256(linux)],
		{ concurrency: 2 },
	);

	const target = path.resolve(import.meta.dir, "..", "Formula", "scute.rb");
	const formula = yield* fs.readFileString(target);
	const updated = yield* updateFormula(formula, version, macSha, linuxSha);

	yield* fs.writeFileString(target, updated);
	yield* Console.log(
		`Updated Formula/scute.rb -> version ${version}, macOS sha ${macSha}, linux sha ${linuxSha}`,
	);
});

if (import.meta.main) {
	BunRuntime.runMain(
		main.pipe(
			Effect.provide(Layer.merge(BunServices.layer, FetchHttpClient.layer)),
		),
	);
}
