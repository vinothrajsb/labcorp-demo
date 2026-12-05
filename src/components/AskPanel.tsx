"use client";
import { useEffect, useRef, useState } from "react";
import type { AgentResponse } from "@/lib/search/types";
import { AgentAnswer } from "./AgentAnswer";

type Turn = { id: number; text: string; response?: AgentResponse; error?: string };

const SCENARIOS = [
  { title: "Existing test", text: "I need a quantitative serum/plasma glucose test for a clinical study." },
  { title: "Near duplicate", text: "Create a blood sugar test using serum." },
  { title: "No match", text: "We need an anti-Mullerian hormone test for a fertility study." },
];
const MORE = ["fasting blood sugar", "HbA1c", "eGFR 2009", "glucose", "sweat chloride", "CA 125", "hs troponin", "amylase for a new study", "vitamin D", "Na", "2345-7", "kidney function"];

export function AskPanel() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nextId = useRef(1);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);

  async function ask(q: string) {
    const t = q.trim();
    if (!t || busy) return;
    const id = nextId.current++;
    setTurns((xs) => [...xs, { id, text: t }]);
    setText("");
    setBusy(true);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: t, channel: "UI" }) });
      const j = await res.json();
      setTurns((xs) => xs.map((x) => (x.id === id ? (res.ok ? { ...x, response: j } : { ...x, error: j.error }) : x)));
    } catch {
      setTurns((xs) => xs.map((x) => (x.id === id ? { ...x, error: "Couldn't reach the server. Check that it is running and try again." } : x)));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="mx-auto w-full max-w-[860px] flex-1 px-5 pb-40 pt-10">
        {turns.length === 0 ? (
          <div className="pt-[8vh]">
            <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.01em]">What test do you need?</h1>
            <p className="mt-2 max-w-[60ch] text-[15px] text-ink-2">
              Describe it in your own words. I&apos;ll search the global catalog, show the closest existing Test Codes with the reasons they match,
              and tell you whether to reuse one or create a new one.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {SCENARIOS.map((s) => (
                <button key={s.title} onClick={() => ask(s.text)} className="rounded-lg border border-line bg-panel p-4 text-left hover:border-teal">
                  <div className="text-[13px] font-semibold text-teal">{s.title}</div>
                  <div className="mt-1 text-[14px] text-ink-2">&ldquo;{s.text}&rdquo;</div>
                </button>
              ))}
            </div>
            <div className="mt-6 text-[13px] text-muted">Or try</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {MORE.map((m) => (
                <button key={m} onClick={() => ask(m)} className="rounded-full border border-line bg-panel px-3 py-1 text-[13px] text-ink-2 hover:border-teal hover:text-ink">{m}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {turns.map((t) => (
              <section key={t.id} aria-live="polite">
                <div className="mb-3 flex justify-end">
                  <div className="max-w-[80%] rounded-lg bg-ink px-4 py-2.5 text-[15px] text-white">{t.text}</div>
                </div>
                {t.response ? <AgentAnswer r={t.response} /> : t.error ? (
                  <div className="rounded-lg border border-block/30 bg-block-soft px-4 py-3 text-[14px] text-block">{t.error}</div>
                ) : (
                  <div className="rounded-lg border border-line bg-panel px-5 py-4 text-[14px] text-muted">Searching the catalog…</div>
                )}
              </section>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); ask(text); }}
        className="sticky bottom-0 border-t border-line bg-paper/95 px-5 py-4 backdrop-blur"
      >
        <div className="mx-auto flex max-w-[860px] items-end gap-2">
          <label htmlFor="ask" className="sr-only">Describe the test you need</label>
          <textarea
            id="ask" ref={inputRef} rows={1} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text); } }}
            placeholder="e.g. quantitative potassium in urine"
            className="min-h-[46px] flex-1 resize-none rounded-lg border border-line bg-panel px-4 py-3 text-[15px] outline-none focus:border-teal"
          />
          <button type="submit" disabled={busy || !text.trim()} className="h-[46px] rounded-lg bg-teal px-5 text-[14px] font-medium text-white disabled:opacity-40">
            {busy ? "Searching" : "Search"}
          </button>
        </div>
      </form>
    </div>
  );
}
