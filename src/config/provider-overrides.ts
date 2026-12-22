export function firstNonblank<A>(
	text: (value: A) => string,
	...keys: (A | undefined)[]
): A | undefined {
	return keys.find((key) => key !== undefined && text(key).trim() !== "");
}

export function mergeProviders<P extends { name: string }>(
	configured: readonly P[],
	overrides: readonly P[],
): P[] {
	const providers = [...configured];

	for (const override of overrides) {
		const index = providers.findIndex((provider) =>
			provider.name === override.name
		);

		if (index < 0) {
			providers.push(override);
		} else {
			providers[index] = { ...providers[index], ...override };
		}
	}

	return providers;
}
