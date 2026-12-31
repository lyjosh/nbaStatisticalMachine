import { lazy, Suspense, type ComponentProps } from "react";

const ChartPanel = lazy(() => import("./ChartPanel"));

export default function Chart(props: ComponentProps<typeof ChartPanel>) {
  return (
    <Suspense
      fallback={
        <section className="panel chart-panel" aria-busy="true">
          <h2>{props.title}</h2>
          <div
            role="status"
            aria-label="Loading chart"
            style={{ height: props.height ?? 300 }}
          />
        </section>
      }
    >
      <ChartPanel {...props} />
    </Suspense>
  );
}
