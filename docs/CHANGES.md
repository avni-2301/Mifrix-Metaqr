# MifRix Web Server: Record of Changes

This document records what has been built and changed in the MifRix web server: the database section, the web server and ML-pipeline integration, the frontend, and the datasets. It's written for supervisors, reviewers and future team members who need to know what was done, when, and why.

**Sources:** the git history of `metaQR` (May 2025 – Aug 2026), the uncommitted changes on the live server (`git status` / `git diff`, Dec 2026), the data-preparation scripts in `DATA_SG`, and the UI changes made on 6 Dec 2026.

> Sections marked **✍️ To fill in** need details only the team knows, for example who did the work and why a decision was taken.

For how the system works, see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Summary

| Area | What changed |
|---|---|
| **ML pipeline integration** | Replaced the old shell-script pipeline (`ml_pipeline_v2`) with the **MifRix package**: a six-stage AP + FP risk-scoring pipeline, a final integrated score, a job system, per-sample QR codes and reports, email notification, and on-demand **SHAP explanations** and **PCA signature maps** for each disease. |
| **Web server (backend)** | The single large `ml_pipeline.py` was split into routers (`ml_pipeline`, `results`, `downloads`, `mifrix_insights`), services, and a background worker. Jobs are stored as folders with an atomically written `job.json`. |
| **Database section** | Faster async Parquet reads, a new Search by Description backed by a purpose-built Parquet database, Search by ID with descriptions, genome pagination, species autocomplete (trie + fuzzy), and a contact form. |
| **Datasets** | Rebuilt the ID→description mappings, built the description-search database (CSV → bucketed Parquet), renamed and regenerated the functional profile Parquet files, and added annotation row-count indexes. |
| **Frontend** | New theme and homepage, background analysis with minimise and cancel, a new results page with MifRix Insights (SHAP chart and PCA maps), breadcrumbs, an expanded Help page with a tutorial, updated FAQ and team pages, and the 6 Dec 2026 UI refinements. |

---

## 1. Timeline from the git history

### May 2025: project imported and first search features
- **25 May**: The whole project was imported into git ("Rebase"). It contained `frontend-v2` (React), the FastAPI backend (`database.py`, `ml_pipeline.py`, `server.py`), an LSH similarity pipeline and an R risk-analysis script.
- **28–30 May**: Error fixes. A **trie** was added for species autocomplete (`utils/trie.py`), along with an autocomplete dropdown component (`SpeciesAutocomplete.jsx`) and cleanup of committed `.pyc` files.

### June 2025: performance and email
- **2–3 Jun**: Description suggestions (`DescriptionAutocomplete.jsx`). `database.py` was changed to **async** file reading for faster responses (merged as PR #1).
- **10 Jun**: All data paths now go through `PARQUET_DATA_PATH` (PR #2).
- **21–22 Jun**: **Email results when there are more than 30 samples** (backend and frontend).
- **24–25 Jun**: Search by ID (`getExactFuncMatches`) fixed, database names corrected, and the stray `Unnamed: 0` column removed.

### July 2025: MiFRiX branding and the first ML pipeline
- **26–27 Jul**: The `/sendContactForm` API and contact form, pagination of genome functional matrices, the **rename from MetaQR to MiFRiX**, a redesigned Web Server page, team member details, and several bug fixes.
- **28 Jul**: The ML pipeline code was uploaded (`ml_pipeline/Final_Pipeline`), the unused **LSH pipeline and R risk-analysis code were deleted**, the `server.py` router was removed, and a fuzzy search utility and README documentation were added.
- **29 Jul**: **"Integrated New Pipeline"**: `ml_pipeline_v2/Final_Pipeline_MM` was connected to the web server. Species names were also formatted for display (underscores to spaces, title case).
- **30–31 Jul**: Search by ID gained pagination, sorting, downloads and detail cards.

### October – November 2025: search usability
- Keyboard (↓ key) navigation in autocomplete, removal of the feature-card animations, and fixes to the 16S/WGS and KEGG KO/Module mappings.
- The Feature Profile and Annotation pages got fixed table lengths and download buttons at the end of results.
- **12 Nov**: New API `/getDescriptionByID`.
- **28 Nov**: **New homepage** (`NewHome.jsx`), a **new API for search by description**, a redesigned Search by ID card, and camel-casing fixes.

### January 2026: redesign
- **3 Jan**: Updated UI: navbar, footer, FAQ, team, Database, Home and Web Server pages.
- **27 Jan**: **The whole site theme changed**: colours and components across all pages.

### July – August 2026: background analysis
- **30 Jul**: "Functional Feature Profiles updated":
  - a large rework of `GetFeatureFiles.jsx`, `GetTsvFiles.jsx` and `GetDescriptionFiles.jsx`,
  - **`AnalysisContext` and `AnalysisOverlay`**, so an analysis keeps running while the user browses,
  - a new SVG logo,
  - a Google Drive upload test (see the security note in section 6).
- **19 Aug**: **Minimise and cancel** for running analyses, new team photos, and a major update to the Feature Profiles page.
- **27 Aug** (last commit): Minor fixes and continued work on Search by Description.

---

## 2. MifRix pipeline integration (after 27 Aug 2026, not yet committed)

This is the largest change. It replaced how the web server runs analyses. *These changes are on the live server but are **not committed to git yet**.*

> ✍️ **To fill in:** who did this work, and over what dates.

### 2.1 What it replaced
- **Removed:**
  - `backend/ml_pipeline/Final_Pipeline/` and `backend/ml_pipeline_v2/Final_Pipeline_MM/`: the old shell-script pipelines (`pipeline.sh`, `checker.py`, `utils.py`, `MM_Make.R`, environment files),
  - `routers/copy_mlpipeline.py`,
  - the committed `backend.log`.
- **Rewrote** `routers/ml_pipeline.py` from a single long file into a thin router: upload, plus status. 776 lines changed.
- **Parked:** the old material was moved to `backend/maybe_not_needed/` (12 GB) rather than deleted.

### 2.2 What was added: backend
| File | Purpose |
|---|---|
| `integrations/mifrix/` | The **MifRix package** (code and 4.1 GB of resources): taxonomy normalisation, AP and FP risk scoring, the final score in R, SHAP explainers for 11 categories, and the PCA projection. |
| `services/job_service.py`, `constants/job_status.py` | A **job system**: a folder per job, a `job.json` status file written atomically, and controlled status changes (queued → validating → running → completed/failed). |
| `services/validation_service.py` | Checks the uploaded CSV (IDs, numeric values, duplicates, empty rows). It also transposes files that have samples in columns. |
| `services/metadata_service.py` | Builds `metadata.csv` from the "16S?" and "Industrialized?" questions. |
| `services/mifrix_service.py`, `mifrix_scoring_launcher.py` | Run the **6-stage pipeline** in a separate environment (`MIFRIX_PYTHON`) and in R. They also contain a numpy pickle compatibility fix for loading the saved models. |
| `workers/analysis_worker.py` | Background task: validate → score → check sample IDs → **QR codes** → **HTML reports** → complete → optional email. |
| `services/report_service.py`, `routers/results.py`, `routers/downloads.py` | Per-sample reports (the page a QR code opens), score APIs, CSV/QR/ZIP downloads, with path checks to block file-path tricks. |
| `services/email_service.py` | "Analysis complete" email with a link to the results page, sent for any job that gives an email address. The old rule of emailing only when there are more than 30 samples is no longer in `ml_pipeline.py`. |
| `services/mifrix_insights_service.py`, `mifrix_insights_runner.py`, `mifrix_shap_compat.py`, `routers/mifrix_insights.py` | **MifRix Insights.** SHAP and PCA are computed **on demand, one disease at a time**, with a priority queue (the disease the user opened goes first), a result cache on disk, per-disease status, retry, and downloads. Previously these were computed for every disease inside the job, which made every job slow. |
| `api.py` | Registers the new routers, the CORS origins (including `192.168.3.133:3000`), a 32-worker thread pool, 20 BLAS threads, and an optional read-only mount for old `ML_Results`. |

### 2.3 What was added or changed: frontend
- **`pages/MLPipeline.jsx`** (1,693 lines changed): the new upload form and the new results page at `/mlpipeline/:jobId`. It shows a score table for all 11 categories, per-sample QR codes and reports, downloads, and the **MifRix Insights** panel (disease picker, sample picker, SHAP chart, PCA maps).
- **`context/AnalysisContext.jsx`** (rewritten): polls `/status` every 2.5 s, tolerates errors, and supports minimise, restore and cancel.
- **New components:** `ShapCharts.jsx`, `PcaSection.jsx`, `TutorialViewer.jsx` (with `public/tutorial.html`), `DatabaseBreadcrumbs.jsx` and `WebServerBreadcrumbs.jsx`.
- **`pages/Help.jsx`** (461 lines changed): a much larger help page with the tutorial.
- **Content updates:** `faqData.json`, `teamMembers.json`, `Footer`, `Navbar`, `ContactForm` and the `QrAnalyzer` page.
- **`package.json`:** two new dependencies, including `lucide-react` (icons used by the Insights components).

---

## 3. Database section changes (uncommitted part)

`routers/database.py` has 1,365 more changed lines that aren't committed yet. The main ones:
- **Search by Description** now reads a dedicated Parquet database (`DESCRIPTION_SEARCH_PARQUET`), bucketed by normalised description for fast lookups. The new endpoints are `getFuncTypesByDescription`, `getSpeciesByDescriptionAndFuncType`, `getFuncIdsByDescriptionForSpecies` and `getFuncMatrixFromDescriptionAllTypes`.
- **Search by ID** reads the descriptions from `parquet_Data/id_to_description_mapping/`.
- **Annotation files:** `getGenomeIDs` uses the new `annotation_row_counts.parquet`.
- **Functional matrices** point at the new file names (see 4.3).

> ✍️ **To fill in:** any user-visible behaviour changes in these pages worth recording, for example new filters or limits.

---

## 4. Dataset changes (`DATA_SG`)

> ✍️ **To fill in:** why each dataset was changed, and its source and version (for example, which annotation release).

### 4.1 ID → description mappings
- `DATA_SG/scripts/id_to_description_mapping.py` **rebuilds** `description_mapping_with_id/<Category>.csv` from the annotation TSVs and the matrix columns. IDs come from the matrices and descriptions from the annotations only. Files are replaced atomically, and IDs without a description are reported.
- `build_id_description_parquet.py` merges the **missing PFAM IDs** into `PFAMs.csv` (with description `-`) and converts all 8 categories to `parquet_Data/id_to_description_mapping/*.parquet`.

### 4.2 Description search database
- A 4-step build: `01_extract_description_data.py` → CSV (295 GB), then `03_convert_to_parquet.py` → bucketed Parquet (5.8 GB), then `04_validate_parquet.py`. `check_missing_ids.py` is an extra check.
- `scripts/build_description_search_dataset.py` applies the correctness rule: **a description→ID link is valid only if the ID is a real matrix column and its value is not 0**. The search covers species only.

### 4.3 Functional profile files renamed and regenerated
| Before (old README) | Now (used by the code) |
|---|---|
| `species_functionality_matrix/species_prof_<func>_mean_corrected.parquet` | `species_functionality_matrix/<Func>_SpeciesFunctionalProfile.parquet` (for example `CAZy_…`, `KEGG_ko_…`, `Pfam_…`) |
| `genomes_functionality_matrix/filtered_<func>_func_prof.parquet` | `genomes_functionality_matrix/<Func>_genomic_profile.parquet` |

> ✍️ **To fill in:** whether the contents changed too (new genomes or species, recalculated means), not only the names.

### 4.4 Annotation indexes
- `get_row_count_of_annotation_files.py` and `convert_annotation_row_index_to_parquet.py` build `annotation_row_counts.parquet`.

### 4.5 Clean-up
- Old files were moved to `DATA_SG/zOld/` (98 GB).
- `ML_Results/` (1.2 GB) keeps the outputs of the old pipeline.

---

## 5. UI refinements on 6 Dec 2026

Made on branch `claude/cazy-color-feature-profiles-e303qz` (repository `avni-2301/Mifrix-Metaqr`). Each commit holds the full updated file, which was then copied to the server.

| Commit | File | Change |
|---|---|---|
| `58008d1`, `9e80fa6` | `components/ShapCharts.jsx` | MifRix Insights SHAP: the separate red "Positive" and teal "Negative" lists were merged into **one teal diverging chart** around a centre line (positive to the right, negative to the left, on one shared scale), under a **"Top Explainable Features"** heading bar. |
| `6bdbd9d` | `components/PcaSection.jsx`, `pages/Help.jsx`, `data/faqData.json` | The word **"cluster" was replaced by "signature"** in the UI (for example "Signature 1 · PC1 … PC2 …"). The data field and the backend CSVs still say `Cluster`. |
| `6184399` | `components/ShapCharts.jsx` | **Positive / Both / Negative** filter buttons with counts. |
| `cbd2db5` | `components/ShapCharts.jsx` | In the Positive-only and Negative-only views, bars **start from the left edge**, ranked strongest first. **Bug fixed:** with more than 15 negative features, the chart was showing the 15 *weakest* instead of the strongest. |
| `1618c99` | `components/PcaSection.jsx` | The per-sample PCA PDF now downloads as **`<Disease>_PCA_<Sample>.pdf`** (for example `Parkinsons_PCA_Sample_01_Healthy_Control.pdf`) instead of `…_sample_000001.pdf`. |

Also documented that day: the CAZy, COG and other functionality colours come from `FUNC_TYPE_COLORS` in `pages/GetFeatureFiles.jsx`.

---

## 6. Open items and recommendations

1. **Rotate the leaked Google credentials.** `utils/credentials.json`, `utils/token.json` and `routers/token.json` (a Google OAuth client secret and Drive refresh tokens) were committed on 30 Jul 2026. Revoke and rotate them, remove them from git, and add them to `.gitignore`.
2. **Commit the integration work.** Leave out `storage/`, `maybe_not_needed/`, `.env` and large resources. As things stand, the whole MifRix integration exists only on the server's disk.
3. Use `REACT_APP_API_BASE` everywhere instead of the hard-coded `192.168.3.133:8001`.
4. Move the PCA R library out of `/tmp` by setting `MIFRIX_PCA_R_LIBS`.
5. Add clean-up for old jobs in `backend/storage/jobs`.
6. Add a server-side cancel endpoint.
7. Remove the placeholder `example.com` result in the QR Analyzer.
8. Update the old `README.md`, or point it to `docs/`.

---

## 7. Contributors (from git history)

| Name | Main areas (from commits) |
|---|---|
| Laxman Gupta | Most backend and frontend work: database APIs, ML pipeline integration, the UI redesign and theme, background analysis, search by description. Several commits are also tagged "– Harish". |
| Harish Dadarao Hatmode | Async database refactor, trie autocomplete, search by ID, README. |
| Kanishk (kanishktrojan) | Autocomplete UI, description suggestions, contact form, pagination, MetaQR → MiFRiX rename, the Web Server page, email for more than 30 samples. |
| Sarabjeet Singh | Download buttons and table lengths on the Feature and TSV pages, Industrialized naming. |
| Aishwary Panwar | Database page testing. |
| Nalin | Author of the MifRix package (`pyproject.toml`). |
| Sourav | ML research pipelines (`knowledge_transfer`, GitHub org `Sourav-MiRe`). |

> ✍️ **To fill in:** the authors of the uncommitted MifRix integration and the dataset rebuild, plus anyone missing above.
