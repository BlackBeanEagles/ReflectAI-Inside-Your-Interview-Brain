# Data handling — ReflectAI

This app can run in two modes, controlled by the `DATABASE_URL` environment
variable on the backend.

## Without `DATABASE_URL` set (default)

The API does not write interviews to a database in this mode. Active sessions live in memory (auto-expired after
`SESSION_TTL_MINUTES`, default 3 hours) and are wiped entirely on every
backend restart. User accounts don't exist at all in this mode — `/auth/*`
endpoints return a clear 503 rather than pretending to work.

Resume/answer content is sent to the configured LLM provider (Ollama
locally, or Groq's API in production) to generate questions and evaluations.
If you request transcription, your recording is sent to Groq's Whisper API
and forwarded in memory. The API discards the audio bytes once the transcript returns.
The recording can be replayed in the current question before advancing. See your provider’s
own data policy for provider handling.

## Browser and model context

- The browser keeps the login token, theme and an active interview recovery snapshot in local storage. The snapshot contains parsed résumé sections, questions and scoring state. Resetting the interview or generating a report clears the recovery snapshot. Clearing site data also removes it.
- **Optional draft recovery.** Select “Recover my draft and pending save on refresh in this tab” to keep the current answer text in session storage. An unconfirmed save can also include the question, evaluation, quoted evidence, timing and voice analysis. Audio is excluded. The app clears the draft text on a confirmed save and removes the recovery entry when you turn off recovery, finish, reset or sign out in that tab. Other tabs and browser session restoration have their own lifetimes. Clear site data on a shared device. This setting is independent of account storage consent.
- The web app shares a selected résumé, role, job posting, guest reports and revised answers across pages in memory. Reloading or changing accounts clears these. The server processes revised answers and can temporarily cache identical model requests. No audio is kept with a saved report.
- Selecting “Remember this goal on this device” writes rubric names and numeric progress to local storage. Use “Forget goal” in Overview to remove this. Browser profiles can be shared.
- Relevant career details, a job posting excerpt and the practice focus can enter generation prompts. Do not include confidential material. Review server and provider logs and retention settings before deployment.

## With `DATABASE_URL` set

The following is saved permanently to the connected Postgres database:

- **Resumes** — pasted text (for uploaded PDFs, only the extracted
  skills/projects/experience are saved, not the raw file) and the parsed
  skills/projects/experience. Tied to a session ID (a random UUID) and,
  if the person is logged in, their user ID.
- **Interactions** — every question, the candidate's answer, per-dimension
  scores, final score, and AI feedback.
- **Reports** — the generated final report for each session.
- **User accounts** (only if someone signs up) — email address, a bcrypt
  hash of their password (never the plaintext password itself, which is
  discarded immediately after hashing), and optionally a display name.

Persistence of resumes/interactions/reports still requires the explicit
consent checkbox shown on the setup screen — having `DATABASE_URL` set does
not by itself mean everyone's data gets saved. Creating an account is a
separate, independent action from that consent checkbox; an account by
itself doesn't cause anything to persist unless consent is also given during
a session.

Signed-in users can read saved reports in History, download a current session PDF and delete an account through the account page after password verification. Deployment owners remain responsible for the following.

- Deciding a retention policy (this app does not currently delete old rows).
- Setting `JWT_SECRET_KEY` explicitly (see `.env.example`) — without it, a
  random secret is generated per process start, which silently logs out
  every user on every restart/redeploy. Not a data-exposure risk, but a
  real reliability one worth knowing about.

This file is a technical summary, not a privacy policy — it doesn't
constitute legal advice or a substitute for one if you have real users.
