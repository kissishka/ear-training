import { useState } from 'react';
import StaffAnswerInterface from '../components/StaffAnswerInterface';
import DegreeButtonAnswerInterface from '../components/DegreeButtonAnswerInterface';
import type { ScaleDegree } from '../types/recipe';

export default function DevWidgetsPage() {
  const [last, setLast] = useState<ScaleDegree | null>(null);

  const altSymbol = (a: ScaleDegree['alteration']) =>
    a === 'flat' ? '♭' : a === 'sharp' ? '♯' : '♮';

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif', maxWidth: 600 }}>
      <h1>Widget Demo — Dev Only</h1>
      {last && (
        <p>
          Last answer: degree <strong>{last.degree}</strong>{altSymbol(last.alteration)}
        </p>
      )}
      <section style={{ marginBottom: 32 }}>
        <h2>Staff Answer Interface</h2>
        <StaffAnswerInterface tonic="C" mode="major" onAnswer={setLast} />
      </section>
      <section>
        <h2>Degree Button Answer Interface</h2>
        <DegreeButtonAnswerInterface tonic="C" mode="major" onAnswer={setLast} />
      </section>
    </div>
  );
}
