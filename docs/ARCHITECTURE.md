# MifRix Web Server: How It Works

This is the technical handbook for anyone who will work on the MifRix website. It explains every part of the system (the React frontend, the FastAPI backend, the MifRix machine-learning package, and the data on disk) and how they connect.

> **Status of this document**
> It describes the code on the live server at `192.168.3.133` (`/storage32Tb/web_server`) as of December 2026, **including changes that are not committed to git yet**. Points marked *(unconfirmed)* were inferred from the code and still need checking with the team.

---

## Contents

1. [What the website does](#1-what-the-website-does)
2. [The big picture](#2-the-big-picture)
3. [Where everything lives on the server](#3-where-everything-lives-on-the-server)
4. [Running the system](#4-running-the-system)
5. [Configuration (environment variables)](#5-configuration-environment-variables)
6. [Frontend (`metaQR/frontend-v2`)](#6-frontend-metaqrfrontend-v2)
7. [Backend (`metaQR/backend`)](#7-backend-metaqrbackend)
8. [How an analysis job flows end to end](#8-how-an-analysis-job-flows-end-to-end)
9. [The MifRix ML package (`backend/integrations/mifrix`)](#9-the-mifrix-ml-package-backendintegrationsmifrix)
10. [The database section and its data (`DATA_SG`)](#10-the-database-section-and-its-data-data_sg)
11. [The research pipelines (`knowledge_transfer`)](#11-the-research-pipelines-knowledge_transfer)
12. [How to make common changes](#12-how-to-make-common-changes)
13. [Known issues and risks](#13-known-issues-and-risks)
14. [Glossary](#14-glossary)

---

## 1. What the website does

MifRix is a web server for gut-microbiome analysis. It has two main parts.

**Database**: lets researchers browse and download pre-computed data:
- **Functional Feature Profiles**: functional profiles (COG, CAZy, BiGG, KEGG KO/Module/Reaction, EC, PFAMs) at species level or genome level.
- **Functional Annotation Files**: raw per-genome annotation files (`.tsv`) for chosen species and strains.
- **Advanced Functional Search**: find species by a functional feature's **description** (for example "glycoside hydrolase") or its **database ID** (for example a COG ID).

**Web Server (MifRix Analysis)**: users upload a species abundance profile (CSV) and get:
- a **risk score for 10 diseases plus a general-disease ("control") score** for every sample,
- a **QR code and a printable report** for every sample,
- **MifRix Insights**, calculated on demand for each disease:
  - **SHAP explanations**: which species pushed a sample's score up or down,
  - **a PCA "signature" map**: where each sample sits among the reference microbiomes,
- a **QR Code Analyzer** that reads a sample QR code and opens its report.

The 11 score categories are: Colorectal cancer (CRC), IBD / gut inflammation, IBS, cardiovascular disease (CVD), type 2 diabetes (T2D), Parkinson's disease, multiple sclerosis (MS), schizophrenia, Alzheimer's disease (AD), major depressive disorder (MDD), and "control" (shown as *General Disease*).

---

## 2. The big picture

```
 Browser (React app, port 3000)
   │  HTTP/JSON (axios)
   ▼
 FastAPI backend (uvicorn, port 8001), conda env "rapids-24.06"
   ├── routers/database.py ──────────► DATA_SG/parquet_Data, annotation_files, description_search
   ├── routers/ml_pipeline.py ─┐
   ├── routers/results.py      │
   ├── routers/downloads.py    ├──► backend/storage/jobs/<job_id>/   (one folder per analysis)
   └── routers/mifrix_insights ┘
              │ background task / worker thread
              ▼
       subprocesses run in a separate env ("mifrix-env", via MIFRIX_PYTHON)
       and with system R (Rscript)
              │
              ▼
       MifRix package (backend/integrations/mifrix) + its unpacked resources
       (models, SHAP explainers, taxonomy DB, PCA reference spaces)
```

The main design points:
- **There is no SQL database.** All "database" data is **Parquet/CSV/TSV files** in `DATA_SG`, read with pandas.
- **Analysis jobs are folders, not database rows.** Each job is a folder holding a `job.json` status file. The server needs nothing else to remember jobs.
- **The heavy ML work runs in subprocesses**, in a separate Python environment (`MIFRIX_PYTHON`) and in R, so the web server's own environment stays clean.
- **SHAP and PCA run lazily**, one disease at a time, only when a user opens that disease. Results are cached on disk.

---

## 3. Where everything lives on the server

Root: `/storage32Tb/web_server` (sizes from December 2026)

| Path | Size | What it is |
|---|---|---|
| `metaQR/` | 27 GB | **The application** (git repo, branch `main`). |
| `metaQR/frontend-v2/` | 2.3 GB (mostly `node_modules`) | **The live React frontend.** |
| `metaQR/frontend/` | tiny | Old frontend v1, **not used**. |
| `metaQR/backend/` | 18 GB | **The FastAPI backend.** |
| `metaQR/backend/integrations/mifrix/` | 4.1 GB | The **MifRix ML package** and its resources (models, explainers). |
| `metaQR/backend/storage/jobs/` | 2.1 GB and growing | **One folder per analysis job** (inputs, outputs, logs). |
| `metaQR/backend/env/` | 337 MB | A Python virtual environment *(unconfirmed which one; possibly the `mifrix-env`)*. |
| `metaQR/backend/maybe_not_needed/` | 12 GB | Old files parked during the refactor. Not imported by the live code. Untracked in git. |
| `metaQR/backend/tmp/` | small | One-off investigation scripts (`check_cog_mapping_*_tmp.py`). Not used at runtime. |
| `metaQR/fuzzy_search/` | 6.0 GB | Older fuzzy-search experiments. The live code uses `backend/utils/fuzzy_search/`. |
| `metaQR/Test_Data/` | 8 MB | Sample input files for testing. |
| `DATA_SG/` | **495 GB** | **All data**: functional matrices, annotations, description search, old ML results. |
| `knowledge_transfer/` | 9.6 GB | The **original research ML pipelines** (AM/MM, SHAP, reliability), kept for reference. Not called by the live site. |
| `conda/`, `base/`, `activate`, `x` | n/a | Conda installation and environment folders *(unconfirmed)*. |

---

## 4. Running the system

There are two processes. Both are normally started from a VS Code Remote-SSH terminal on the server.

### 4.1 Backend (FastAPI)

```bash
conda activate rapids-24.06
cd /storage32Tb/web_server/metaQR/backend
uvicorn api:app --host 0.0.0.0 --port 8001
```

- Interactive API documentation (Swagger): `http://192.168.3.133:8001/docs`
- To keep it running after you log out: `nohup uvicorn api:app --host 0.0.0.0 --port 8001 > server.log 2>&1 &`
- `api.py` pins **20 threads** for numpy/BLAS/Arrow and uses a **32-worker** thread pool for blocking work.
- The old README says port **8000**. The live system uses **8001**, and the frontend hard-codes 8001.

**Two environments are involved:**
- `rapids-24.06` (conda) runs FastAPI itself. It comes from `metaQR/environment.yml`, and a few pip packages are listed in the old README: `fastapi`, `uvicorn`, `qrcode[pil]`, `python-multipart`, `python-dotenv`, `rapidfuzz`, `aiosmtplib`, and so on.
- **`mifrix-env`** runs the MifRix package (risk scoring, SHAP, PCA). The backend finds it through the `MIFRIX_PYTHON` variable, which points to that environment's `python`. If `MIFRIX_PYTHON` isn't set, the backend falls back to its own Python, and that only works if MifRix is installed there.
- **R** (`Rscript`) must be on the PATH, with the packages the R scripts load (for example `ineq`). The PCA step needs **ggplot2 3.5.2** in a separate library (see `MIFRIX_PCA_R_LIBS`).

### 4.2 Frontend (React)

```bash
cd /storage32Tb/web_server/metaQR/frontend-v2
npm install        # first time only
npm start          # dev server on http://localhost:3000 and http://192.168.3.133:3000
npm run build      # production build into build/
```

The frontend is Create React App (`react-scripts 5`), React 19, React Router 7, Tailwind CSS 3, axios and framer-motion.

### 4.3 Allowed origins (CORS)

`api.py` only accepts browser requests from a fixed list of origins: `localhost:3000/5173-5175`, `192.168.3.133:3000`, `192.168.16.203:3000/5173` and `metaqr.vercel.app`. **If the frontend is served from a new address, add it to that list**, otherwise every request fails in the browser.

---

## 5. Configuration (environment variables)

The backend reads a `.env` file in `metaQR/backend/` (through `python-dotenv`) plus the process environment. **Never commit `.env`.**

| Variable | Used by | Purpose / default |
|---|---|---|
| `ABS_DB_PATH` | database router | Root of `DATA_SG` (for example `/storage32Tb/web_server/DATA_SG`). |
| `PARQUET_DATA_PATH` | database router | `DATA_SG/parquet_Data`. |
| `DESCRIPTION_SEARCH_PARQUET` | database router | Description-search Parquet DB. Default `${ABS_DB_PATH}/description_search/parquet`. |
| `FUZZY_MATCH_PATH` | constants | Folder holding `matches.json` for fuzzy search. |
| `ML_RESULT_PATH` | api.py | Optional. Serves **old** results from `DATA_SG/ML_Results` at `/results/...` as static files. |
| `ML_PATH`, `LSH_OUT_PATH`, `BASE_URL`, `PASS` | constants | Old settings, no longer used by the live pipeline. |
| `MIFRIX_PYTHON` | mifrix_service, insights | Path to the `python` of the MifRix environment. **Must be set.** |
| `MIFRIX_RESOURCE_DIR` | mifrix_service, insights | Unpacked MifRix resources. Default `backend/integrations/mifrix/resources`. |
| `MIFRIX_FINAL_SCORE_SCRIPT` | mifrix_service | Default `backend/integrations/mifrix/run_final_score.R`. |
| `MIFRIX_JOBS_DIR` | job_service | Where job folders go. Default `backend/storage/jobs`. |
| `MIFRIX_PCA_R_LIBS` | insights runner | R library containing ggplot2 3.5.2 for PCA. Default `/tmp/mifrix-legacy-R` (see [Known issues](#13-known-issues-and-risks)). |
| `MIFRIX_INSIGHTS_PREFETCH` | analysis worker | `1` = pre-compute SHAP/PCA for every disease after a job finishes. Default `0` (on demand only). |
| `BACKEND_PUBLIC_URL` | analysis worker | URL written into QR codes and reports. Default `http://192.168.3.133:8001`. |
| `FRONTEND_PUBLIC_URL` | email_service | Link in the "analysis complete" email. Default `http://localhost:3000`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | email_service | Job-completion emails. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `EMAIL_TO` | database router (`/sendContactForm`) | Contact-form emails. **Note the different names** from the row above. |

Frontend: `REACT_APP_API_BASE` (default `http://192.168.3.133:8001`) is only used by the analysis pages. The Database pages hard-code `http://192.168.3.133:8001` (see [Known issues](#13-known-issues-and-risks)).

---

## 6. Frontend (`metaQR/frontend-v2`)

### 6.1 Structure

```
src/
  App.js                    routes + global providers
  index.js / index.css      entry point, Tailwind
  context/AnalysisContext.jsx   global state for a running analysis (upload, polling, minimise)
  pages/                    one file per route
  components/               shared UI pieces
  modals/                   upload modals for the Database pages
  data/faqData.json, teamMembers.json
  assets/                   logo, icons, images
public/
  index.html, favicon, profile/ (team photos), example/ (example inputs), tutorial.html
```

### 6.2 Routes (`App.js`)

| URL | Page file | What it is |
|---|---|---|
| `/` | `pages/Home.jsx` | Home page. |
| `/NewHome` | `pages/NewHome.jsx` | Alternative landing page. |
| `/database` | `pages/Database.jsx` | Database hub (links to the three tools below). |
| `/getfeaturefiles` | `pages/GetFeatureFiles.jsx` | Functional Feature Profiles. |
| `/gettsvfiles` | `pages/GetTsvFiles.jsx` | Functional Annotation Files. |
| `/getdescriptionfiles` | `pages/GetDescriptionFiles.jsx` | Advanced Functional Search (by description or ID). |
| `/webserver` | `pages/WebServer.jsx` | Web Server hub. |
| `/mlpipeline` | `pages/MLPipeline.jsx` | Upload form for a new analysis. |
| `/mlpipeline/:jobId` | `pages/MLPipeline.jsx` | Results of a job: scores, QR codes and MifRix Insights. This link is bookmarkable and is the one sent by email. |
| `/qr-analyzer` | `pages/QrAnalyzer.jsx` | Reads a QR image in the browser (with `jsQR`) and shows the link it contains. |
| `/team` | `pages/TeamPage.jsx` | Team page (`data/teamMembers.json`). |
| `/help` | `pages/Help.jsx` | Help and tutorial (`components/TutorialViewer.jsx`, `public/tutorial.html`). |

### 6.3 Important components

| Component | Role |
|---|---|
| `context/AnalysisContext.jsx` | Starts an upload (`POST /mlPipeline`), then **polls `GET /status/{job_id}` every 2.5 s** and stops after 8 errors in a row. Holds the minimise, restore and cancel state so an analysis keeps running while the user browses other pages. "Cancel" only stops the browser from waiting: **the server has no cancel endpoint**, so the job keeps running there. |
| `components/AnalysisOverlay.jsx` | The floating progress card and its minimised pill. |
| `components/ShapCharts.jsx` | **MifRix Insights SHAP chart.** A single "Top Explainable Features" box with Positive / Both / Negative buttons. "Both" is a centred diverging chart; Positive or Negative alone draws left-aligned, ranked bars. All bars are teal and use one shared absolute SHAP scale. |
| `components/PcaSection.jsx` | **PCA signature maps.** Requests PCA for every ticked disease, polls until ready, shows one plot per sample, and offers CSV, PDF and per-sample PDF downloads. The "Sample PDF" file is saved as `<Disease>_PCA_<Sample>.pdf`. |
| `components/SpeciesAutocomplete.jsx` | Species name suggestions (`/autocompleteSpecies`). |
| `components/DescriptionAutocomplete.jsx` | Description and ID suggestions (`/getDescriptionName`, `/autocompleteFunctionalID`). |
| `components/DatabaseBreadcrumbs.jsx`, `WebServerBreadcrumbs.jsx` | Breadcrumb bars. |
| `components/Navbar.jsx`, `Footer.jsx`, `ContactForm.jsx` (`/sendContactForm`), `FAQSection.jsx`, `Team.jsx`, `ScrollToTop.jsx` | Site layout. |
| `modals/UploadSpeciesModal.jsx`, `UploadFeatureModal.jsx` | Upload a species list (txt/csv, one per line) for multi-species queries. |

### 6.4 Colour per functionality

On the Functional Feature Profiles page, each functionality has a fixed colour in `FUNC_TYPE_COLORS` in `pages/GetFeatureFiles.jsx` (CAZy `#E69F00`, COG `#56B4E9`, BiGG `#009E73` and so on, from the Okabe–Ito colour-blind-safe palette). The selected card, the result headers and the Download button all take this colour.

---

## 7. Backend (`metaQR/backend`)

### 7.1 Structure

```
api.py                     FastAPI app, CORS, routers, optional /results static mount
constants/constants.py     env-based paths (ABS_DB_PATH, PARQUET_DATA_PATH, …)
constants/job_status.py    queued / validating / running / completed / failed / cancelled
routers/
  database.py              everything under "Database" + contact form
  ml_pipeline.py           POST /mlPipeline, GET /status/{job_id}
  results.py               scores, per-sample data, HTML report
  downloads.py             CSV / QR / ZIP downloads
  mifrix_insights.py       SHAP + PCA per disease
services/
  job_service.py           job folders + job.json (create / read / update)
  validation_service.py    checks the uploaded CSV
  metadata_service.py      builds metadata.csv from the two form questions
  mifrix_service.py        runs the 6-stage MifRix scoring pipeline (subprocesses)
  mifrix_scoring_launcher.py  numpy pickle-compat shim, then runs mifrix.risk_scores.scoring
  report_service.py        per-sample HTML report + safe file names
  email_service.py         "analysis complete" email
  mifrix_insights_service.py  on-demand SHAP/PCA scheduler + readers
  mifrix_insights_runner.py   the subprocess that actually runs SHAP + PCA
  mifrix_shap_compat.py    wrapper around MifRix SHAP
workers/analysis_worker.py the background task for one job
utils/trie.py              prefix tree for species autocomplete
utils/fuzzy_search/        fuzzy matching (matches.json)
integrations/mifrix/       the MifRix package (section 9)
storage/jobs/              job folders (runtime data, not code)
```

### 7.2 API endpoints

**Analysis** (`ml_pipeline.py`)

| Method and path | Purpose |
|---|---|
| `POST /mlPipeline` | Form fields: `file` (CSV), `is16s` (bool), `isIndustrialized` (bool), `email` (optional). Creates a job, saves the file and queues the analysis. Returns `{job_id}`. |
| `GET /status/{job_id}` | Returns `status` (`queued` / `validating` / `running` / `done` / `failed`), `progress` (0–100), `message`, `error`, `sample_count`, and `sample_ids` once the job is done. |

**Results** (`results.py`, `downloads.py`): available only once a job is `completed`

| Method and path | Purpose |
|---|---|
| `GET /results/{job_id}` | All final scores (one row per sample). |
| `GET /results/{job_id}/samples` | List of sample IDs. |
| `GET /results/{job_id}/samples/{sample_id}` | One sample's scores, plus its report and QR URLs. |
| `GET /results/{job_id}/samples/{sample_id}/report` | Printable HTML report (this is the page a QR code opens). |
| `GET /results/{job_id}/samples/{sample_id}/qr` | QR code PNG. |
| `GET /results/{job_id}/samples/{sample_id}/download` | One sample's scores as CSV. |
| `GET /results/{job_id}/files/{key}/download` | `final_scores`, `ap_scores`, `fp_scores`, `normalized_ap`, `fp_matrix` or `taxonomy_map`. |
| `GET /results/{job_id}/download-all` | ZIP of the job's input, intermediate, results and logs folders. |

**MifRix Insights** (`mifrix_insights.py`)

| Method and path | Purpose |
|---|---|
| `GET /insights/{job_id}` | Status for every disease. |
| `POST /insights/{job_id}/diseases/{disease}/compute` | Asks for SHAP and PCA for one disease. Safe to repeat: returns the cached state if it already exists, otherwise queues the work **at the front of the queue**. Add `?retry=true` to rerun a failed disease. |
| `GET /insights/{job_id}/diseases/{disease}/status` | `not_started` / `queued` (with the number of jobs ahead) / `running` / `ready` / `failed`. |
| `GET …/importance?limit=30` | Global SHAP importance (top features for the disease). |
| `GET …/samples/{sample_id}?limit=30` | One sample's SHAP values, sorted by absolute size. |
| `GET …/projection` | PCA coordinates and signature (`Cluster`) for each sample. Not available for `control`. |
| `GET …/download/{kind}` | `projection_csv`, `projection_clusters`, `projection_pdf` (all samples), `projection_png_<n>` and `projection_pdf_<n>` (sample number *n*). |

**Database** (`database.py`). Column names follow the code, including the `taxanomy` typo.

| Method and path | Used by | Purpose |
|---|---|---|
| `GET /autocompleteSpecies?prefix=` | species search boxes | Prefix (trie) and fuzzy suggestions. |
| `GET /getOrganismsByFuncAndLetter?func_type&taxanomy&letter` | Browse by letter | Organisms starting with a letter. |
| `POST /getFuncMatrixFile?func_type&taxanomy=species` (body: list of species) | Feature Profiles (species) | Species functional matrix rows for the chosen species. |
| `POST /getGenomeFuncMatrixPreview` | Feature Profiles (genomes) | Paginated preview. |
| `POST /getGenomeFuncMatrixFull` | Feature Profiles (genomes) | Full CSV download (streamed). |
| `POST /getGenomeIDs` | Annotation Files | Genome IDs (strains) for the given species. |
| `POST /annotationZip` | Annotation Files | ZIP of the selected genomes' `.tsv` annotation files. |
| `GET /autocompleteFunctionalID` | Advanced search | ID suggestions. |
| `GET /getDescriptionName` | Advanced search | Description suggestions. |
| `GET /getExactFuncMatches` | Search by ID | Species having a given functional ID (paginated, sortable, downloadable). |
| `GET /getDescriptionByID` | Search by ID | Description for an ID. |
| `GET /getFuncTypesByDescription` | Search by description | Which functionalities contain the description. |
| `GET /getSpeciesByDescriptionAndFuncType` | Search by description | Species for a description and functionality. |
| `GET /getFuncIdsByDescriptionForSpecies` | Search by description | Matching IDs for a species. |
| `POST /getSpeciesNamesFromDescriptions`, `POST /getFuncMatrixFromDescriptionAllTypes` | Search by description | Bulk downloads. |
| `POST /sendContactForm` | Contact form | Emails the message (SMTP). |

### 7.3 How a job is stored on disk

```
backend/storage/jobs/<32-hex job_id>/
  job.json                 status, progress, timestamps, original filename, email, counts, error
  input/
    <uploaded>.csv         the user's file (transposed in place if samples were in columns)
    metadata.csv           built from the two form questions
  intermediate/
    MAP_<name>.csv         taxonomy name mapping (Stage 1)
    <name>_cleaned_headers.csv
    normalized_AP.csv      normalised abundance profile (Stage 2)
    FP_matrix.csv          functional profile (Stage 3)
  results/
    <prefix>_AP.csv, <prefix>_FP.csv   AP and FP risk scores (Stages 4–5)
    MifRix_final_scores.csv            final integrated scores (Stage 6)
    artifacts.json                     paths of all of the above
    qr_codes/<sample>.png              one QR per sample
    sample_reports/                    per-sample HTML reports
    shap/                              MifRix Insights (created on demand)
      AP/SHAP_Explanations_<disease>_AP_tree_linear_medianAgg[_global].csv
      projection/<disease>/<disease>_projection_pca.csv, _clusters.csv, PDFs, PNGs
      status/<disease>.json, <disease>.result.json
  logs/
    error.log, insights_error.log, email.log
```

- `job.json` is written **atomically** (to a temporary file, then renamed), so reads never see a half-written file.
- Allowed status changes: `queued → validating → running → completed | failed`. A finished job can't be changed.
- **Nothing deletes old jobs**, so the `storage/jobs` folder keeps growing (see [Known issues](#13-known-issues-and-risks)).

---

## 8. How an analysis job flows end to end

1. **Upload.** The user opens `/mlpipeline`, chooses a CSV (samples in rows, species in columns), answers *"Is this 16S data?"* and *"Is it from an industrialised population?"*, and optionally gives an email address. `AnalysisContext` sends `POST /mlPipeline`.
2. **Job created.** `job_service.create_job` makes the folder and `job.json` (`queued`), and the file is saved to `input/`. FastAPI's `BackgroundTasks` runs `workers/analysis_worker.run_analysis` after the response is sent.
3. **Validate** (`validating`, 5–15%). `validation_service.validate_ap_file` checks the file:
   - the first column holds the sample IDs: unique, not empty, and without leading or trailing spaces,
   - all values are numeric, finite and non-negative,
   - each sample row sums to more than 0,
   - feature names are unique.

   If the file looks transposed (the first header is `species`, `taxon` or similar, or column names start with `sample`), it is transposed and saved back.
4. **Metadata.** `metadata_service.build_metadata` writes `metadata.csv` with `Sequence Type` (`16S` or `WGS`) and `Cohort Type` (`Industrialized` or `Non-Industrialized`) for every sample.
5. **Score** (`running`, 20%). `mifrix_service.run_mifrix` runs six stages as subprocesses:

   | Stage | Runs in | What it does |
   |---|---|---|
   | 1 normalize | `mifrix-env` (`python -m mifrix.risk_scores.normalize`) | Matches the user's species names to MifRix's taxonomy, producing `MAP_*.csv` (original → cleaned name). It may look names up online. |
   | 2 AP normalisation | R (`mapping_species_names_normalized.R`) | Renames and collapses columns to MifRix species and normalises them, producing `normalized_AP.csv`. Fails if no species match. |
   | 3 FP generation | R (`FP_AD.R` + `FP_AD.RData`) | Builds the functional profile (FP) from the species profile. |
   | 4 AP scoring | `mifrix-env` (`mifrix_scoring_launcher.py --tech AP`) | Disease risk scores from the abundance profile. |
   | 5 FP scoring | `mifrix-env` (`--tech FP`) | Disease risk scores from the functional profile. |
   | 6 final score | R (`run_final_score.R`) | Combines AP and FP: **final = mean(AP, FP) × (1 − Gini(AP, FP))**, so the final score is high only when the AP and FP scores are both high and close together. |

6. **Check and package.** The worker checks that the output has exactly the uploaded sample IDs. It then makes one **QR code per sample**, each pointing to `BACKEND_PUBLIC_URL/results/<job>/samples/<sample>/report`, writes the **HTML reports** and `artifacts.json`, and marks the job **`completed`** (100%).
7. **Email** (optional). If an email address was given, it sends the results link (`FRONTEND_PUBLIC_URL/mlpipeline/<job_id>`). If email fails, the error is logged and the job still counts as successful.
8. **Results page.** The frontend sees `done`, moves to `/mlpipeline/<job_id>`, and loads `/results/...`.
9. **MifRix Insights (on demand).** When the user picks a disease and a sample, the page sends `POST /insights/<job>/diseases/<d>/compute`:
   - `mifrix_insights_service` keeps **one worker thread** with an in-memory queue. The disease the user opened goes to the front, and pre-fetched work goes to the back.
   - The worker runs `mifrix_insights_runner.py` in `mifrix-env`. That script computes **SHAP** with the saved AP explainers, then **PCA projection** with the `shap-projection` command (R and ggplot2 3.5.2).
   - Results are saved under `results/shap/` and reused next time. After a server restart, queued work is forgotten but finished results are still found on disk.
   - The page polls `.../status` and then reads `.../samples/{id}` (the SHAP chart) and `.../projection` (the PCA plots).

---

## 9. The MifRix ML package (`backend/integrations/mifrix`)

A self-contained Python package (`pyproject.toml`, package name `MifRix`, version 0.1.0) that holds all the trained science. The web backend calls it through its command-line entry points.

```
integrations/mifrix/
  src/mifrix/
    risk_scores/   normalize.py, scoring.py, pipeline.py, cli.py, _paths.py
    shap/          core.py, cli.py, tech_cli.py, preprocess*.py, projection.R, projection_cli.py
    resources.py   mifrix-unpack-resources
    examples.py    mifrix-example-data (WilsonB_2025 example)
  MifRix_final_score/Compute_MifRix_final_score.R
  run_final_score.R
  resources/       unpacked models + explainers + taxonomy + FP data + PCA spaces
    risk_scores/resources/  (FP_AD.R, mapping_species_names_normalized.R, models, taxonomy DB)
    shap/resources/shap_train/AP/…/Explainers/<disease>/<Model>_explainer(.pkl/_meta.json)
  environment.yml, environment.from_history.yml, conda-recipe/meta.yaml
  README.md        full package documentation (read this for CLI details)
```

- **Models**: for each disease, an ensemble of tree and linear models (CatBoost, LightGBM, XGBoost, ExtraTrees, RandomForest, GradientBoosting, HistGradientBoosting, LogisticRegression). The per-disease `*_explainer_meta.json` files list which models are used.
- **Inputs it expects**: a species profile CSV (sample IDs in the first column) and a metadata CSV with `Sequence Type` and `Cohort Type`. These become the model features `Is16s` and `IsIndustrialized`.
- **Command-line tools**: `mifrix-risk-score`, `mifrix-score-ap`, `mifrix-score-fp`, `mifrix-shap`, `shap-projection`, `mifrix-unpack-resources`, `mifrix-example-data`.
- **Installing on a new server:**
  ```bash
  conda env create -f environment.yml      # creates the MifRix env
  conda activate MifRix && pip install -e .
  mifrix-unpack-resources --output-dir <dir>   # then set MIFRIX_RESOURCE_DIR=<dir>
  ```
  Then point the backend's `MIFRIX_PYTHON` at this environment's `python`.

---

## 10. The database section and its data (`DATA_SG`)

`DATA_SG` (495 GB) holds 209k Parquet files, 142k TSV files and about 1.9k CSV files. The website reads:

| Folder | Size | Used for |
|---|---|---|
| `parquet_Data/species_functionality_matrix/` | 89 MB | Species-level functional profiles, one file per functionality: `CAZy_SpeciesFunctionalProfile.parquet`, `COG_…`, `BiGG_…`, `EC_…`, `KEGG_ko_…`, `KEGG_Module_…`, `KEGG_Reaction_…`, `Pfam_…`. |
| `parquet_Data/genomes_functionality_matrix/` | 453 MB | Genome-level profiles: `<Func>_genomic_profile.parquet`. |
| `parquet_Data/annotation_files_metadata.parquet`, `annotation_row_counts.parquet` | small | Which genomes belong to which species, and their file row counts. |
| `parquet_Data/id_to_description_mapping/<Category>.parquet` | 1.4 MB | ID → description for Search by ID. |
| `annotation_files/` | 88 GB | Raw per-genome annotation `.tsv` files served by `/annotationZip`. |
| `description_search/parquet/` | 5.8 GB | The **Search by Description** database. It is bucketed by normalised description so the backend can find matches quickly. |
| `description_search/csv/` | 295 GB | The CSV source that the Parquet above is built from. **Not read at runtime.** |
| `description_mapping_with_id/` | 8 MB | ID,Description CSVs (the source for `id_to_description_mapping`). |
| `SpeciesLevelAll/`, `GenomeLevelAll/` | 0.5 GB, 6.9 GB | Full CSV versions of the profiles *(unconfirmed whether any page still reads them)*. |
| `ML_Results/` | 1.2 GB | Results from the **old** ML pipeline. Served read-only at `/results/...` only if `ML_RESULT_PATH` is set. |
| `zOld/` | 98 GB | Archived old files and scripts. Not used. |

### 10.1 How the derived data is rebuilt (offline scripts)

These are run by hand when the source data changes. They are not part of the web server.

| Script | What it does |
|---|---|
| `DATA_SG/scripts/id_to_description_mapping.py` | Rebuilds `description_mapping_with_id/*.csv` (`ID,Description`) from the annotation TSVs and the matrix columns. Replaces each file atomically and reports IDs that have no description. |
| `DATA_SG/scripts/build_id_description_parquet.py` | Merges missing PFAM IDs into `PFAMs.csv` and converts the 8 mapping CSVs to `parquet_Data/id_to_description_mapping/*.parquet`. |
| `DATA_SG/scripts/build_description_search_dataset.py` | Builds the description-search dataset (species only). A result is valid only if the description maps to the ID, **the ID is a real matrix column, and the value is not 0**. |
| `DATA_SG/description_search/scripts/01_extract_description_data.py` → `03_convert_to_parquet.py` → `04_validate_parquet.py` | Extract to CSV, convert to the bucketed runtime Parquet, then validate. `02_validate_csv.py` is empty. `check_missing_ids.py` lists IDs that are missing. |
| `DATA_SG/scripts/convert_annotation_row_index_to_parquet.py`, `get_row_count_of_annotation_files.py` | Build `annotation_row_counts.parquet`. |

### 10.2 Autocomplete and fuzzy search

- Species prefixes: a **trie** (`backend/utils/trie.py`) built from the species list.
- Typo-tolerant matches: `backend/utils/fuzzy_search/fuzzySearch.py` with the precomputed `matches.json` (772 KB).

---

## 11. The research pipelines (`knowledge_transfer`)

This is the **original research code that MifRix was built from**. It was handed over for reference, and the live website **does not call it**. It is still the place to look to understand or retrain the models.

| Folder | Contents |
|---|---|
| `Final_Pipeline_AM/`, `Final_Pipeline_MM/` | Scoring pipelines (`pipeline.sh`, `checker.py`, `utils.py`, `MM_Make.R`) plus training `Data/` and per-disease `Models/` (11 diseases). They run in conda `rapids-24.06` with GPU `cudf`. `Running_AM_MM_Pipelines.sh` runs both. |
| `SHAP_Pipeline/` | `explainability_AM_pipeline.py` and `explainability_MM_pipeline.py` with the saved explainers (`Explainer_Objects_{AM,MM}_{CD,DOD}`) and training sets. The ensemble is a `MedianPredictor` that takes the median of the models' probabilities. |
| `Reliability_Generation/` | R scripts (`{AM,MM}_{CD,DOD}_RS.R`) that compute reliability scores with DBSCAN on SHAP values. |
| `Testing_Pipeline/` | Test runs and their SHAP outputs. |

**Naming** *(unconfirmed; please check with the ML team)*:
- **AM** and **MM** are the two model families. AM appears to be the abundance-based (AP) pipeline and MM the functional (FP/"MM matrix") pipeline.
- **CD** = control vs disease (the R code recodes `control` → 0 and everything else → 1).
- **DOD** = disease vs other diseases.

---

## 12. How to make common changes

| I want to… | Change this |
|---|---|
| Change a functionality's colour | `FUNC_TYPE_COLORS` in `frontend-v2/src/pages/GetFeatureFiles.jsx`. |
| Change the SHAP chart | `frontend-v2/src/components/ShapCharts.jsx`. |
| Change PCA plots or downloads in the UI | `frontend-v2/src/components/PcaSection.jsx` (the plot images themselves come from `mifrix/shap/projection.R`). |
| Add or rename a disease in the UI | The disease list in `pages/MLPipeline.jsx` **and** `DISEASES` in `services/mifrix_insights_service.py` and `services/mifrix_insights_runner.py`. The models must exist in the MifRix resources. |
| Change the backend address the frontend calls | `REACT_APP_API_BASE` (analysis pages) **and** the hard-coded `http://192.168.3.133:8001` in the Database pages and components. Search for `192.168.3.133:8001`. |
| Serve the frontend from a new host | Add the origin to `allow_origins` in `backend/api.py`. |
| Change the QR or report link host | Set `BACKEND_PUBLIC_URL`. Old QR codes keep their old links. |
| Add a new API endpoint | Add it to the right file in `backend/routers/` (or create a router and `include_router` it in `api.py`). Put the logic in `backend/services/`. |
| Turn on pre-computing all diseases | `MIFRIX_INSIGHTS_PREFETCH=1`. |
| Update the FAQ, Help or team page | `src/data/faqData.json`, `pages/Help.jsx`, `public/tutorial.html`, `src/data/teamMembers.json` (photos in `public/profile/`). |
| Rebuild description search data | Section 10.1 scripts. The backend reads the Parquet files on each request, so no restart is needed. |

---

## 13. Known issues and risks

1. **Google credentials were committed to git (security).** `backend/utils/credentials.json`, `backend/utils/token.json` and `backend/routers/token.json` hold a Google OAuth client secret and refresh tokens with Google Drive access (`drive.file` scope). They were committed on 2026-07-30 and pushed to the GitHub repo. **Revoke the token and rotate the client secret** in the Google Cloud console, delete the files from the repo, add them to `.gitignore`, and treat the old values as public. No live code path uses them (`test/drive_test.py` and `utils/auth_script.py` are one-off scripts).
2. **There is a lot of uncommitted work.** The new MifRix integration (`integrations/`, `services/`, `workers/`, the new routers and the new frontend components) is **not committed** (see `git status`). One disk failure would lose it. Commit it, but leave out `storage/`, `maybe_not_needed/`, `.env` and large resources.
3. **The backend address is hard-coded** (`http://192.168.3.133:8001`) in about 30 places in the Database pages. Moving the server means editing all of them. Use `REACT_APP_API_BASE` everywhere instead.
4. **The PCA R library defaults to `/tmp/mifrix-legacy-R`.** `/tmp` can be cleared on reboot, which breaks PCA with "Legacy PCA R library not found". Set `MIFRIX_PCA_R_LIBS` to a permanent folder.
5. **Jobs are never cleaned up.** `backend/storage/jobs` (2.1 GB) grows forever. Add a retention policy, for example deleting jobs older than N days.
6. **Cancel only works in the browser.** The server keeps running the job after the user clicks Cancel, because there is no cancel endpoint.
7. **The insights queue lives in memory.** It is lost on restart (results already on disk are kept). It also assumes a **single uvicorn worker**: with several workers, each runs its own queue.
8. **Two different sets of SMTP variable names** are used (see section 5). The job email and the contact form need separate settings.
9. **The QR Analyzer shows a placeholder link** (`https://example.com/qr-result`) when it can't read a QR code (demo code left in `QrAnalyzer.jsx`).
10. **Some committed folders aren't used:** `ml_pipeline/` and `ml_pipeline_v2/` (deleted in the working tree), `routers/copy_mlpipeline.py`, `frontend/` (v1), `metaQR/fuzzy_search/` (6 GB), and `backend/backend.log`, which was committed by mistake.
11. **The old README is out of date.** It still describes `ml_pipeline_v2`, port 8000 and the old Parquet file names. Treat this document as the current one.

---

## 14. Glossary

| Term | Meaning |
|---|---|
| **AP** | Abundance Profile: how much of each species is in a sample (the user's upload). |
| **FP** | Functional Profile: the functions (COG, KEGG, …) implied by the species present, generated from the AP. |
| **Risk score** | The model's probability of the disease for a sample (0–1). Scores above 0.5 are flagged in the UI. |
| **MifRix final score** | Combination of the AP and FP scores: mean × (1 − Gini). |
| **SHAP** | A method that splits a model prediction into per-feature contributions. Positive values raise the score and negative values lower it. "Global" SHAP ranks features across all samples. |
| **PCA projection / signature** | A sample's SHAP profile placed into the disease's reference PCA space. The nearest reference group is its **signature** (called "cluster" in the code and in CSVs). |
| **16S / WGS** | The two sequencing types (16S rRNA amplicon vs whole-genome shotgun). Sent to the model as `Is16s`. |
| **Industrialized** | The population type. Sent to the model as `IsIndustrialized`. |
| **Job** | One upload and its analysis, identified by a 32-character hex `job_id`. |
