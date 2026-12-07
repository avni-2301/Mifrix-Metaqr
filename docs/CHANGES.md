# MifRix: Work Report

This report describes the work done on the MifRix project. It is organised into three sections: the **Web Server**, the **Database** and the **Data**.

## Project overview

MifRix (repository `Sourav-MiRe/MifRix-Webserver`) is a gut-microbiome platform with two halves:

- **Database**: serves functional profiles and annotation files for **4,819 species and 71,238 genomes** (previously 4,771 species and 71,140 genomes). We worked on this updated dataset: we improved the pages and rebuilt the search tools.
- **Web Server**: turns a user's species-abundance CSV into disease risk scores for **10 diseases**, with a **QR code per sample**. **The Web Server was built from the start**: the backend, the analysis pipeline, the results page and the explanation features are all new.

Both parts run on supporting **data** (`DATA_SG`). For our changes we built new search data and indexes on top of it.

---

## 1. Web Server

The Web Server is a complete analysis service. A user uploads a species abundance profile, answers two questions about the data, and receives disease risk scores for every sample, with QR codes, printable reports and explanations.

### 1.1 What the user gets

- **Risk scores for 10 diseases plus a General Disease score** for every sample: colorectal cancer (CRC), IBD / gut inflammation, IBS, cardiovascular disease (CVD), type 2 diabetes (T2D), Parkinson's disease, multiple sclerosis (MS), schizophrenia, Alzheimer's disease and major depressive disorder (MDD).
- A **QR code and a printable report** for every sample.
- **MifRix Insights**: SHAP explanations and PCA signature maps for each disease.
- **Downloads** of every result file.
- An optional **email** with the results link when the analysis finishes.

### 1.2 How an analysis runs

1. **Upload.** The user uploads a CSV file (samples in rows, species in columns) and answers two questions: *Is this 16S data?* and *Is it from an industrialised population?* An email address can be added.
2. **Validation.** The file is checked before anything runs: sample IDs are unique and present, values are numeric and non-negative, no sample is empty, and species names are unique. Files with samples in columns are turned around automatically.
3. **Scoring.** The full six-stage MifRix pipeline runs:

| Stage | What it does |
|---|---|
| 1. Taxonomy normalisation | Matches the user's species names to the MifRix taxonomy. |
| 2. Abundance-profile (AP) normalisation | Maps and normalises the species columns. |
| 3. Functional-profile (FP) generation | Builds the functional profile from the species profile. |
| 4. AP risk scoring | Disease risk scores from the abundance profile. |
| 5. FP risk scoring | Disease risk scores from the functional profile. |
| 6. MifRix final score | Combines the two: mean(AP, FP) × (1 − Gini(AP, FP)). The final score is high only when the AP and FP scores are both high and agree. |

4. **Results.** The server checks that every uploaded sample has a score, then creates a QR code and an HTML report for each sample.
5. **Notification.** If an email address was given, the results link is sent to it.

While the analysis runs, a **progress card** shows each step (queued → validating → running → completed). The user can minimise it and keep browsing the site.

### 1.3 Results page

- A **Final Score Results table** with one row per sample and one column per disease. It is searchable and has a QR code download on every row.
- A **per-sample report page**, opened by the sample's QR code, listing every disease score.
- Diseases with a **score above 0.5** are flagged.
- **Downloads**: final scores, per-sample scores, QR codes, CSV files for every intermediate step, and a "download all" ZIP.
- Every result has its own **link**, so results can be bookmarked and reopened later.

### 1.4 MifRix Insights

- **SHAP explanations.** For a chosen sample and disease, the **Top Explainable Features** chart shows which species raise the risk score (to the right) and which lower it (to the left), around a centre line. **Positive / Both / Negative** buttons show both sides together or one side at a time, ranked strongest first.
- **PCA signature maps.** Each sample is placed on the disease's reference PCA map and assigned its nearest **signature**. Diseases with high scores are selected automatically. The maps can be downloaded as CSV, as a combined PDF, or as a PDF per sample named by disease and sample (for example `Parkinsons_PCA_Sample_01_Healthy_Control.pdf`).
- The explanations are computed **on demand, one disease at a time**, when the user opens a disease, and saved for reuse. The disease being viewed is always computed first, so the main analysis stays fast.

### 1.5 Other pages

- **QR Code Analyzer**: reads a sample's QR code image and opens its report.
- **Help page**: an **interactive tutorial** with two parts, *Web Server* (upload samples, get risk scores and QR codes) and *Database* (search species and functions, download files), plus an expanded FAQ.
- **Breadcrumbs** on the Web Server pages for navigation.

### 1.6 How it is built

**Backend (FastAPI).** It was built as separate, maintainable parts:

| Part | What it does |
|---|---|
| **Job system** | Every analysis is a *job* with its own folder (input, intermediate files, results, logs) and a status file. This drives the live progress and lets results be reopened from a link. |
| **Validation service** | Checks the uploaded file before the analysis starts. |
| **Background worker** | Runs the analysis without blocking the website. |
| **MifRix service** | Runs the six pipeline stages in the MifRix Python environment and in R. |
| **Results and download APIs** | Serve the scores, QR codes, reports and files. |
| **Insights service** | Queues and runs SHAP and PCA per disease, and caches the results. |
| **Email service** | Sends the results link. |

**MifRix package.** The MifRix reference package was integrated into the server (`backend/integrations/mifrix`), with all its trained models, SHAP explainers, taxonomy and PCA reference data. Each disease uses an ensemble of tree-based and linear models.

**Frontend (React).** New pages for the upload form, the results and insights, and the QR Code Analyzer, together with the progress card, the SHAP chart and the PCA section.

**Clean-up.** The old pipeline folders (`ml_pipeline`, `ml_pipeline_v2`) and the old pipeline router were retired.

**Documentation.** A technical handbook, *MifRix Web Server: How It Works*, was written for future developers.

---

## 2. Database

The Database has three tools: **Functional Feature Profiles**, **Functional Annotation Files** and **Advanced Functional Search**. It covers **4,819 species and 71,238 genomes** (previously 4,771 and 71,140). Our work was done on this updated dataset.

### 2.1 Navigation and layout

- **Breadcrumbs** were added to every Database page, so users can move between the three tools directly.
- The page now scrolls as one, instead of the selection box and the page scrolling separately.
- Users can switch between the genome and species levels without clicking Search again.
- Long text breaks with hyphens, so it fits its card.

### 2.2 Functional Feature Profiles

- Each functionality has its own colour from a **colour-blind-safe palette**, defined in one place (`FUNC_TYPE_COLORS` in `pages/GetFeatureFiles.jsx`). The selected card, the result headers and the Download button use this colour.

### 2.3 Functional Annotation Files

- Genome IDs are sorted by **number of proteins**, highest first, and alphabetically when the counts are equal.
- The files were checked: uploading a species list and searching by hand return the same genome IDs, and the downloaded annotation files match exactly.

### 2.4 Advanced Functional Search

- **Search by Description** was rebuilt on a new description-search database. The count shown is the **number of species matching the description**. Buttons let the user choose how to sort species; species are sorted by the functional value of their matching IDs, using the highest value when a species has several.
- **Search by ID** was rebuilt on new ID → description mappings. It ignores upper and lower case and **suggests IDs as the user types**. When an ID has several descriptions, the one with the highest count is used.

---

## 3. Data (`DATA_SG`)

The following data was built or rebuilt by us to support the Database and the Web Server, on top of the updated dataset.

| Dataset | What was done | Used by |
|---|---|---|
| **ID → description mappings** (`description_mapping_with_id/`, `parquet_Data/id_to_description_mapping/`) | Rebuilt from the annotation files and the functional matrices. Missing PFAM IDs were added. All 8 categories were converted to Parquet. | Search by ID |
| **Description search database** (`description_search/`) | Built with a new pipeline: extract → CSV → bucketed Parquet → validate. A result is kept only if the description maps to the ID, the ID exists in the species matrix, and its value is not zero. | Search by Description |
| **Updated dataset (the base for our work)** (`parquet_Data/species_functionality_matrix/`, `genomes_functionality_matrix/`, `annotation_files/`) | 4,819 species and 71,238 genomes (previously 4,771 and 71,140). We worked on this updated data; the profile files are named `<Func>_SpeciesFunctionalProfile.parquet` and `<Func>_genomic_profile.parquet`. | Functional Feature Profiles |
| **Protein-count index** (`annotation_row_counts.parquet`) | New. The number of proteins in each genome's annotation file. | Genome sorting |
| **MifRix resources** (`backend/integrations/mifrix/resources`) | Trained models, SHAP explainers, taxonomy and PCA reference spaces, unpacked for the Web Server. | Web Server |
| **Clean-up** | Old files were moved to `DATA_SG/zOld/`. Old pipeline outputs are kept in `ML_Results/`. | n/a |

The scripts that rebuild these datasets are kept in `DATA_SG/scripts/` and `DATA_SG/description_search/scripts/`.
