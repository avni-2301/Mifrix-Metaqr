# MifRix Web Server: Changes Report

This report records every change made to the MifRix web server against the **"MifRix – Current Open Issues"** list. **All 15 issues on that list have been addressed.** The report covers:

- **Part 1: Database section** (issues 1–11): fixes and improvements to Functional Profiles, Functional Data Files and Functional Search.
- **Part 2: Web Server** (issues 12–15): **the whole web server was rebuilt.** The backend now runs the current MifRix pipeline, the results page was redesigned, and new explanation features were added.
- **Part 3: Final refinements**: the last round of interface changes made to finish the web server.
- **Part 4: Dataset changes**: the data rebuilt to support the above.

For how the system works internally, see the companion document **MifRix Web Server: How It Works** (`ARCHITECTURE`).

---

## Part 1: Database section

### Issue 1: Functional Profiles: the functional box and the page scrolled separately

**Problem:** For some users, the functional selection box and the main page scrolled at the same time.

**Solution:** The separate column scrollbars were removed, so the whole page now scrolls as one.

![](images/issue_image12.png){width="3.2in"}

### Issue 2: Functional Profiles: switching from genomes to species needed another Search

**Problem:** Moving from the genome level to the species level forced the user to click **Search** again.

**Solution:** Search navigation is fixed. The user can now switch between search levels without clicking Search again.

![](images/issue_image7.png){width="3.2in"}

### Issue 3: Functional Profiles: KEGG Orthologs colour

**Problem:** The colour used for KEGG Orthologs had to be replaced.

**Solution:** The colour was replaced. Each functionality's colour is defined in one place (`FUNC_TYPE_COLORS` in `pages/GetFeatureFiles.jsx`), and the palette is colour-blind safe.

| Before | After |
|---|---|
| ![](images/issue_image10.png){width="2.4in"} | ![](images/issue_image8.png){width="2.4in"} |

### Issue 4: Functional Profiles: the main modules should be easier to reach

**Problem:** The three main modules needed to be positioned higher on the page.

**Solution:** **Breadcrumbs** were added to the Database pages (and the Web Server pages), so users can move between the three modules directly instead of going back to the start page.

![](images/issue_image11.png){width="3.6in"}

### Issue 5: Functional Data Files: sort genome IDs by number of proteins

**Problem:** Genome IDs had to be sorted from the highest to the lowest number of proteins.

**Solution:**

- A CSV and Parquet index was created that stores the number of proteins (rows) in every genome's annotation file.
- The backend now sorts genome IDs by protein count, highest first. Genomes with the same count are sorted alphabetically.

Example of the new ordering:

![](images/issue_image1.png){width="5.5in"}

Protein (row) count index:

![](images/issue_image6.png){width="6.3in"}

### Issue 6: Functional Data Files: check the functional data files

**Problem:** The functional data files had to be checked for correctness.

**Solution:** The species-list upload was tested against a manual search:

- Both methods return the **same four genome IDs**.
- The downloaded annotation files were compared, and their contents **match exactly**.

| Species list upload | Manual search |
|---|---|
| ![](images/issue_image14.jpg){width="2.6in"} | ![](images/issue_image2.png){width="2.6in"} |

### Issue 7: Functional Search: unclear "Matching features" label

**Problem:** It wasn't clear what "Matching features" meant in the database selection tool.

**Solution:** The number shown is the **number of species matching the description**. The old frontend labelled it incorrectly. This has been fixed.

![](images/issue_image9.png){width="6.3in"}

### Issue 8: Functional Search: sort species by highest count

**Problem:** In Search by Description, species had to be listed with the highest counts first (when there are multiple values), and alphabetically when counts are equal.

**Solution:** Buttons were added to choose the sort method. Species are sorted by the functional value of their matching IDs. When a species has several matching IDs, the **maximum** value is used.

![](images/issue_image3.png){width="6.3in"}

### Issue 9: Functional Search: text size in Search by ID

**Problem:** The text in Search by ID needed a suitable size.

**Solution:** Long words now break with **hyphens**, so text fits its card without overflowing.

| Before | After |
|---|---|
| ![](images/issue_image4.png){width="1.8in"} | ![](images/issue_image5.png){width="1.8in"} |

### Issue 10: Functional Search: case-insensitive Search by ID with suggestions

**Problem:** Search by ID had to ignore upper and lower case and offer drop-down options for each module.

**Solution:**

- **ID suggestions appear as you type**, to help find the correct ID.
- ID searches accept both **uppercase and lowercase** letters.

![](images/issue_image13.png){width="3.2in"}

### Issue 11: Functional Search: fix Search by ID

**Problem:** Search by ID was incomplete.

**Solution:** The ID → description mapping was rebuilt (see Part 4). Most IDs have more than one description, so the **description with the highest count** is chosen, and its results are retrieved through Search by Description. The earlier version worked the same way but was incomplete. This approach is to be confirmed in the team meeting.

---

## Part 2: Web Server, completely rebuilt (issues 12–15)

**The whole web server has changed.** The page layout and user flow stay familiar (upload → results → QR code), but the backend, the analysis pipeline and the results page were rebuilt around the **current MifRix version**.

### Issue 12: Align the backend with the current version

**Solution:** The backend was restructured from one large pipeline file into separate, maintainable parts:

| Part | What it does |
|---|---|
| **Job system** | Every analysis is a *job* with its own folder (input, intermediate, results, logs) and a status file. The website can show live progress (queued → validating → running → completed) and results can be reopened later from a link. |
| **Input validation** | Checks the uploaded file before running: sample IDs are unique and present, values are numeric and non-negative, and no sample is empty. Files with samples in columns are turned around automatically. |
| **Background worker** | Runs the analysis without blocking the website. The user can minimise the progress card and keep browsing. |
| **Results and download APIs** | Final scores, per-sample scores, QR codes, a printable per-sample report, CSV downloads for every intermediate file, and a "download all" ZIP. |
| **Email notification** | Optional. Sends the results link when an analysis finishes. |

The old pipeline folders (`ml_pipeline`, `ml_pipeline_v2`) and the old pipeline router were retired.

### Issue 13: Study the MifRix reference repository and apply it

**Solution:** The MifRix reference package was integrated into the web server (`backend/integrations/mifrix`), with all its trained models, explainers and reference data. Every analysis now runs the official six-stage MifRix pipeline:

| Stage | What it does |
|---|---|
| 1. Taxonomy normalisation | Matches the user's species names to the MifRix taxonomy. |
| 2. Abundance-profile (AP) normalisation | Maps and normalises the species columns. |
| 3. Functional-profile (FP) generation | Builds the functional profile from the species profile. |
| 4. AP risk scoring | Disease risk scores from the abundance profile. |
| 5. FP risk scoring | Disease risk scores from the functional profile. |
| 6. MifRix final score | Combines AP and FP: mean(AP, FP) × (1 − Gini(AP, FP)). |

Scores are produced for **10 diseases plus a General Disease score**: CRC, IBD / gut inflammation, IBS, CVD, T2D, Parkinson's, MS, schizophrenia, Alzheimer's and MDD.

On top of the scores, a new **MifRix Insights** section was built from the reference package's explanation tools:

- **SHAP explanations**: for each sample and disease, which species raise or lower the risk score.
- **PCA signature maps**: each sample is placed on the disease's reference PCA map and assigned its nearest **signature**. Downloads are available as CSV, combined PDF and per-sample PDF.
- These are computed **on demand, one disease at a time**, when the user opens a disease, and are cached. The disease the user is viewing is always computed first. This keeps every analysis fast.

### Issue 14: Replace the pie-chart risk-score display

**Solution:** The pie chart was replaced with clearer representations:

- A **Final Score Results table** with one row per sample and one column per disease, searchable, with a QR code download on every row.
- A **per-sample report page** (opened by the sample's QR code) listing every disease score.
- Diseases with a **score above 0.5** are flagged and pre-selected in the PCA signature section.
- The SHAP chart for the selected sample and disease (see Part 3).

### Issue 15: User-flow presentation

**Solution:** The user flow is presented as an **interactive tutorial on the Help page**, with two parts: *Web Server* (upload samples, get risk scores and QR codes) and *Database* (search species and functions, download files). The Help page and FAQ were expanded to match the new web server.

---

## Part 3: Final refinements

The last round of interface changes, made to finish the web server:

| Area | Change |
|---|---|
| **SHAP chart: one box** | The separate red "Positive" and teal "Negative" lists were merged into **one diverging chart around a centre line**: positive contributions extend to the right and negative ones to the left, on one shared scale. **All bars are teal.** |
| **SHAP chart: heading bar** | A **"Top Explainable Features"** heading bar was added at the top of the chart, with the feature count. |
| **SHAP chart: filter buttons** | **Positive / Both / Negative** buttons, each showing its feature count. *Both* shows the centred chart. *Positive* or *Negative* shows only that side. |
| **SHAP chart: one-sided view** | In the Positive-only and Negative-only views, bars **start from the left edge**, ranked strongest first, with the rank, species name and value. |
| **SHAP chart: bug fix** | With more than 15 negative features, the chart showed the 15 *weakest* instead of the 15 strongest. Fixed. |
| **"Cluster" → "Signature"** | Every place the interface said "cluster" now says **"signature"**, for example "Signature 1 · PC1 … · PC2 …" on the PCA maps, and on the Help page and FAQ. |
| **PCA PDF file names** | The per-sample PCA PDF now downloads with the disease and sample name, for example **`Parkinsons_PCA_Sample_01_Healthy_Control.pdf`** instead of `Parkinsons_PCA_sample_000001.pdf`. |
| **Documentation** | This report and the technical handbook (*MifRix Web Server: How It Works*) were written for the team. |

---

## Part 4: Dataset changes (`DATA_SG`)

The following data was rebuilt to support the Database fixes above.

| Dataset | Change | Supports |
|---|---|---|
| **ID → description mappings** (`description_mapping_with_id/`, `parquet_Data/id_to_description_mapping/`) | Rebuilt from the annotation files and the functional matrices. Missing PFAM IDs were added. All 8 categories were converted to Parquet. | Issues 10, 11 |
| **Description search database** (`description_search/`) | A new build pipeline: extract → CSV → bucketed Parquet → validate. A result is kept only if the description maps to the ID, the ID exists in the species matrix, and its value is not zero. | Issues 7, 8, 11 |
| **Functional profile files** (`parquet_Data/species_functionality_matrix/`, `genomes_functionality_matrix/`) | Regenerated with consistent names: `<Func>_SpeciesFunctionalProfile.parquet` and `<Func>_genomic_profile.parquet`. | Functional Profiles pages |
| **Annotation protein-count index** (`annotation_row_counts.parquet`) | New. Number of proteins per genome. | Issue 5 |
| **Clean-up** | Old files were moved to `DATA_SG/zOld/`. Old pipeline outputs are kept in `ML_Results/`. | n/a |
