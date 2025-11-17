import React, { Component } from "react";
import * as d3 from "d3";

class InteractiveStreamGraph extends Component {
  componentDidUpdate() {
    const chartData = this.props.csvData;
    console.log("Rendering chart with data:", chartData);

    // Don't render if data is empty
    if (!chartData || chartData.length === 0) {
      return;
    }

    // Define the LLM model names to visualize
    const llmModels = ["GPT-4", "Gemini", "PaLM-2", "Claude", "LLaMA-3.1"];

    // Select SVG and clear previous drawing
    const svg = d3.select(".svg_parent");
    svg.selectAll("*").remove();

    const outerWidth = 600;
    const outerHeight = 500;
    const margin = { top: 40, right: 150, bottom: 60, left: 60 };
    const width = outerWidth - margin.left - margin.right;
    const height = outerHeight - margin.top - margin.bottom;

    svg.attr("width", outerWidth).attr("height", outerHeight);

    const g = svg
      .append("g")
      .attr("transform", "translate(" + margin.left + "," + margin.top + ")");

    // Colors for each model
    const colors = {
      "GPT-4": "#e41a1c",
      Gemini: "#377eb8",
      "PaLM-2": "#4daf4a",
      Claude: "#984ea3",
      "LLaMA-3.1": "#ff7f00"
    };

    // Parse and prepare data
    const parse1 = d3.timeParse("%Y-%m-%d");
    const parse2 = d3.timeParse("%Y-%m");
    const parse3 = d3.timeParse("%b %Y");

    const data = chartData
      .map(d => {
        const dateStr = d.Date || d.date;
        const dt =
          parse1(dateStr) ||
          parse2(dateStr) ||
          parse3(dateStr) ||
          new Date(dateStr);

        const row = { Date: dt };
        llmModels.forEach(k => {
          row[k] = +d[k];
        });
        return row;
      })
      .sort((a, b) => a.Date - b.Date);

    // Streamgraph scales and stack
    const x = d3
      .scaleTime()
      .domain(d3.extent(data, d => d.Date))
      .range([0, width]);

    const stack = d3
      .stack()
      .keys(llmModels)
      .offset(d3.stackOffsetWiggle)
      .order(d3.stackOrderNone);

    const layers = stack(data);
    const orderedModels = [...layers].reverse().map(layer => layer.key);

    const y = d3
      .scaleLinear()
      .domain([
        d3.min(layers, layer => d3.min(layer, d => d[0])),
        d3.max(layers, layer => d3.max(layer, d => d[1]))
      ])
      .range([height, 0]);

    const area = d3
      .area()
      .x(d => x(d.data.Date))
      .y0(d => y(d[0]))
      .y1(d => y(d[1]))
      .curve(d3.curveCatmullRom);

    // Axes
    const xAxis = d3
      .axisBottom(x)
      .ticks(6)
      .tickFormat(d3.timeFormat("%b %Y"));

    const yAxis = d3.axisLeft(y).ticks(4).tickFormat(d3.format(".2s"));

    g.append("g")
      .attr("transform", "translate(0," + (height + 10) + ")")
      .attr("class", "axis")
      .call(xAxis)
      .selectAll("text")
      .attr("transform", "rotate(-30)")
      .style("text-anchor", "end");

    const yAxisGroup = g.append("g")
      .attr("class", "axis")
      .call(yAxis);

    yAxisGroup.select("path").attr("d", `M0,0 V${height + 10}`);  

    // Time series for tooltip mini bar chart
    const modelTimeSeries = {};
    llmModels.forEach(key => {
      modelTimeSeries[key] = data.map(d => ({
        date: d.Date,
        value: d[key]
      }));
    });

    // Tooltip div
    let tooltip = d3.select("#stream-tooltip");
    if (tooltip.empty()) {
      tooltip = d3
        .select("body")
        .append("div")
        .attr("id", "stream-tooltip")
        .style("position", "absolute")
        .style("pointer-events", "none")
        .style("background", "white")
        .style("border", "1px solid #ccc")
        .style("padding", "8px")
        .style("font-size", "11px")
        .style("box-shadow", "0 2px 6px rgba(0,0,0,0.2)")
        .style("opacity", 0);
    }

    function showTooltip(event, modelName) {
      const series = modelTimeSeries[modelName];

      tooltip
        .style("opacity", 1)
        .style("left", event.pageX + 15 + "px")
        .style("top", event.pageY - 20 + "px");

      tooltip.selectAll("*").remove();

      const ttWidth = 240;
      const ttHeight = 180;
      const m = { top: 22, right: 18, bottom: 55, left: 40 };
      const innerW = ttWidth - m.left - m.right;
      const innerH = ttHeight - m.top - m.bottom;

      const svgTT = tooltip
        .append("svg")
        .attr("width", ttWidth)
        .attr("height", ttHeight);

      const gTT = svgTT
        .append("g")
        .attr("transform", "translate(" + m.left + "," + m.top + ")");

      const formatLabel = d3.timeFormat("%b %y");
      const labels = series.map(d => formatLabel(d.date));

      const xBar = d3
        .scaleBand()
        .domain(labels)
        .range([0, innerW])
        .padding(0.15);

      const yBar = d3
        .scaleLinear()
        .domain([0, d3.max(series, d => d.value)])
        .nice()
        .range([innerH, 0]);

      const xAxisBar = d3.axisBottom(xBar).tickSizeOuter(0);
      const yAxisBar = d3.axisLeft(yBar).ticks(4);

      gTT
        .append("g")
        .attr("transform", "translate(0," + innerH + ")")
        .call(xAxisBar)
        .selectAll("text")
        .attr("transform", "rotate(-45)")
        .style("text-anchor", "end");

      gTT.append("g").call(yAxisBar);

      gTT
        .selectAll("rect")
        .data(series)
        .enter()
        .append("rect")
        .attr("x", d => xBar(formatLabel(d.date)))
        .attr("y", d => yBar(d.value))
        .attr("width", xBar.bandwidth())
        .attr("height", d => innerH - yBar(d.value))
        .attr("fill", colors[modelName]);
    }

    function hideTooltip() {
      tooltip.style("opacity", 0);
    }

    // Streamgraph layers with hover
    g.selectAll(".layer")
      .data(layers)
      .enter()
      .append("path")
      .attr("class", "layer")
      .attr("fill", layer => colors[layer.key])
      .attr("d", area)
      .style("opacity", 0.9)
      .style("cursor", "pointer")
      .on("mousemove", (event, layer) => {
        showTooltip(event, layer.key);
      })
      .on("mouseout", hideTooltip);

    // Legend outside the graph
    const legend = svg
      .append("g")
      .attr(
        "transform",
        "translate(" + (margin.left + width + 10) + "," + margin.top + ")"
      );

    const legendItem = legend
      .selectAll(".legend-item")
      .data(orderedModels)
      .enter()
      .append("g")
      .attr("class", "legend-item")
      .attr("transform", (d, i) => "translate(0," + i * 20 + ")");

    legendItem
      .append("rect")
      .attr("width", 14)
      .attr("height", 14)
      .attr("rx", 3)
      .attr("ry", 3)
      .attr("fill", d => colors[d]);

    legendItem
      .append("text")
      .attr("x", 20)
      .attr("y", 11)
      .style("font-size", "12px")
      .text(d => d);
  }

  render() {
    return (
      <svg style={{ width: 600, height: 500 }} className="svg_parent"></svg>
    );
  }
}

export default InteractiveStreamGraph;
