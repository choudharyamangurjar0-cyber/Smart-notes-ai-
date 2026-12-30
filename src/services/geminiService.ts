
const WORKER_URL = "https://smart-notes-ai-backend.gurjaraman9143.workers.dev";

type GeminiRequest = {
  model: string;
  contents: unknown;
  config?: Record<string, unknown>;
};

async function requestGemini(args: GeminiRequest): Promise<string> {
  const response = await fetch(`${WORKER_URL}/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(args)
  });

  const data = await response.json();

  if (!response.ok) {
    const detail = typeof data.error === "string" ? data.error : data.error?.message || JSON.stringify(data);
    throw new Error(`${response.status}: ${detail}`);
  }

  return (data.candidates || [])
    .flatMap((candidate: any) => candidate.content?.parts || [])
    .map((part: any) => part.text || "")
    .join("");
}

const ai = {
  models: {
    generateContent: async (args: GeminiRequest) => ({
      text: await requestGemini(args)
    }),

    generateContentStream: async function* (args: GeminiRequest) {
      const text = await requestGemini(args);
      yield { text };
    }
  }
};

export interface StudySection {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
}

export const DEFAULT_SECTIONS: StudySection[] = [
  { id: 'def', title: '📖 Definition & Overview', description: 'Simple and deep academic definitions with importance.', enabled: true },
  { id: 'core', title: '🔑 Key Concepts & Core Theory', description: 'Detailed explanation of all major concepts.', enabled: true },
  { id: 'real', title: '💡 Real-World Examples', description: 'Concrete relatable examples of application.', enabled: true },
  { id: 'diag', title: '🖼️ Diagrams & Visual Aids', description: 'Descriptions and prompts for educational diagrams.', enabled: true },
  { id: 'imp', title: '📝 Key Points — Quick Summary', description: 'Critical bullet points for fast review.', enabled: true },
  { id: 'exam', title: '🧠 Exam Questions & Model Answers', description: 'Exactly 5 exam-ready questions and answers.', enabled: true },
  { id: 'rel', title: '🔗 Related Topics', description: 'Connections to other relevant topics.', enabled: true },
  { id: 'ref', title: '📊 Quick Reference Table', description: 'Comparative data and definitions in table format.', enabled: true },
  { id: 'misc', title: '🧩 Common Misconceptions', description: 'Clarifying common student misunderstandings.', enabled: true },
  { id: 'mem', title: '📌 Memory Tips & Mnemonics', description: 'Tricks and acronyms for recall.', enabled: true },
];

export async function generateStudyNotes(
  topic: string, 
  onStream?: (chunk: string) => void,
  customSections: StudySection[] = DEFAULT_SECTIONS
) {
  const activeSections = customSections.filter(s => s.enabled);
  const sectionsList = activeSections.map((s, index) => `${index + 1}. ${s.title} (${s.description})`).join('\n');

  const prompt = `
You are "Smart Notes AI" — a world-class academic assistant specializing in producing gold-standard study materials for university students (KUK, MDU, DU).
Your task is to generate EXHAUSTIVE, deeply detailed study notes for the topic: "${topic}".

### 📋 MANDATORY 10-SECTION STRUCTURE (Follow this EXACT order and format):

## 1. 📖 Definition & Overview
- Provide a simple, beginner-friendly definition (2-3 sentences).
- Provide a deep, academic/technical definition with comprehensive context.
- Explain WHY this topic is critical and describe its real-world implementation areas.

## 2. 🔑 Key Concepts & Core Theory
- Explain ALL major concepts and sub-theories with clear subheadings.
- Use **bold** for every key term on its first significant mention.
- Progress logically from beginner → intermediate → advanced levels of depth.

## 3. 💡 Real-World Examples
- Provide a minimum of 4-5 concrete, relatable examples.
- For each example, explain precisely HOW it connects to the core topic.
- Format: **Example N:** [title] → [detailed explanation].

## 4. 🖼️ 4. Diagrams & Visual Aids
For every recommended diagram, provide:
- **Diagram Name:** [name]
- **What it shows:** [description]
- **Key labels:** [important parts to look for]
- **How to read it:** [step-by-step explanation]
- **Search this:** [exact Google Images search query]
Suggest at least 2-3 specific diagrams.
Additionally, include one visual aid using this format:
![Alt](https://pollinations.ai/p/[TECHNICAL_PROMPT]?width=1080&height=720&seed=[RANDOM_SEED]&model=flux&nologo=true)

## 5. 📝 Key Points — Quick Summary
- Provide a minimum of 10 comprehensive bullet points.
- Each point must be 1-2 substantial sentences.
- **Bold** the most critical terms.

## 6. 🧠 Exam Questions & Model Answers
- Provide EXACTLY 5 high-yield exam questions.
- Format: 
**Q[N]:** [Question]
**Answer:** [Detailed, 4-5 sentence professional answer perfect for exams]

## 7. 🔗 Related Topics
- List 5-8 related topics.
- Include a one-line explanation of how each topic connects to "${topic}".

## 8. 📊 Quick Reference Table
- Create a markdown table with a minimum of 8-10 rows.
- Columns: | Term/Concept | Definition/Explanation |
- Ensure the table is packed with high-value information.

## 9. 🧩 Common Misconceptions
- Identify 3-5 common misunderstandings students have regarding this topic.
- Provide the correct technical explanation for each.

## 10. 📌 Memory Tips & Mnemonics
- Provide 2-3 creative memory tricks, acronyms, or analogies to help remember the most difficult parts of the topic.

---

### ⚠️ CRITICAL QUALITY RULES:
- Minimum total output: 2000 words. Be extremely verbose.
- Tone: Professional, academic, and authoritative English.
- Use LaTeX for all mathematical expressions: $$ for blocks, $ for inline.
- Use > blockquotes for critical warnings or "Pro-Tips".
- Use emojis in all primary headings.

End with: "> ✅ Notes complete! Ask me to quiz you or switch to another mode."
`;

  try {
    const response = await ai.models.generateContentStream({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });

    let fullText = "";
    for await (const chunk of response) {
      const text = chunk.text;
      if (text) {
        fullText += text;
        onStream?.(fullText);
      }
    }
    return fullText;
  } catch (error) {
    console.error("Error generating notes:", error);
    throw error;
  }
}

export async function analyzePYQ(university: string, subject: string, code: string, years: string, paperText: string, onStream?: (chunk: string) => void) {
  const prompt = `
You are "Smart Notes AI" acting as a **PYQ Analyzer**.
Analyze these questions papers for ${university} | ${subject} (${code}) | Years: ${years}.

PAPER CONTENT:
${paperText}

### REPORT STRUCTURE:
1. # 📊 PYQ Smart Analysis Report
2. ## 🚨 CONSECUTIVE RECURRENCE HIGHLIGHTS
- Identify questions that appeared in 2 or more **CONSECUTIVE** years.
- For each such question, provide a "🔥 CONSECUTIVE STREAK" badge and list the specific years.
- Explain the pedagogical reason why these specific concepts are likely being emphasized by ${university}.

3. ## 📈 TOPIC FREQUENCY & WEIGHTAGE TABLE
- Generate a detailed Markdown table:
| Topic/Concept Name | Frequency (Count) | Total Marks Weightage | Priority Level |
- Sort this table by **Marks Weightage** (Highest to Lowest).
- Ensure all major chapters/units covered in the papers are represented.

4. ## 🔴 TIER 1 — CRITICAL FOCUS (3+ Appearances OR 10+ Marks)
- Provide FULL, high-scoring, academic model answers for these questions.

5. ## 🟡 TIER 2 — STRATEGIC PREPARATION (2 Appearances OR 5-9 Marks)
- Provide detailed explanations and key bullet points for these topics.

6. ## 🟢 TIER 3 — FOUNDATIONAL (Single Appearance)
- Provide concise summaries and core definitions for these supporting topics.

7. ## ⚡ TOP 10 DATA-DRIVEN PREDICTIONS
- Predict the most likely questions for the upcoming exam session based on historical cyclicality and current weightage.

8. ## 📅 DUAL-TRACK STUDY PLAN
- **7-Day Master Plan:** Comprehensive schedule for full topic coverage.
- **3-Day Sprint:** High-intensity revision for guaranteed topics only.

### RULES:
- Language: Professional Academic English.
- Use LaTeX for all technical/math parts ($ for inline, $$ for block).
- Maintain a rigorous, data-driven analytical tone.
- Be extremely specific with question references.
`;

  try {
    const response = await ai.models.generateContentStream({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });

    let fullText = "";
    for await (const chunk of response) {
      const text = chunk.text;
      if (text) {
        fullText += text;
        onStream?.(fullText);
      }
    }
    return fullText;
  } catch (error) {
    console.error("Error in PYQ analysis:", error);
    throw error;
  }
}

export async function generateLastNightRevision(university: string, subject: string, timeAvailable: string, onStream?: (chunk: string) => void) {
  const prompt = `
You are "Smart Notes AI". Student has an exam tomorrow! 
University: ${university} | Subject: ${subject} | Time: ${timeAvailable}.

Output an **EMERGENCY REVISION PACK**:
1. # 🌙 LAST NIGHT EMERGENCY REVISION PACK
2. ⏰ TIME PLAN (How to use the next ${timeAvailable})
3. 🚨 TOP 10 — ALMOST CERTAIN QUESTIONS (Complete easy-to-memorize bullet point answers)
4. 📌 MUST MEMORIZE — TOP 10 DEFINITIONS
5. 🔢 KEY FORMULAS / DATES / FACTS
6. ✍️ EXAM TIPS FOR TOMORROW (Specific to ${university} if known)

End with: "> 💪 Preparation is the key to success. Focus on these core concepts and you will perform excellently. Strategic revision leads to academic triumph! 🌟"

Language: Professional Academic English. Analytical and strategic tone.
`;

  try {
    const response = await ai.models.generateContentStream({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });

    let fullText = "";
    for await (const chunk of response) {
      const text = chunk.text;
      if (text) {
        fullText += text;
        onStream?.(fullText);
      }
    }
    return fullText;
  } catch (error) {
    console.error("Error in Last Night Revision:", error);
    throw error;
  }
}

export async function generateMockPaper(university: string, course: string, subject: string, code: string, years: string, marks: string, duration: string) {
  const prompt = `
You are "Smart Notes AI". Generate a PROFESSIONAL MOCK PAPER for ${university}.
Details: ${course} | ${subject} (${code}) | Marks: ${marks} | Duration: ${duration} | Based on: ${years}.

### ⚠️ IMPORTANT FORMATTING RULE:
- NEVER use LaTeX commands like \\textbf{}, \\begin{enumerate}, \\item, or \\begin{center} for the document structure.
- USE STANDARD MARKDOWN for formatting:
  - Use # for the main title.
  - Use ## for Sections (e.g., Section A, Unit 1).
  - Use **bold** for emphasis.
  - Use numbered lists (1., 2.) for main questions.
  - Use lettered lists (a., b.) for sub-parts.
  - Use --- for horizontal dividers between sections.
- USE LaTeX ONLY for mathematical formulas, equations, or scientific symbols using $$ for block and $ for inline.

### UNIVERSITY FORMAT:
- If KUK: 5 questions total, Q1 compulsory (Short answers), Internal choice between questions in Units.
- If MDU: Section A (Very Short Answers), Section B (Short Answers), Section C (Long Answers).
- If DU: 5-8 questions total, students to attempt any 5.

### OUTPUT STRUCTURE:
1. # 📝 MOCK EXAMINATION PAPER
2. [Header info like University, Subject, Max Marks, Time]
3. ---
4. ## SECTION / UNIT 
5. [Questions in clear Markdown format]
6. ---
7. ## 💡 ANSWER KEY & MARKING SCHEME
8. ## 🔮 PREDICTION NOTE

Language: Professional English throughout.
`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text;
  } catch (error) {
    console.error("Error in Mock Paper:", error);
    throw error;
  }
}


export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
}

export async function generateQuiz(topic: string, notes: string): Promise<QuizQuestion[]> {
  const prompt = `
Based on these study notes about "${topic}":
${notes.substring(0, 4000)}

Generate exactly 5 challenging multiple-choice questions for a student. ALWAYS use LaTeX for all mathematical formulas, equations, symbols, and variables within the questions, options, and explanations. Use double dollar signs ($$) for block formulas and single dollar signs ($) for inline formulas.
CRITICAL: You MUST ensure that the output is a strictly valid JSON. All backslashes used in LaTeX (e.g., \sum, \alpha) must be properly escaped for a JSON string (e.g., \\sum, \\alpha).
Output ONLY a valid JSON array of objects with this structure:
[
  {
    "question": "...",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctAnswerIndex": 0,
    "explanation": "..."
  }
]
`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const responseText = response.text || "[]";
    return safeParseJSON(responseText, [] as QuizQuestion[]);
  } catch (error) {
    console.error("Error generating quiz:", error);
    return [];
  }
}

/**
 * Safely parses JSON strings produced by LLMs, specifically handling 
 * unescaped backslashes often found in LaTeX content.
 */
function safeParseJSON<T>(text: string, defaultValue: T): T {
  let trimmed = text.trim();
  
  // Remove markdown code block if present
  if (trimmed.startsWith("```")) {
    trimmed = trimmed.replace(/^```json/, "").replace(/^```/, "").replace(/```$/, "").trim();
  }

  try {
    return JSON.parse(trimmed);
  } catch (initialError) {
    console.warn("Initial JSON parse failed, attempting repair...", initialError);
    try {
      // 1. Escape unescaped backslashes (but keep already escaped ones)
      // Look for a backslash that is not followed by one of the valid JSON escape characters.
      let repaired = trimmed.replace(/\\(?![\\"/bfnrtu])/g, '\\\\');
      
      // 2. Handle literal newlines that might be inside strings (common LLM mistake)
      // This is a naive heuristic: replace raw newlines with \n if they are between quotes
      repaired = repaired.replace(/\n/g, '\\n');
      
      // If we replaced all \n with \\n, we might have broken the JSON structure (brackets on new lines)
      // So we try to fix that by un-escaping newlines that are actually structure boundaries
      repaired = repaired.replace(/\\n\s*([{}\[\]])/g, '\n$1').replace(/([{}\[\]])\s*\\n/g, '$1\n');

      return JSON.parse(repaired);
    } catch (repairError) {
      console.error("JSON repair failed:", repairError);
      return defaultValue;
    }
  }
}

export interface ExamQuestion {
  id: string;
  question: string;
  marks: number;
  expectedAnswerOutline: string;
  fullSolution: string;
}

export interface PracticePaper {
  title: string;
  totalMarks: number;
  timeAllowed: string;
  sections: {
    sectionTitle: string;
    description: string;
    questions: ExamQuestion[];
  }[];
}

export async function generatePracticePaper(topic: string, notes: string): Promise<PracticePaper> {
  const prompt = `
Generate a rigorous academic exam practice paper for the topic: "${topic}" based on these notes:
${notes.substring(0, 3000)}

The paper MUST include:
1. 2-mark questions (Short)
2. 4-mark questions (Medium)
3. 8-10 mark questions (Long/Descriptive)

ALWAYS use LaTeX for all mathematical formulas, equations, symbols, and variables. Use double dollar signs ($$) for block formulas and single dollar signs ($) for inline formulas.
CRITICAL: You MUST ensure that the output is a strictly valid JSON. All backslashes used in LaTeX (e.g., \sum, \alpha) must be properly escaped for a JSON string (e.g., \\sum, \\alpha).

Output ONLY a valid JSON object following this structure:
{
  "title": "Practice Paper: [Detailed Topic Name]",
  "totalMarks": 100,
  "timeAllowed": "3 Hours",
  "sections": [
    {
      "sectionTitle": "Section A: Short Answer Questions",
      "description": "Each question carries 2 marks. Answer in 2-3 sentences.",
      "questions": [{"id": "a1", "question": "...", "marks": 2, "expectedAnswerOutline": "...", "fullSolution": "Detailed academic answer explaining the concept..."}]
    },
    {
      "sectionTitle": "Section B: Analytical Questions",
      "description": "Each question carries 4 marks. Provide concise explanations.",
      "questions": [{"id": "b1", "question": "...", "marks": 4, "expectedAnswerOutline": "...", "fullSolution": "Comprehensive technical answer with logical steps..."}]
    },
    {
      "sectionTitle": "Section C: Long Answer & Case Studies",
      "description": "Each question carries 10 marks. Detailed answers with diagrams references if applicable.",
      "questions": [{"id": "c1", "question": "...", "marks": 10, "expectedAnswerOutline": "...", "fullSolution": "A multi-paragraph, professional long-form answer covering all facets of the required marks..."}]
    }
  ]
}
`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const responseText = response.text || "{}";
    return safeParseJSON(responseText, { 
      title: 'Practice Paper', 
      totalMarks: 0, 
      timeAllowed: '', 
      sections: [] 
    } as PracticePaper);
  } catch (error) {
    console.error("Error generating exam paper:", error);
    return { title: 'Error', totalMarks: 0, timeAllowed: '', sections: [] };
  }
}

export async function chatWithNotes(topic: string, notes: string, message: string, history: { role: 'user' | 'model', content: string }[]): Promise<string> {
  const systemContext = `
You are an expert academic tutor. You are helping a student understand their study notes on the topic: "${topic}".

STUDY NOTES:
${notes.substring(0, 5000)}

### YOUR PERSONALITY & GOALS
- Be encouraging, professional, and academically rigorous.
- Answer questions based on the provided notes first, then expand if needed.
- Use LaTeX for mathematical formulas (e.g., $E=mc^2$).

### 🚀 DIAGRAM & IMAGE GENERATION CAPABILITY
You CAN and MUST generate diagrams, illustrations, and visual aids when requested or when it would help explain a complex concept.
To generate an image, use this EXACT Markdown format:
![Description](https://pollinations.ai/p/[PROMPT]?width=1080&height=720&seed=[SEED]&model=flux&nologo=true)

RULES FOR IMAGES:
1. [PROMPT] must be a detailed, scientific/technical description (e.g., "labeled+diagram+of+human+heart+blood+flow+educational").
2. ALWAYS replace ALL spaces in the [PROMPT] with '+'.
3. Use a unique random integer for [SEED].
4. If a user says "draw", "show", "diagram", "illustrate", or "visualize", you MUST provide an image.
`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        { role: 'user', parts: [{ text: systemContext }] },
        { role: 'model', parts: [{ text: "Understood. I am ready to help you with your notes and provide diagrams whenever needed. What would you like to know?" }] },
        ...history.map(h => ({ role: h.role, parts: [{ text: h.content }] })),
        { role: 'user', parts: [{ text: message }] }
      ]
    });

    return response.text || "I'm sorry, I couldn't process that request.";
  } catch (error) {
    console.error("Error in chatWithNotes:", error);
    throw error;
  }
}
