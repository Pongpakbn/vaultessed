import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";

/** Starts OpenTelemetry tracing. Exports to OTEL_EXPORTER_OTLP_ENDPOINT (e.g. http://localhost:4318). */
export function startTelemetry(serviceName = process.env.OTEL_SERVICE_NAME ?? "vaultessed") {
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({ [ATTR_SERVICE_NAME]: serviceName }),
    traceExporter: new OTLPTraceExporter(), // endpoint and headers come from the standard OTEL_* env vars
    instrumentations: [new PgInstrumentation()],
  });
  sdk.start();
  return sdk;
}
