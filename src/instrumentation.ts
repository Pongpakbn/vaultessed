// Next.js calls register() once per server start. Tracing is opt-in: nothing runs unless an OTLP endpoint is set.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.OTEL_EXPORTER_OTLP_ENDPOINT) return;
  const { startTelemetry } = await import("./server/telemetry");
  startTelemetry();
}
