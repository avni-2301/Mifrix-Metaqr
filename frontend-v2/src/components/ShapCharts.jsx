import React, { useState } from "react";

const TOP_FEATURES = 15;
const clean = (name) => String(name ?? "").replace(/_/g, " ");
const fmt = (value) => Number(value).toFixed(4);
const signed = (value) => `${value > 0 ? "+" : ""}${fmt(value)}`;

function DivergingRow({ row, max }) {
  const positive = row.value > 0;
  const bar = (
    <div className="relative h-7 rounded-md bg-teal-50/60">
      <div className={`absolute inset-y-0 ${positive ? "left-0 rounded-r-md" : "right-0 rounded-l-md"}`} style={{
        width: `${Math.abs(row.value) / max * 100}%`,
        background: positive ? "linear-gradient(90deg, #5EEAD4 0%, #14B8A6 100%)" : "linear-gradient(270deg, #5EEAD4 0%, #14B8A6 100%)",
      }} />
    </div>
  );
  const label = (
    <div className={`flex items-center gap-2 px-3 text-sm text-gray-900 ${positive ? "justify-end text-right" : "justify-start text-left"}`}>
      {positive ? <>
        <span className="min-w-0 break-words font-medium">{clean(row.name)}</span>
        <span className="shrink-0 font-semibold tabular-nums text-teal-900">{signed(row.value)}</span>
      </> : <>
        <span className="shrink-0 font-semibold tabular-nums text-teal-900">{signed(row.value)}</span>
        <span className="min-w-0 break-words font-medium">{clean(row.name)}</span>
      </>}
    </div>
  );
  return (
    <div className="grid grid-cols-2 items-center min-h-9 py-0.5" title={`${clean(row.name)} — ${signed(row.value)}`}>
      <div className="pr-px">{positive ? label : bar}</div>
      <div className="pl-px">{positive ? bar : label}</div>
    </div>
  );
}

function LeftAnchoredRow({ row, rank, max }) {
  return (
    <div className="relative min-h-9 rounded-lg border border-teal-100 bg-teal-50 overflow-hidden" title={`${clean(row.name)} — ${signed(row.value)}`}>
      <div className="absolute inset-y-0 left-0 rounded-r-lg" style={{
        width: `${Math.abs(row.value) / max * 100}%`,
        background: "linear-gradient(90deg, #5EEAD4 0%, #14B8A6 100%)",
      }} />
      <div className="relative min-h-9 flex items-center gap-3 px-3 py-2 text-sm text-gray-900">
        <span className="w-5 shrink-0 text-xs font-semibold text-teal-900/70">{rank}</span>
        <span className="flex-1 min-w-0 break-words font-medium">{clean(row.name)}</span>
        <span className="shrink-0 font-semibold tabular-nums">{signed(row.value)}</span>
      </div>
    </div>
  );
}

function ShapDivergingChart({ up, down, max }) {
  const [showAll, setShowAll] = useState(false);
  const [direction, setDirection] = useState("both");
  const shownUp = direction === "negative" ? [] : up;
  const shownDown = direction === "positive" ? [] : down;
  const visibleUp = showAll ? shownUp : shownUp.slice(0, TOP_FEATURES);
  const visibleDown = showAll ? shownDown : shownDown.slice(0, TOP_FEATURES);
  const total = shownUp.length + shownDown.length;
  const hidden = shownUp.length > TOP_FEATURES || shownDown.length > TOP_FEATURES;
  const toggle = (value) => `px-3 py-1.5 rounded-full border text-sm font-semibold transition ${direction === value ? "bg-[#004542] border-[#004542] text-white shadow-sm" : "bg-white border-teal-200 text-teal-900 hover:border-[#0CB8A8]"}`;
  return (
    <section className="min-w-0 rounded-xl border border-teal-100 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#004542] text-white">
        <h3 className="font-semibold">Top Explainable Features</h3>
        <span className="text-xs text-teal-100">Showing {visibleUp.length + visibleDown.length} of {total}</span>
      </div>
      <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-teal-100" role="group" aria-label="Filter SHAP contributions">
        <button type="button" aria-pressed={direction === "negative"} onClick={() => setDirection("negative")} className={toggle("negative")}>← Negative SHAP contributions ({down.length})</button>
        <button type="button" aria-pressed={direction === "both"} onClick={() => setDirection("both")} className={toggle("both")}>Both</button>
        <button type="button" aria-pressed={direction === "positive"} onClick={() => setDirection("positive")} className={toggle("positive")}>Positive SHAP contributions ({up.length}) →</button>
      </div>
      {total === 0 && <p className="text-sm text-gray-500 py-4 text-center">No {direction} contributions in the returned features.</p>}
      {direction === "both" ? <>
        <div className="relative">
          <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-teal-700/40" aria-hidden="true" />
          <div className="relative space-y-1">
            {visibleUp.map(row => <DivergingRow key={row.name} row={row} max={max} />)}
            {[...visibleDown].reverse().map(row => <DivergingRow key={row.name} row={row} max={max} />)}
          </div>
        </div>
        <div className="text-center text-xs text-gray-500 mt-1">0</div>
      </> : (
        <div className="space-y-1.5">
          {(direction === "positive" ? visibleUp : visibleDown).map((row, index) => <LeftAnchoredRow key={row.name} row={row} rank={index + 1} max={max} />)}
        </div>
      )}
      {hidden && <button type="button" onClick={() => setShowAll(v => !v)} className="mt-3 text-sm font-medium text-[#007d73] hover:underline">{showAll ? "Show top 15 per side only" : `Show all ${total} features`}</button>}
      </div>
    </section>
  );
}

export const SampleShapChart = ({ features = [], sampleIds, sample, onSampleChange, diseaseLabel, loading, error }) => {
  const all = features.filter(item => item.shap_value != null && Number.isFinite(Number(item.shap_value))).map(item => ({ name: item.feature, value: Number(item.shap_value) }));
  const up = all.filter(row => row.value > 0).sort((a, b) => b.value - a.value);
  const down = all.filter(row => row.value < 0).sort((a, b) => a.value - b.value);
  const max = Math.max(...all.map(row => Math.abs(row.value)), 1e-12);
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-5">
        {sampleIds.map(id => <button key={id} type="button" aria-pressed={id === sample} onClick={() => onSampleChange(id)} className={`px-3 py-1.5 rounded-full border text-sm transition ${id === sample ? "bg-[#004542] border-[#004542] text-white shadow-sm" : "bg-white border-gray-200 text-gray-700 hover:border-[#0CB8A8]"}`}>{id}</button>)}
      </div>
      {loading ? <p className="text-sm text-gray-600">Loading sample SHAP explanations…</p> : error ? <p className="text-sm text-red-700">{error}</p> : !all.length ? <p className="text-sm text-gray-600">Sample SHAP explanations are not available for {sample || "this sample"}.</p> : (
        <>
          <h3 className="font-semibold text-gray-900">SHAP contributions for {sample} · {diseaseLabel}</h3>
          <p className="text-sm text-gray-600 mb-5">Bars extend right of the centre line for positive contributions and left for negative contributions. Bar lengths use the same absolute SHAP scale. Showing the strongest returned features; zero contributions are omitted.</p>
          <ShapDivergingChart up={up} down={down} max={max} />
        </>
      )}
    </div>
  );
};
