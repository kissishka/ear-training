export type ModeName = 'major' | 'minor';
export type ScaleDegreeNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Alteration = 'flat' | 'natural' | 'sharp';
export type Clef = 'treble'; // forward-compatible; bass clef = v2

export interface ScaleDegree {
  degree: ScaleDegreeNumber;
  alteration: Alteration;
}

export interface DrillRecipe {
  id: string;           // uuid
  /** User-supplied label for easier recognition. Optional. */
  name?: string;
  tonic: string;        // 'C', 'C#', 'Db', ...
  mode: ModeName;
  length: number;       // 2..16
  allowedScaleDegrees: ScaleDegree[];
  clef: Clef;           // always 'treble' in MVP
  createdAt: number;    // ms epoch
  /** Folder containing this recipe; null/undefined = top-level. */
  folderId?: string | null;
  /**
   * Lowest pitched note allowed in generated content, as a note name with
   * octave (e.g. 'G3'). Optional — when both lowNote and highNote are
   * omitted, modes fall back to their built-in defaults.
   */
  lowNote?: string;
  /** Highest pitched note allowed (e.g. 'E5'). See lowNote. */
  highNote?: string;
}
