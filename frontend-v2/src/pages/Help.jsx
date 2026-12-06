import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FiUploadCloud, FiDatabase, FiGrid, FiDownload, FiCheckCircle, FiArrowRight,
  FiBarChart2, FiShare2, FiSearch, FiFileText, FiAlertTriangle,
  FiSettings, FiLifeBuoy,
} from 'react-icons/fi';
import FAQSection from '../components/FAQSection';
import ContactForm from '../components/ContactForm';
import TutorialViewer from '../components/TutorialViewer';

/* ------------------------------------------------------------------ data */

const NAV = [
  ['tutorial', 'Tutorial'],
  ['score-samples', 'Score your samples'],
  ['results', 'Read the results'],
  ['database-guide', 'Use the Database'],
  ['troubleshooting', 'Troubleshooting'],
  ['faq', 'FAQ'],
  ['contact', 'Contact'],
];

const QUICK = [
  {
    icon: FiUploadCloud,
    title: 'Score my own samples',
    bring: 'A CSV of species abundances',
    get: 'Risk scores, explanations and a QR code per sample',
    to: '/mlpipeline',
    cta: 'Start an analysis',
    guide: '#score-samples',
  },
  {
    icon: FiGrid,
    title: 'Read a QR code',
    bring: 'A picture of a sample’s QR code',
    get: 'That sample’s report, in one click',
    to: '/qr-analyzer',
    cta: 'Open the QR Code Analyzer',
    guide: '#results',
  },
  {
    icon: FiDatabase,
    title: 'Look up species or functions',
    bring: 'A species name, a description or a database ID',
    get: 'Feature profiles and annotation files to download',
    to: '/database',
    cta: 'Open the Database',
    guide: '#database-guide',
  },
];

const STEPS = [
  {
    title: 'Prepare your table',
    text: 'One row per sample, one column per species, sample IDs in the first column. A table with species as rows works too; it is turned around for you. Use the checklist on the right, or start from an example file.',
  },
  {
    title: 'Upload it',
    text: 'Open Web Server, then Generate QR & Risk Score. Drop your CSV into the upload area or click to choose it (up to 10 MB). The file name and size appear; use Remove file to swap it.',
  },
  {
    title: 'Describe your data',
    text: 'Choose the sequencing type (16S or WGS) and the cohort type (Industrialized or Non-Industrialized). Then say whether you want an email when the run finishes, or skip it.',
  },
  {
    title: 'Run it',
    text: 'Press Start MifRix Analysis. A progress window shows the stage. Minimise it with the — button to keep browsing, or cancel it. When it finishes, the results page opens by itself.',
  },
  {
    title: 'Read, download and share',
    text: 'Check the score table, open the explanations for a disease, and save what you need. Each sample has a QR code that opens its own report; the QR Code Analyzer reads it back.',
  },
];

const CHECKLIST = [
  'A .csv file, up to 10 MB',
  'First column: the sample IDs (header such as Sample_ID)',
  'Other columns: one per species, with the species name as the header',
  'Species as rows instead? The first header should be Species, Taxon, Taxa, OTU or Feature',
  'Sample IDs are unique and have no spaces at the start or end',
  'Species names are unique and have no spaces at the start or end',
  'Every value is a number: no blanks, none negative',
  'Each sample has a total abundance above zero',
];

const SCORES = [
  ['GD_Probability', 'Generic disease risk', 'Overall risk, not tied to one condition'],
  ['AD', 'Alzheimer’s disease', ''],
  ['CRC', 'Colorectal cancer', ''],
  ['CVD', 'Cardiovascular disease', ''],
  ['IBD_GutInflammation', 'Inflammatory bowel disease / gut inflammation', ''],
  ['IBS', 'Irritable bowel syndrome', ''],
  ['MS', 'Multiple sclerosis', ''],
  ['Parkinsons', 'Parkinson’s disease', ''],
  ['Schizophrenia', 'Schizophrenia', ''],
  ['T2D', 'Type 2 diabetes', ''],
  ['major_depressive_disorder', 'Major depressive disorder', ''],
];

const READING = [
  {
    icon: FiFileText,
    title: 'Final score table',
    text: 'One row per sample, one column per score. A higher number means a higher predicted risk for that condition. Search the table, or scroll sideways to see every column.',
  },
  {
    icon: FiBarChart2,
    title: 'Global SHAP',
    text: 'Pick a disease in MifRix Insights to see which species influence that disease model the most. A longer bar means a bigger influence.',
  },
  {
    icon: FiSearch,
    title: 'Sample SHAP',
    text: 'Pick one of your samples. Red bars are species that push its risk up, teal bars push it down, and the tiles add up the net effect.',
  },
  {
    icon: FiGrid,
    title: 'PCA map',
    text: 'A map that places your samples among reference microbiomes, coloured by the closest signature. Diseases where a sample scores above 0.5 are ticked by default. Save each map as CSV or PDF.',
  },
];

const DB_TOOLS = [
  {
    to: '/getfeaturefiles',
    title: 'Feature Profiles',
    use: 'you want to know which functions a species, or its genomes, carry.',
    steps: [
      'Choose the species view or the genome view.',
      'Type a species and pick it from the suggestions.',
      'Read the result on screen, or download the CSV. The genome view shows a preview first (up to 10 species by 10 genomes).',
    ],
    get: 'A CSV with the functional profile.',
  },
  {
    to: '/gettsvfiles',
    title: 'Annotation Files',
    use: 'you want the raw annotation files for one or more species.',
    steps: [
      'Browse organisms by first letter, or search by name.',
      'Select the species you want.',
      'Download everything as one ZIP.',
    ],
    get: 'A ZIP with one folder per species and one TSV per genome.',
  },
  {
    to: '/getdescriptionfiles',
    title: 'Functional Search',
    use: 'you want to know which species carry a function.',
    steps: [
      'By description: type a few words and pick a suggestion, choose a database, then open a species to see its feature IDs.',
      'By database ID: type the full ID with its prefix (for example ko:K00001).',
      'Download the result.',
    ],
    get: 'The species that carry the function, and the feature IDs behind each.',
  },
];

const TROUBLE = [
  {
    group: 'Uploading and running',
    rows: [
      ['“Please upload a CSV file.”', 'The file is not a .csv.', 'Export your table as CSV (comma separated) and upload it again.'],
      ['“File size must not exceed 10 MB.”', 'The file is too large.', 'Remove columns you do not need, or split the samples over two uploads.'],
      ['“The selected file is empty.”', 'The file has no content.', 'Export the table again and check that it opens with data.'],
      ['“Please enter a valid email address.”', 'The address is mistyped.', 'Use a full address such as name@example.org, or choose Skip.'],
      ['The analysis stops with a message about sample IDs, species names or values', 'The table failed the checks: an empty or repeated sample ID, an empty or repeated species name, spaces at the start or end of a name, a non-numeric, blank or negative value, or a sample whose total is zero.', 'Fix what the message names and upload again. Compare your file with an example file.'],
    ],
  },
  {
    group: 'Results and downloads',
    rows: [
      ['“Results are not ready yet” when downloading', 'The analysis is still running.', 'Wait for it to finish. The results page opens by itself, and Download All Results works from there.'],
      ['SHAP or PCA shows no chart yet', 'Insights are calculated the first time a disease is opened.', 'Wait a moment. Later visits reuse the saved result.'],
    ],
  },
  {
    group: 'QR codes',
    rows: [
      ['“No QR code detected in this image.”', 'The picture is blurred, cropped or too small.', 'Use a clear picture of the whole code, with its white border. JPG, PNG, GIF, BMP and WEBP work.'],
      ['“Please upload an image file.”', 'The file is not a picture.', 'Upload a picture of the QR code, not the CSV or a PDF.'],
      ['“QR code detected but it doesn’t contain a valid URL.”', 'The code is not a MifRix report code.', 'Use a code from the Download QR link on the results page, or from a sample report.'],
    ],
  },
  {
    group: 'Database',
    rows: [
      ['Species not found', 'The typed name matches nothing.', 'Pick a name from the suggestions instead of typing it in full.'],
      ['ID not recognised', 'The ID is missing its prefix.', 'Copy the ID exactly as written, prefix included (for example ko:).'],
      ['Nothing to show', 'A search can come back empty.', 'Try another database, or a broader description.'],
    ],
  },
];

/* ------------------------------------------------------------ small parts */

const SectionHead = ({ eyebrow, title, lead }) => (
  <div className="max-w-3xl mb-10">
    <span className="inline-block px-4 py-1 bg-[#0CB8A8]/10 text-[#004542] rounded-full text-sm font-medium border border-[#0CB8A8]">
      {eyebrow}
    </span>
    <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mt-4 mb-3">{title}</h2>
    <div className="w-24 h-1 bg-gradient-to-r from-[#004542] to-[#0CB8A8] mb-5"></div>
    {lead && <p className="text-gray-600 text-lg">{lead}</p>}
  </div>
);

const Section = ({ id, tint, children }) => (
  <section id={id} className={`scroll-mt-36 py-16 ${tint ? 'bg-white' : 'bg-gray-50'}`}>
    <div className="container mx-auto px-6">{children}</div>
  </section>
);

const PrimaryLink = ({ to, children }) => (
  <Link
    to={to}
    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0CB8A8] to-[#0DD4C1] text-[#004542] font-semibold shadow hover:shadow-lg transition-shadow"
  >
    {children} <FiArrowRight />
  </Link>
);

/* ------------------------------------------------------------------ page */

const Help = () => {
  const { hash } = useLocation();

  // Open /help#contact (or any section) directly, e.g. from the tutorial.
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => {
      const el = document.getElementById(hash.slice(1));
      if (el) el.scrollIntoView();
    }, 150);
    return () => clearTimeout(t);
  }, [hash]);

  return (
    <div className="min-h-screen bg-gray-50 pt-20">
      {/* Header */}
      <header className="bg-gradient-to-br from-[#004542] via-[#005550] to-[#004542] text-white">
        <div className="container mx-auto px-6 py-16">
          <span className="inline-block mb-4 px-4 py-1 bg-[#0CB8A8]/20 text-[#A7F3EB] rounded-full text-sm font-medium">
            Help Center
          </span>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 max-w-3xl">How can we help?</h1>
          <p className="text-lg text-gray-100 max-w-2xl mb-10">
            Pick what you want to do. Every part of MifRix is explained below, from preparing your file to reading and sharing the results.
          </p>

          <div className="grid gap-5 md:grid-cols-3">
            {QUICK.map(({ icon: Icon, title, bring, get, to, cta, guide }) => (
              <div key={title} className="bg-white text-gray-800 rounded-2xl p-6 shadow-xl flex flex-col">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#0CB8A8] to-[#004542] text-white grid place-items-center text-xl mb-4">
                  <Icon />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-3">{title}</h3>
                <p className="text-sm text-gray-600"><span className="font-semibold text-[#004542]">You bring: </span>{bring}</p>
                <p className="text-sm text-gray-600 mb-5"><span className="font-semibold text-[#004542]">You get: </span>{get}</p>
                <div className="mt-auto flex flex-col items-start gap-3">
                  <PrimaryLink to={to}>{cta}</PrimaryLink>
                  <a href={guide} className="text-sm font-semibold text-[#004542] hover:text-[#0CB8A8]">Read the guide</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Jump bar */}
      <nav aria-label="Help sections" className="sticky top-20 z-40 bg-white/95 backdrop-blur border-b border-gray-200">
        <div className="container mx-auto px-6 flex gap-2 overflow-x-auto py-3">
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-semibold text-[#004542] hover:bg-[#0CB8A8]/10"
            >
              {label}
            </a>
          ))}
        </div>
      </nav>

      {/* Tutorial */}
      <Section id="tutorial" tint>
        <SectionHead
          eyebrow="Interactive tutorial"
          title="See how it works"
          lead="A step-by-step walkthrough with the real pages. Pick the Web Server or the Database, then click through the steps."
        />
        <TutorialViewer />
      </Section>

      {/* Web Server guide */}
      <Section id="score-samples">
        <SectionHead
          eyebrow="Web Server"
          title="Score your own samples"
          lead="From a species table to risk scores and a QR code for each sample, in five steps."
        />
        <div className="grid gap-10 lg:grid-cols-5">
          <ol className="lg:col-span-3 space-y-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
                <span className="flex-none w-9 h-9 rounded-full bg-[#004542] text-white font-bold grid place-items-center">{i + 1}</span>
                <div>
                  <h3 className="font-bold text-gray-900 mb-1">{s.title}</h3>
                  <p className="text-gray-600">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><FiCheckCircle className="text-[#0CB8A8]" /> Your file checklist</h3>
              <ul className="space-y-2 text-sm text-gray-700">
                {CHECKLIST.map((c) => (
                  <li key={c} className="flex gap-2"><span className="text-[#0CB8A8] font-bold">✓</span><span>{c}</span></li>
                ))}
              </ul>
              <div className="mt-5 pt-5 border-t border-gray-100">
                <p className="text-sm font-semibold text-gray-900 mb-3">Not sure? Try an example (6 samples):</p>
                <div className="flex flex-wrap gap-3">
                  <a href="/examples/mifrix_example_samples_as_rows.csv" download className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#0CB8A8] text-[#004542] text-sm font-semibold hover:bg-[#0CB8A8]/10">
                    <FiDownload /> Samples as rows
                  </a>
                  <a href="/examples/mifrix_example_species_as_rows.csv" download className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#0CB8A8] text-[#004542] text-sm font-semibold hover:bg-[#0CB8A8]/10">
                    <FiDownload /> Species as rows
                  </a>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><FiSettings className="text-[#0CB8A8]" /> The two options</h3>
              <p className="text-sm text-gray-700 mb-3"><span className="font-semibold">Sequencing type.</span> How your data was produced: 16S rRNA amplicon sequencing (16S) or whole-genome shotgun sequencing (WGS).</p>
              <p className="text-sm text-gray-700 mb-3"><span className="font-semibold">Cohort type.</span> The population your samples come from: Industrialized or Non-Industrialized.</p>
              <p className="text-sm text-gray-500">MifRix uses both as inputs to the model, so choose the ones that match your data.</p>
            </div>
          </div>
        </div>
      </Section>

      {/* Results */}
      <Section id="results" tint>
        <SectionHead
          eyebrow="Results"
          title="Read the results"
          lead="Scores first, then the explanations behind them, then ways to keep and share what you found."
        />

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4 mb-12">
          {READING.map(({ icon: Icon, title, text }) => (
            <div key={title} className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <div className="w-11 h-11 rounded-xl bg-[#004542] text-white grid place-items-center text-lg mb-4"><Icon /></div>
              <h3 className="font-bold text-gray-900 mb-2">{title}</h3>
              <p className="text-sm text-gray-600">{text}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-8 lg:grid-cols-5">
          <div className="lg:col-span-3 rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-[#004542] text-white font-bold">The 11 scores in every row</div>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr><th className="px-6 py-2 font-semibold">Column</th><th className="px-6 py-2 font-semibold">What it stands for</th></tr>
              </thead>
              <tbody>
                {SCORES.map(([col, name, note]) => (
                  <tr key={col} className="border-t border-gray-100">
                    <td className="px-6 py-2 font-mono text-[#004542]">{col}</td>
                    <td className="px-6 py-2 text-gray-700">{name}{note && <span className="text-gray-500"> · {note}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-2 space-y-5">
            <div className="rounded-2xl p-6 bg-[#e9faf6] border border-[#0CB8A8]/30">
              <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><FiDownload className="text-[#0CB8A8]" /> What you can save</h3>
              <ul className="text-sm text-gray-700 space-y-1.5">
                <li><span className="font-semibold">Download All Results:</span> everything for the job in one ZIP.</li>
                <li><span className="font-semibold">Download QR:</span> a QR code picture for one sample.</li>
                <li><span className="font-semibold">SHAP CSV:</span> the SHAP values for a disease.</li>
                <li><span className="font-semibold">CSV / PDF on each PCA map.</span></li>
              </ul>
            </div>
            <div className="rounded-2xl p-6 bg-white border border-gray-200">
              <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><FiShare2 className="text-[#0CB8A8]" /> Sharing a sample</h3>
              <p className="text-sm text-gray-700">The QR code opens that sample’s report. Anyone who has the code or its link can open the report, so share it only with people who should see it. Because there are no accounts, save your QR codes and ZIP: they are your copy.</p>
            </div>
            <div className="rounded-2xl p-6 bg-amber-50 border border-amber-200">
              <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><FiAlertTriangle className="text-amber-600" /> For research use</h3>
              <p className="text-sm text-gray-700">The scores are a research output, not a diagnosis. The sample report presents the final scores only and adds no interpretation of its own.</p>
            </div>
          </div>
        </div>
      </Section>

      {/* Database guide */}
      <Section id="database-guide">
        <SectionHead
          eyebrow="Database"
          title="Use the Database"
          lead="Three tools over 8 functional databases, 4,819 species and 71,238 genomes. No login, and nothing you do changes the data."
        />
        <div className="grid gap-6 lg:grid-cols-3">
          {DB_TOOLS.map((t) => (
            <div key={t.title} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
              <h3 className="text-xl font-bold text-gray-900 mb-1">{t.title}</h3>
              <p className="text-sm text-[#004542] font-medium mb-4">Use it when: {t.use}</p>
              <ol className="space-y-2 text-sm text-gray-700 mb-4 list-decimal list-inside">
                {t.steps.map((s) => <li key={s}>{s}</li>)}
              </ol>
              <p className="text-sm text-gray-600 mb-5"><span className="font-semibold text-[#004542]">You get: </span>{t.get}</p>
              <div className="mt-auto"><PrimaryLink to={t.to}>Open {t.title}</PrimaryLink></div>
            </div>
          ))}
        </div>
      </Section>

      {/* Troubleshooting */}
      <Section id="troubleshooting" tint>
        <SectionHead
          eyebrow="Troubleshooting"
          title="When something goes wrong"
          lead="Find the message you saw, and what to do about it."
        />
        <div className="space-y-8">
          {TROUBLE.map((g) => (
            <div key={g.group}>
              <h3 className="text-lg font-bold text-[#004542] mb-3">{g.group}</h3>
              <div className="rounded-2xl border border-gray-200 overflow-hidden">
                <div className="hidden md:grid grid-cols-12 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <div className="col-span-4 px-5 py-2">What you see</div>
                  <div className="col-span-4 px-5 py-2">Why</div>
                  <div className="col-span-4 px-5 py-2">What to do</div>
                </div>
                {g.rows.map(([see, why, fix]) => (
                  <div key={see} className="grid md:grid-cols-12 border-t border-gray-100 text-sm">
                    <div className="md:col-span-4 px-5 py-3 font-semibold text-gray-900">{see}</div>
                    <div className="md:col-span-4 px-5 py-3 text-gray-600"><span className="md:hidden font-semibold text-gray-500">Why: </span>{why}</div>
                    <div className="md:col-span-4 px-5 py-3 text-gray-700"><span className="md:hidden font-semibold text-gray-500">Do this: </span>{fix}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-8 flex items-center gap-2 text-gray-700">
          <FiLifeBuoy className="text-[#0CB8A8]" /> Not on the list? <a href="#contact" className="font-semibold text-[#004542] underline">Tell us what happened</a>.
        </p>
      </Section>

      <div id="faq" className="scroll-mt-36"><FAQSection /></div>
      <div id="contact" className="scroll-mt-36"><ContactForm /></div>
    </div>
  );
};

export default Help;
