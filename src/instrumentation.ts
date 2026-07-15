import { opentelemetry } from '@elysia/opentelemetry'
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-node'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'

// NOTE: in Setup B (collector as buffer), the app talks only to the
// collector, which handles auth to OpenObserve itself. No headers needed
// here — but we still support them in case you point this at an endpoint
// that requires auth directly.
const otlpHeaders: Record<string, string> = {}
const rawHeader = process.env.OTEL_EXPORTER_OTLP_TRACES_HEADERS
if (rawHeader) {
	// IMPORTANT: split only on the FIRST '=' — base64 values end in '='
	// padding, so a naive .split('=') truncates and corrupts the header.
	const separatorIndex = rawHeader.indexOf('=')
	const key = rawHeader.slice(0, separatorIndex)
	const value = rawHeader.slice(separatorIndex + 1)
	otlpHeaders[key] = value
}

export const instrumentation = opentelemetry({
	serviceName: process.env.OTEL_SERVICE_NAME ?? 'elysia-app',
	spanProcessors: [
		new BatchSpanProcessor(
			new OTLPTraceExporter({
				url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT,
				headers: otlpHeaders
			})
		)
	]
})
