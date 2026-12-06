import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Loader2, Download, AlertCircle } from "lucide-react";

const RISK_THRESHOLD = 0.5;

const fmt = (value) =>
  value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value).toFixed(3) : "—";

const clusterLabel = (point) =>
  point.Cluster == null || point.Cluster === "" || Number(point.Cluster) === 0
    ? "Unassigned" : `Signature ${point.Cluster}`;

const safeFilePart = (value) =>
  String(value ?? "").trim().replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "sample";

// Fetch the file and save it under our own name. The API runs on another
// origin, so the browser ignores the <a download> name and would use the
// server's filename instead.
const saveAs = async (event, url, filename) => {
  event.preventDefault();
  try {
    const response = await axios.get(url, { responseType: "blob" });
    const objectUrl = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch {
    window.location.href = url; // fall back to the server's filename
  }
};

const errorText = (error, fallback) => {
  const detail = error?.response?.data?.detail;
  return (typeof detail === "string" ? detail : "") || fallback;
};

// Requests (and polls) PCA for every disease in `diseases`. The backend caches
// results, so a disease that was already calculated comes back immediately.
const usePcaDiseases = (jobId, apiBase, diseases) => {
  const [store, setStore] = useState({});
  const pollers = useRef({}); // disease -> cancel function
  const finished = useRef({}); // disease -> true once ready / failed / unavailable

  const start = useCallback(
    (disease, retry = false) => {
      const base = `${apiBase}/insights/${jobId}/diseases/${encodeURIComponent(disease)}`;
      let cancelled = false;
      let timer = null;
      let failures = 0;
      const set = (patch) =>
        setStore((current) => ({ ...current, [disease]: { ...(current[disease] || {}), ...patch } }));

      set({ status: "checking", error: null });

      const tick = async (first) => {
        try {
          const response = first
            ? await axios.post(`${base}/compute`, null, { params: retry ? { retry: true } : {} })
            : await axios.get(`${base}/status`);
          if (cancelled) return;
          failures = 0;
          const data = response.data || {};

          // The server forgot the request (e.g. it restarted): ask again.
          if (data.status === "not_started" && !first) {
            timer = window.setTimeout(() => tick(true), 1000);
            return;
          }

          if (data.status === "ready") {
            try {
              const projection = await axios.get(`${base}/projection`);
              if (cancelled) return;
              finished.current[disease] = true;
              set(
                projection.data?.samples?.length
                  ? { status: "ready", data: projection.data }
                  : { status: "unavailable", error: "PCA projection is not available." }
              );
            } catch (error) {
              if (cancelled) return;
              finished.current[disease] = true;
              set({ status: "unavailable", error: errorText(error, "PCA projection is not available.") });
            }
            return;
          }

          if (data.status === "failed") {
            finished.current[disease] = true;
            set({ status: "failed", error: String(data.error || "") });
            return;
          }

          set({ status: data.status, queuePosition: data.queue_position });
          timer = window.setTimeout(() => tick(false), 2000);
        } catch (error) {
          if (cancelled) return;
          failures += 1;
          if (failures >= 5 || [400, 404, 409].includes(error?.response?.status)) {
            finished.current[disease] = true;
            set({ status: "failed", error: errorText(error, "Could not reach the insights service.") });
            return;
          }
          timer = window.setTimeout(() => tick(first), 2000);
        }
      };

      pollers.current[disease] = () => {
        cancelled = true;
        if (timer) window.clearTimeout(timer);
      };
      tick(true);
    },
    [jobId, apiBase]
  );

  const key = diseases.join("|");
  useEffect(() => {
    const wanted = new Set(diseases);
    Object.keys(pollers.current).forEach((disease) => {
      if (!wanted.has(disease)) {
        pollers.current[disease]();
        delete pollers.current[disease];
      }
    });
    diseases.forEach((disease) => {
      if (!pollers.current[disease] && !finished.current[disease]) start(disease);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, start]);

  useEffect(
    () => () => {
      Object.values(pollers.current).forEach((cancel) => cancel());
      pollers.current = {};
    },
    []
  );

  const retry = (disease) => {
    if (pollers.current[disease]) pollers.current[disease]();
    delete pollers.current[disease];
    delete finished.current[disease];
    start(disease, true);
  };

  return { store, retry };
};

const PcaPanel = ({ disease, label, state, flagged, highlightSample, jobId, apiBase, onRetry }) => {
  const status = state?.status || "checking";
  const download = (kind) =>
    `${apiBase}/insights/${jobId}/diseases/${encodeURIComponent(disease)}/download/${kind}`;

  const samples = (state?.data?.samples || []).filter(
    (point) => !highlightSample || String(point.Sample) === String(highlightSample)
  );

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-semibold text-gray-900">{label}</h3>
        <div className="flex items-center gap-2">
          {flagged && (
            <span className="text-xs font-medium px-2 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
              Score above 0.5
            </span>
          )}
          {status === "ready" && (
            <>
              <a href={download("projection_csv")} download className="inline-flex items-center gap-1 text-xs text-[#007d73] hover:underline">
                <Download size={13} /> CSV
              </a>
              {state?.data?.pdf_available && !highlightSample && samples.every((point) => point.plot_available) && (
                <a href={download("projection_pdf")} download className="inline-flex items-center gap-1 text-xs text-[#007d73] hover:underline">
                  <Download size={13} /> PDF
                </a>
              )}
            </>
          )}
        </div>
      </div>

      {["checking", "not_started", "queued", "running"].includes(status) && (
        <div className="flex items-start gap-3 rounded-lg bg-teal-50 border border-teal-100 p-4 text-sm text-gray-700">
          <Loader2 size={18} className="animate-spin text-[#004542] shrink-0 mt-0.5" />
          <p>
            {status === "queued"
              ? `Queued — ${state?.queuePosition ?? 0} ahead. `
              : status === "running"
              ? "Calculating the PCA projection… "
              : "Preparing… "}
            This is saved for this analysis, so it only runs once.
          </p>
        </div>
      )}

      {status === "failed" && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-medium flex items-center gap-2"><AlertCircle size={16} /> PCA could not be generated.</p>
          {state?.error && <p className="mt-1 break-words text-red-700">{String(state.error).slice(-300)}</p>}
          <button type="button" onClick={() => onRetry(disease)} className="mt-3 px-3 py-1.5 rounded-lg border border-red-300 hover:bg-red-100">
            Try again
          </button>
        </div>
      )}

      {status === "unavailable" && (
        <p className="text-sm text-gray-600">PCA projection is not available for this disease.</p>
      )}

      {status === "ready" && (
        <div className="grid grid-cols-1 gap-5">
          {samples.map((point) => (
            <article key={point.plot_index ?? point.Sample} className="rounded-lg border border-gray-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h4 className="font-semibold text-gray-900">Unseen microbiome: {point.Sample}</h4>
                {point.plot_available && (
                  <a href={download(`projection_pdf_${point.plot_index}`)} download
                     onClick={(event) => saveAs(event, download(`projection_pdf_${point.plot_index}`), `${safeFilePart(disease)}_PCA_${safeFilePart(point.Sample)}.pdf`)}
                     className="inline-flex items-center gap-1 text-xs text-[#007d73] hover:underline">
                    <Download size={13} /> Sample PDF
                  </a>
                )}
              </div>
              <p className="text-sm text-gray-600 mb-2">
                {clusterLabel(point)} · PC1: {fmt(point.PC1)} · PC2: {fmt(point.PC2)}
              </p>
              {point.plot_available ? (
                <img src={download(`projection_png_${point.plot_index}`)}
                     alt={`${label} PCA projection for ${point.Sample}`}
                     className="w-full h-auto block" loading="lazy" />
              ) : (
                <p className="text-sm text-amber-800">Sample-wise plot not available for this cached analysis. Submit a new analysis after deploying the updated plotting code.</p>
              )}
            </article>
          ))}
          {!samples.length && <p className="text-sm text-gray-600">No PCA projection for the selected sample.</p>}
        </div>
      )}
    </div>
  );
};

/**
 * PCA projections for a chosen set of diseases.
 * `diseases`: [{ value, label }]; `results`: score rows (one per sample).
 * By default only diseases scoring above 0.5 (for the chosen sample, or any sample) are ticked.
 */
const PcaSection = ({ jobId, apiBase, diseases, results, getSampleId }) => {
  const selectable = diseases.filter((item) => item.value !== "control");
  const sampleIds = results.map((row) => String(getSampleId(row)));

  const highRiskFor = (sample) =>
    new Set(
      selectable
        .filter((item) =>
          results.some(
            (row) =>
              (sample === "all" || String(getSampleId(row)) === sample) &&
              Number(row?.[item.value]) > RISK_THRESHOLD
          )
        )
        .map((item) => item.value)
    );

  const [sample, setSample] = useState("all");
  const [checked, setChecked] = useState(() => highRiskFor("all"));
  const previousChecked = useRef(null); // selection to go back to when "Only score" is switched off
  const highRisk = highRiskFor(sample);
  // "Only score > 0.5" is on exactly when the ticked diseases are the high-risk ones.
  const onlyHigh = checked.size === highRisk.size && [...checked].every((value) => highRisk.has(value));
  const shown = selectable.filter((item) => checked.has(item.value));
  const { store, retry } = usePcaDiseases(jobId, apiBase, shown.map((item) => item.value));

  const allRef = useRef(null);
  const allChecked = checked.size === selectable.length;
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = checked.size > 0 && !allChecked;
  }, [checked, allChecked]);

  const toggle = (value) =>
    setChecked((current) => {
      const next = new Set(current);
      next.has(value) ? next.delete(value) : next.add(value);
      return next;
    });

  const changeSample = (value) => {
    setSample(value);
    setChecked(highRiskFor(value)); // follow the new sample's high-risk diseases
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 mb-8">
      <h2 className="font-semibold text-lg">PCA Projection</h2>
      <p className="text-gray-600 text-sm mt-1">
        Each uploaded sample is shown separately on the original disease reference PCA map.
        The yellow dot marks the unseen microbiome. Diseases scoring above {RISK_THRESHOLD} are ticked by default.
      </p>

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <label htmlFor="pca-sample" className="text-sm text-gray-600">Sample</label>
        <select
          id="pca-sample"
          value={sample}
          onChange={(event) => changeSample(event.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white max-w-xs"
        >
          <option value="all">All samples</option>
          {sampleIds.map((id) => (
            <option key={id} value={id}>{id}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-4">
        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-300 bg-gray-50 text-sm font-medium cursor-pointer">
          <input
            ref={allRef}
            type="checkbox"
            checked={allChecked}
            onChange={() => setChecked(allChecked ? new Set() : new Set(selectable.map((item) => item.value)))}
            className="accent-[#004542]"
          />
          Select all diseases
        </label>
        <label
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium cursor-pointer transition ${
            onlyHigh
              ? "border-[#004542] bg-[#004542] text-white"
              : "border-gray-300 bg-white text-gray-700 hover:border-[#0CB8A8]"
          }`}
        >
          <input
            type="checkbox"
            checked={onlyHigh}
            onChange={() => {
              if (onlyHigh) {
                // switch off: go back to what was selected before
                setChecked(previousChecked.current || new Set(selectable.map((item) => item.value)));
                previousChecked.current = null;
              } else {
                // switch on: remember the current selection, keep only score > 0.5
                previousChecked.current = new Set(checked);
                setChecked(highRisk);
              }
            }}
            className="accent-[#0CB8A8]"
          />
          Only score &gt; {RISK_THRESHOLD}
        </label>
        <button
          type="button"
          onClick={() => setChecked(new Set())}
          className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50"
        >
          Clear
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mt-3">
        {selectable.map((item) => {
          const on = checked.has(item.value);
          return (
            <label
              key={item.value}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm transition ${
                on
                  ? "border-[#0CB8A8] bg-[#0CB8A8]/10 text-[#004542] cursor-pointer"
                  : "border-gray-200 bg-white text-gray-700 hover:border-[#0CB8A8] cursor-pointer"
              }`}
            >
              <input type="checkbox" checked={on} onChange={() => toggle(item.value)} className="accent-[#004542]" />
              {item.label}
              {highRisk.has(item.value) && (
                <span title={`Score above ${RISK_THRESHOLD}`} className="inline-block w-2 h-2 rounded-full bg-red-500" />
              )}
            </label>
          );
        })}
      </div>
      <p className="text-xs text-gray-500 mt-2">
        <span className="inline-block w-2 h-2 rounded-full bg-red-500 mr-1" />
        score above {RISK_THRESHOLD} for {sample === "all" ? "at least one sample" : sample}
      </p>

      {shown.length === 0 ? (
        <div className="mt-5 rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-600">
          {highRisk.size === 0
            ? `No disease scored above ${RISK_THRESHOLD}${sample === "all" ? "" : ` for ${sample}`}. `
            : ""}
          Tick one or more diseases to see their PCA projections.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 mt-5">
          {shown.map((item) => (
            <PcaPanel
              key={item.value}
              disease={item.value}
              label={item.label}
              state={store[item.value]}
              flagged={highRisk.has(item.value)}
              highlightSample={sample === "all" ? null : sample}
              jobId={jobId}
              apiBase={apiBase}
              onRetry={retry}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default PcaSection;