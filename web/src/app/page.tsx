import Link from "next/link";
import ProductTour from "@/components/ProductTour";
import { redirect } from "next/navigation";
import {
  AudioLines,
  Check,
  ChartNoAxesCombined,
  RotateCcw,
  ArrowUpRight,
  ArrowRight,
  CirclePlay,
  FileScan,
  MessagesSquare,
  Repeat2,
  Plus,
} from "lucide-react";
import { SectionReveal, SpotlightCard } from "@/components/Studio";
import { NeuralField } from "@/components/NeuralField";
import { Brand } from "@/components/Brand";
import { Example, Entry } from "@/components/Example";
import "./landing.css";

const steps = [
  {
    icon: FileScan,
    title: "Bring a real project",
    text: "Paste your résumé or try a sample. Add a job description to find the skills you’ll need to explain.",
  },
  {
    icon: MessagesSquare,
    title: "Talk it through",
    text: "Type or record a response. Start with behavioural questions, then explain your technical choices as the difficulty adapts.",
  },
  {
    icon: Repeat2,
    title: "Rework one answer",
    text: "Find the weakest part of your answer, try a different approach and check whether that skill improved. Take it into the next session.",
  },
];
const questions = [
  [
    "Can I try it without an account?",
    "Yes. Pick a sample résumé in Practice or use your own. You can review a report and compare answers as a guest. Download the PDF before leaving if you want a copy.",
  ],
  [
    "What goes into a score?",
    "The AI evaluates four criteria per round. Behavioural answers are judged on structure, relevance, communication and confidence. Technical answers are judged on correctness, clarity, depth and completeness. Scores are practice estimates and can vary across attempts.",
  ],
  [
    "Can I practise without a microphone?",
    "Yes. You can type every answer. Recording is optional and transcription needs a configured speech service. You can edit the transcript before submitting.",
  ],
  [
    "Where does my data go?",
    "Your résumé goes to the interview server. Relevant context and answers are processed by the configured model. Transcribing sends your recording to Groq. The browser keeps a recovery snapshot during an interview. Database saving is optional where available. Revisions stay in this workspace until refresh or sign-out. You can choose to remember the skill names and scores on this device.",
  ],
  [
    "Will these questions come up in my interview?",
    "The questions are practice suggestions based on your materials. No one here knows what an employer will ask.",
  ],
];
export default async function Landing({ searchParams }: { searchParams: Promise<{ reset_token?: string }> }) {
  const { reset_token } = await searchParams;
  if (reset_token) redirect("/reset-password?token=" + encodeURIComponent(reset_token));
  return (
    <div className="landing">
      <header className="mast">
        <Brand />
        <nav aria-label="About ReflectAI">
          <a href="#how">How it works</a>
          <a href="#preview">Product tour</a>
          <a href="#replay">Replay studio</a>
          <a href="#faq">FAQ</a>
        </nav>
        <Entry />
      </header>
      <section className="intro">
        <NeuralField />
        <div className="lead">
          <div className="hero-kicker">
            <span>
              <AudioLines size={16} />
            </span>
            AI interview coach
          </div>
          <h1>
            Inside your
            <br />
            <em>interview brain.</em>
          </h1>
          <p>
            Practise with an adaptive AI interviewer. Find the gaps in your answers, retry the hard questions
            and see exactly what improved.
          </p>
          <div className="hero-actions">
            <Link href="/practice" className="action">
              Start practising <ArrowRight size={18} />
            </Link>
            <a href="#replay" className="quiet-action">
              <CirclePlay size={18} />
              Explore a replay
            </a>
          </div>
          <div className="assurances">
            <Check size={15} /> No sign-up required <i /> <Check size={15} /> Voice or text
          </div>
        </div>
      </section>
      <SpotlightCard className="tour-strip">
        {[
          {
            icon: MessagesSquare,
            title: "Adaptive interviews",
            body: "Questions that follow your experience.",
            to: "/practice",
          },
          {
            icon: ChartNoAxesCombined,
            title: "Answer insights",
            body: "Feedback tied to your own words.",
            to: "#preview",
          },
          {
            icon: RotateCcw,
            title: "Replay studio",
            body: "Retry, compare and track progress.",
            to: "#replay",
          },
        ].map(({ icon: Icon, title, body, to }) => (
          <Link href={to} key={title}>
            <span className="feature-icon">
              <Icon size={23} strokeWidth={1.75} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{body}</small>
            </span>
            <ArrowUpRight className="feature-arrow" size={16} />
          </Link>
        ))}
      </SpotlightCard>
      <SectionReveal>
        <section id="how" className="home-section">
          <p className="ri-eyebrow">How it works</p>
          <h2 className="editorial">A practice loop built around you.</h2>
          <div className="step-grid">
            {steps.map(({ icon: Icon, title, text }) => (
              <SpotlightCard key={title}>
                <Icon size={24} strokeWidth={1.6} />
                <h3>{title}</h3>
                <p>{text}</p>
              </SpotlightCard>
            ))}
          </div>
        </section>
      </SectionReveal>
      <SectionReveal className="home-section">
        <ProductTour />
      </SectionReveal>
      <SectionReveal className="home-section showcase">
        <div className="trust">
          <h2 className="editorial">See the evidence behind each score.</h2>
          <p>
            Review your own words alongside the AI’s feedback. Job match uses weighted résumé checks. Optional
            AI commentary stays separate. A retry leaves your original report intact.
          </p>
        </div>
        <Example />
      </SectionReveal>
      <section id="faq" className="home-section faq">
        <h2 className="editorial">Questions, answered.</h2>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="final-invite">
        <h2 className="editorial">Ready for your next question?</h2>
        <Link href="/practice" className="action">
          Start practising <ArrowRight size={16} />
        </Link>
      </div>
      <footer className="mast">
        <Brand />
        <Link href="/overview">Workspace</Link>
        <Link href="/account">Account</Link>
        <Link href="/practice" className="inline-action">
          Start practising <ArrowRight size={16} />
        </Link>
      </footer>
    </div>
  );
}
