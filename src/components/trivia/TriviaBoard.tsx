"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { useGameFx } from "@/components/games/fx";
import { QUESTIONS_PER_GAME } from "@/lib/trivia/puzzle-generator";
import type { TriviaQuestion } from "@/lib/trivia/question-bank";
import type { TriviaAnswer } from "@/lib/trivia/types";

/** What an option looks like once the question is answered */
function optionStyle(index: number, correctIndex: number, answer: TriviaAnswer): string {
  if (index === correctIndex) return "border-fab-win/60 bg-fab-win/15 game-pop"; // the right answer springs forward
  if (index === answer.selectedIndex) return "border-fab-loss/60 bg-fab-loss/15 game-shake"; // a wrong pick shakes
  return "border-fab-border bg-fab-surface/50 opacity-50";
}

export function TriviaBoard({
  questions,
  answers,
  at,
  onAnswer,
  onNext,
}: {
  questions: TriviaQuestion[];
  answers: TriviaAnswer[];
  /** The question on the page. It stays after the answer, until the player goes on. */
  at: number;
  onAnswer: (selectedIndex: number) => void;
  onNext: () => void;
}) {
  const { play, haptic } = useGameFx();
  const text = useRef<HTMLParagraphElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const wentOnAt = useRef(0);
  const question: TriviaQuestion | undefined = questions[at];
  const answer: TriviaAnswer | undefined = answers[at];

  // On small phones the button is behind the bar at the bottom
  useEffect(() => {
    if (!answer) return;
    next.current?.focus({ preventScroll: true });
    next.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [answer]);

  if (!question) return <AllQuestions questions={questions} answers={answers} />;

  function pick(index: number) {
    const correct = index === question!.correctIndex;
    play(correct ? "correct" : "wrong");
    haptic(correct ? "success" : "error");
    onAnswer(index);
  }

  return (
    <div>
      <div className="mb-4 flex justify-center gap-1.5">
        {questions.map(({ id }, i) => {
          const color = answers[i]
            ? answers[i].correct
              ? "bg-fab-win"
              : "bg-fab-loss"
            : i === at
              ? "bg-fab-gold"
              : "bg-fab-border";
          return <div key={id} className={`h-2 w-6 rounded-full transition-colors ${color}`} />;
        })}
      </div>

      <div className="mb-2 text-center">
        <span className="text-[10px] uppercase tracking-wider text-fab-dim">{question.category}</span>
        <p className="text-[10px] text-fab-dim">
          Question {at + 1}/{QUESTIONS_PER_GAME}
        </p>
      </div>

      <p
        ref={text}
        tabIndex={-1}
        className="mb-4 text-center text-sm font-medium leading-relaxed text-fab-text outline-none"
      >
        {question.question}
      </p>

      <div className="space-y-2">
        {question.options.map((option, i) => (
          <button
            key={i}
            onClick={(e) => {
              // The second tap of a double tap on "Next question" isn't an answer
              if (e.timeStamp - wentOnAt.current > 400) pick(i);
            }}
            disabled={!!answer}
            className={`w-full rounded-lg border px-4 py-3 text-left text-sm text-fab-text transition-all ${
              answer
                ? optionStyle(i, question.correctIndex, answer)
                : "cursor-pointer border-fab-border bg-fab-surface hover:border-fab-gold/30 hover:bg-fab-gold/5 active:scale-[0.99]"
            }`}
          >
            <span className="mr-2 font-mono text-xs text-fab-dim">{String.fromCharCode(65 + i)}</span>
            {option}
          </button>
        ))}
      </div>

      {answer && (
        <button
          ref={next}
          onClick={(e) => {
            wentOnAt.current = e.timeStamp;
            onNext();
            text.current?.focus({ preventScroll: true });
          }}
          className="mt-4 flex min-h-11 w-full scroll-mb-24 items-center justify-center gap-2 rounded-lg bg-fab-gold px-4 py-2 text-sm font-bold text-fab-bg transition-all hover:brightness-110 md:scroll-mb-4"
        >
          {at + 1 < questions.length ? "Next question" : "See your result"}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** The day's questions once they are over, with what would have been right. */
function AllQuestions({ questions, answers }: { questions: TriviaQuestion[]; answers: TriviaAnswer[] }) {
  return (
    <ol className="divide-y divide-fab-border/60 rounded-lg border border-fab-border">
      {questions.map(({ id, question, options, correctIndex }, i) => {
        const answer: TriviaAnswer | undefined = answers[i];
        return (
          <li key={id} className="flex gap-2.5 px-3 py-2.5 text-sm">
            {answer?.correct ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-fab-win" strokeWidth={3} aria-label="Right" />
            ) : (
              <X className="mt-0.5 h-4 w-4 shrink-0 text-fab-loss" strokeWidth={3} aria-label="Wrong" />
            )}
            <div className="min-w-0 space-y-0.5">
              <p className="text-fab-muted">{question}</p>
              <p className="font-semibold text-fab-text">{options[correctIndex]}</p>
              {answer && !answer.correct && (
                <p className="text-xs text-fab-loss">You said {options[answer.selectedIndex]}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
