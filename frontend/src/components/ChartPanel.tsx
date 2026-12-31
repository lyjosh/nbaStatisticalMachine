import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart, RadarChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  RadarComponent,
  DataZoomComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import { Download, Maximize2 } from "lucide-react";
import { Button } from "./ui/button";
echarts.use([
  BarChart,
  LineChart,
  RadarChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  RadarComponent,
  DataZoomComponent,
  SVGRenderer,
]);

export default function Chart({
  option,
  title,
  subtitle,
  height = 300,
  empty = false,
}: {
  option: EChartsOption;
  title: string;
  subtitle?: string;
  height?: number;
  empty?: boolean;
}) {
  const element = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLElement>(null),
    instance = useRef<echarts.ECharts | null>(null);
  useEffect(() => {
    if (!element.current || empty) return;
    const chart = echarts.init(element.current, undefined, { renderer: "svg" });
    instance.current = chart;
    chart.setOption({
      animation: false,
      color: ["#2973cf", "#d18428", "#209b84", "#a16cc4", "#cc657d"],
      textStyle: { fontFamily: "inherit", color: "#8993a2" },
      ...option,
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [option, empty]);
  function download() {
    if (!instance.current) return;
    const a = document.createElement("a");
    a.href = instance.current.getDataURL({ type: "svg" });
    a.download = `${title}.svg`;
    a.click();
  }
  return (
    <section className="panel chart-panel" ref={panel}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="row">
          <Button
            variant="ghost"
            aria-label={`Export ${title}`}
            onClick={download}
            disabled={empty}
          >
            <Download size={15} />
          </Button>
          <Button
            variant="ghost"
            aria-label={`Fullscreen ${title}`}
            onClick={() => panel.current?.requestFullscreen?.()}
          >
            <Maximize2 size={15} />
          </Button>
        </div>
      </div>
      {empty ? (
        <div className="empty chart-empty">
          No observations imported for this view.
        </div>
      ) : (
        <div
          ref={element}
          role="img"
          aria-label={title}
          style={{ height, width: "100%" }}
        />
      )}
    </section>
  );
}
