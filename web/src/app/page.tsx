import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  MessagesSquare,
  ScanText,
  PencilLine,
  Repeat2,
  Plus,
} from "lucide-react";
import { SectionReveal } from "@/components/Studio";
import { Brand } from "@/components/Brand";
import { AnswerStudy, Example, Entry } from "@/components/Example";
import ProductTour from "@/components/ProductTour";
import { PrintLoop } from "@/components/PrintLoop";
import "./landing.css";

const steps = [
  {
    icon: FileText,
    title: "Share your profile",
    body: "Add a résumé, choose a role and paste a job description if you have one.",
  },
  {
    icon: MessagesSquare,
    title: "Take the interview",
    body: "Speak or type your answers to a recruiter, a technical lead or a rapid-fire coach.",
  },
  {
    icon: ScanText,
    title: "Read your answers",
    body: "Look for patterns in how you structure a story or explain a technical choice.",
  },
  {
    icon: PencilLine,
    title: "Find the gap",
    body: "Use feedback and excerpts from your answer to pick one thing to change.",
  },
  {
    icon: Repeat2,
    title: "Retry and compare",
    body: "Answer the same question again. Compare the wording and the scores side by side.",
  },
];
const details = [
  [
    "A role to aim for",
    "Add a job posting to help the interviewer choose what to ask about your experience.",
  ],
  [
    "Different interviewers",
    "Move from a recruiter’s behavioural questions to a technical discussion. A pressure round can ask for shorter, more direct answers.",
  ],
  [
    "Questions that adapt",
    "The interviewer adjusts difficulty as the session unfolds and can follow up on earlier answers.",
  ],
  [
    "Feedback you can check",
    "Read the original answer beside the evaluation. When the model supplies a matching quote, you can see the words behind the feedback.",
  ],
  [
    "Patterns across answers",
    "Follow a question through your Intelligence Map. Answer DNA links recurring feedback to your own words. Select a skill to compare the answers behind its score.",
  ],
  [
    "A second attempt",
    "Keep the original report, retry one question and take a practice goal into your next session.",
  ],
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
          <a href="#why">Why ReflectAI</a>
          <a href="#how">How it works</a>
          <a href="#preview">Product tour</a>
          <a href="#faq">FAQ</a>
        </nav>
        <Entry />
      </header>
      <section className="intro">
        <div className="lead">
          <p className="kicker">AI interview practice</p>
          <h1>
            Inside your
            <br />
            interview <em>brain.</em>
          </h1>
          <p className="subtitle">
            Turn your résumé into a mock interview. Find recurring gaps, revise an answer and track how your
            skills change.
          </p>
          <div className="hero-links">
            <Link href="/practice" className="action">
              Start practising <ArrowRight size={18} />
            </Link>
            <a href="#replay">
              Explore a replay <ArrowUpRight size={16} />
            </a>
          </div>
          <p className="fineprint">
            No sign-up required <span>·</span> Voice or text
          </p>
        </div>
        <div className="plate">
          <PrintLoop />
          <AnswerStudy />
        </div>
      </section>
      <SectionReveal>
        <section className="vision landing-row" id="why">
          <div>
            <p className="kicker">Why we built ReflectAI</p>
            <h2>
              The problem isn’t a lack of preparation. <em>It’s a lack of understanding.</em>
            </h2>
          </div>
          <div>
            <p>
              You can practise the same story ten times and still leave out the part an interviewer cares
              about. What did you decide? What changed because of it?
            </p>
            <p>
              We built ReflectAI so you can hear your answer the way someone else might. Spot a habit, try a
              different explanation and see what got clearer.
            </p>
          </div>
        </section>
      </SectionReveal>
      <SectionReveal>
        <section id="how" className="landing-row">
          <p className="kicker">How it works</p>
          <h2>
            From first draft to <em>second take.</em>
          </h2>
          <ol className="journey">
            {steps.map(({ title, body, icon: Icon }, i) => (
              <li key={title}>
                <div>
                  <Icon size={21} strokeWidth={1.65} />
                  <span>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        </section>
      </SectionReveal>
      <SectionReveal className="landing-row">
        <ProductTour />
      </SectionReveal>
      <SectionReveal>
        <section className="landing-row differences">
          <div>
            <p className="kicker">In the details</p>
            <h2>
              Practice that <em>listens.</em>
            </h2>
          </div>
          <div>
            {details.map(([name, body]) => (
              <div key={name}>
                <h3>{name}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </section>
      </SectionReveal>
      <SectionReveal>
        <section className="landing-row laboratory">
          <div>
            <p className="kicker">The improvement loop</p>
            <h2>
              One question.
              <br />
              <em>Two answers.</em>
            </h2>
            <ol>
              {[
                "Give your first answer",
                "Read the AI feedback",
                "Identify the gap",
                "Revise your answer",
                "Compare the attempts",
              ].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
            <p className="hint">
              These examples are illustrative. Scores can vary between attempts. Check the reasoning behind
              each change.
            </p>
          </div>
          <Example />
        </section>
      </SectionReveal>
      <section className="landing-row faq" id="faq">
        <h2>
          Questions, <em>answered.</em>
        </h2>
        <div>
          {questions.map(([q, answer]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={18} />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="final-invite">
        <h2>
          Your next interview can be <em>better than your last.</em>
        </h2>
        <Link href="/practice" className="action">
          Start practising <ArrowRight size={17} />
        </Link>
      </section>
      <footer className="mast">
        <Brand />
        <Link href="/overview">Workspace</Link>
        <Link href="/account">Account</Link>
        <Link href="/history">History</Link>
        <a href="#how">How it works</a>
      </footer>
    </div>
  );
}
