# ReflectAI web client

Next.js 16 App Router, React 19, TypeScript and Tailwind 4. The legacy Streamlit app remains separate. Deploy this web client with the matching FastAPI checkout to enable the full revised rubric, verified excerpts and targeted question generation. An older backend can return just the overall replay result.

## Routes

| Path | Journey |
|---|---|
| / | Product introduction, illustrative replays and reset-token forwarding |
| /overview | Next action, current visit, saved reports, criterion averages and optional device goal |
| /resume | Résumé preview, parser output and a technical drill |
| /ats | Deterministic checks, optional recruiter feedback and project evidence |
| /predict | Suggested practice questions |
| /practice | Setup, dark interview room, report, PDF export and Replay studio |
| /history | Guest reports during this visit and signed-in report history |
| /login, /signup, /forgot-password, /reset-password, /account, /delete-account | Account access and management |
| /offline | Offline fallback |

## Local development

Run the API from the repository root using Python 3.12, requirements-backend.txt and an available Ollama model or configured Groq provider. In a second terminal inside web, set the API base **before** starting Next. The inherited hosted default may run an earlier backend. Do not send private materials there during testing.

```powershell
$env:NEXT_PUBLIC_API_BASE = "http://127.0.0.1:8000"
npm ci
npm run dev
```

Allow the exact web origin in ALLOWED_ORIGINS. Set NEXT_PUBLIC_SITE_URL for sharing metadata. The backend needs DATABASE_URL and JWT_SECRET_KEY for persistent accounts and GROQ_API_KEY for voice transcription. Active interviews require one API process. See ../PRIVACY.md.

## Checks

Run npm run check:lock, npx next typegen, npx tsc --noEmit, npx eslint src --max-warnings=0, npm test and npm run build. For a manual pass, try a sample résumé, answer once, end early, open the first question and compare a revision. Check the next practice focus in Overview. Report scores should stay unchanged.

## Deployment (Vercel)

1. [vercel.com/new](https://vercel.com/new) → import the GitHub repo.
2. Set **Root Directory** to `web` (the Next.js app lives in a subdirectory,
   not the repo root — this is the one non-default setting Vercel needs).
3. Add the environment variable `NEXT_PUBLIC_API_BASE` (same value as
   `.env.local`).
4. Deploy. Vercel auto-builds and redeploys on every push to `main`, same
   as Streamlit Cloud does for the other frontend.
5. Add the resulting `*.vercel.app` domain (and, for preview deploys, a
   regex like `^https://.*\.vercel\.app$`) to `ALLOWED_ORIGINS` /
   `ALLOWED_ORIGIN_REGEX` on the Render backend.

## Editorial interface

The app starts in light mode and respects the locally saved theme throughout the homepage, workspace and interview. Shared colour tokens live in globals.css, navigation and controls in studio.css, and application layouts in workspace.css. landing.css styles the introduction. Inter and Source Serif 4 are bundled.

- Brand.tsx and public/reflect.svg carry the R mark. PrintLoop is a static SVG. The introductory answer study and sample replay are illustrative. ProductTour uses browser captures with sample materials from a local interview.
- PracticeSignals uses the original session averages. Only skills present in both recent transcripts can be compared. The indicators describe practice and do not predict hiring.
- AIOrb pairs a small mark with text for the interview state. Web Audio reads the recorder stream. Recording still works if the analyser fails. Transcription needs a configured provider.
- LearningProvider separates guest and account state. Retry labels differences in wording and shows the rubric changes separately. History and saved sessions depend on account storage.
