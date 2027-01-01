import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  BookOpen,
  GraduationCap,
  Copy,
  Check,
  Printer,
  FilePlus,
  Sparkles,
  Loader2,
  BrainCircuit,
  Brain,
  ArrowRight,
  RotateCcw,
  XCircle,
  Timer,
  Pause,
  Play,
  Bold,
  Italic,
  Underline,
  Edit3,
  Eye,
  ZoomIn,
  ZoomOut,
  Maximize,
  MessageSquare,
  Send,
  History,
  Menu,
  X,
  Download,
  Trash2,
  Search,
  List,
  RefreshCw,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import 'katex/dist/katex.min.css';
import { motion, AnimatePresence } from 'motion/react';
import html2pdf from 'html2pdf.js';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import {
  generateStudyNotes,
  generateQuiz,
  QuizQuestion,
  generatePracticePaper,
  PracticePaper,
  chatWithNotes,
  StudySection,
  DEFAULT_SECTIONS,
  analyzePYQ,
  generateLastNightRevision,
  generateMockPaper,
} from './services/geminiService';
import { cn } from './lib/utils';
import { BannerAd, NativeAd } from './Ads';
import {
  HistoryItem,
  HistoryInputs,
  HistoryMode,
  ChatMessage,
  buildHistoryMeta,
  buildRequestKey,
  deleteHistoryItem,
  findHistoryMatch,
  getAllHistoryItems,
  getHistoryModeLabel,
  saveHistoryItem,
  updateHistoryItem,
} from './lib/historyDb';

type StudyState =
  | 'idle'
  | 'generating'
  | 'viewing'
  | 'quizzing'
  | 'quiz-loading'
  | 'quiz-results'
  | 'exam-prep'
  | 'exam-prep-loading'
  | 'mode-selector'
  | 'input-step'
  | 'history';

type Mode = HistoryMode;

const ACADEMIC_QUOTES = [
  'Education is the most powerful weapon which you can use to change the world.',
  'The beautiful thing about learning is that no one can take it away from you.',
  'Intellectual growth should commence at birth and cease only at death.',
  'Live as if you were to die tomorrow. Learn as if you were to live forever.',
  'Success is the sum of small efforts, repeated day in and day out.',
];

function createHistoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatHistoryDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

export default function App() {
  const [topic, setTopic] = useState('');
  const [university, setUniversity] = useState('');
  const [subject, setSubject] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [years, setYears] = useState('');
  const [course, setCourse] = useState('');
  const [marks, setMarks] = useState('');
  const [duration, setDuration] = useState('');
  const [timeAvailable, setTimeAvailable] = useState('');
  const [hasPapers, setHasPapers] = useState('yes');
  const [paperText, setPaperText] = useState('');

  const [activeMode, setActiveMode] = useState<Mode | null>(null);
  const [subStep, setSubStep] = useState(0);

  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<StudyState>('idle');
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [practicePaper, setPracticePaper] = useState<PracticePaper | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [timeLeft, setTimeLeft] = useState(300);
  const [isTimerPaused, setIsTimerPaused] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [sections, setSections] = useState<StudySection[]>(DEFAULT_SECTIONS);
  const [showSectionManager, setShowSectionManager] = useState(false);
  const [dynamicHeadings, setDynamicHeadings] = useState<{ id: string; text: string }[]>([]);

  // Mobile UI state
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // API usage & History state
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyModeFilter, setHistoryModeFilter] = useState<'all' | Mode>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [openedFromHistoryNotice, setOpenedFromHistoryNotice] = useState(false);
  const [returnStatusFromHistory, setReturnStatusFromHistory] = useState<StudyState>('idle');

  const notesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const mobileChatScrollRef = useRef<HTMLDivElement>(null);
  const isGeneratingRef = useRef(false);
  const isQuizLoadingRef = useRef(false);
  const isPaperLoadingRef = useRef(false);
  const skipNextNotesSyncRef = useRef(false);

  const displayTitle = topic.trim() || subject.trim() || 'Study Notes';
  const hasSavedQuiz = quizQuestions.length > 0;
  const hasSavedPaper = Boolean(practicePaper && practicePaper.sections && practicePaper.sections.length > 0);

  useEffect(() => {
    if (status === 'viewing') {
      const timer = setTimeout(() => {
        const headings = Array.from(document.querySelectorAll('.markdown-body h2'));
        setDynamicHeadings(
          headings.map((h, i) => {
            if (!h.id) h.id = `heading-${i}`;
            return { id: h.id, text: h.textContent || '' };
          })
        );
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [status, notes, isEditing]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
    if (mobileChatScrollRef.current) {
      mobileChatScrollRef.current.scrollTop = mobileChatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, showMobileChat]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (status === 'quizzing' && !isTimerPaused && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && status === 'quizzing') {
      setStatus('quiz-results');
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status, isTimerPaused, timeLeft]);

  useEffect(() => {
    if (status === 'generating') {
      const interval = setInterval(() => {
        setQuoteIdx((prev) => (prev + 1) % ACADEMIC_QUOTES.length);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [status]);

  // Persist live edits to the active history record (debounced)
  useEffect(() => {
    if (status !== 'viewing' || !currentHistoryId || !notes) return;
    if (skipNextNotesSyncRef.current) {
      skipNextNotesSyncRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      updateHistoryItem(currentHistoryId, { notes }).catch((err) => {
        console.error('Failed to sync edited notes to history:', err);
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [notes, currentHistoryId, status]);

  const refreshHistory = async () => {
    setHistoryLoading(true);
    try {
      const items = await getAllHistoryItems();
      setHistoryItems(items);
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    refreshHistory();
  }, []);

  const getCurrentInputs = (): HistoryInputs => ({
    topic,
    university,
    subject,
    subjectCode,
    years,
    course,
    marks,
    duration,
    timeAvailable,
    hasPapers,
    paperText,
    sections: activeMode === 1 ? sections : undefined,
  });

  const openSavedItem = (item: HistoryItem, showNotice = true) => {
    skipNextNotesSyncRef.current = true;
    setActiveMode(item.mode);
    setTopic(item.inputs.topic || '');
    setUniversity(item.inputs.university || '');
    setSubject(item.inputs.subject || '');
    setSubjectCode(item.inputs.subjectCode || '');
    setYears(item.inputs.years || '');
    setCourse(item.inputs.course || '');
    setMarks(item.inputs.marks || '');
    setDuration(item.inputs.duration || '');
    setTimeAvailable(item.inputs.timeAvailable || '');
    setHasPapers(item.inputs.hasPapers || 'yes');
    setPaperText(item.inputs.paperText || '');
    if (item.inputs.sections && item.inputs.sections.length > 0) {
      setSections(item.inputs.sections);
    }
    setNotes(item.notes || '');
    setQuizQuestions(item.quizQuestions || []);
    setPracticePaper(item.practicePaper || null);
    setChatMessages(item.chatMessages || []);
    setCurrentHistoryId(item.id);
    setCurrentQuestionIdx(0);
    setQuizScore(0);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setTimeLeft(300);
    setIsTimerPaused(false);
    setIsEditing(false);
    setShowMobileMenu(false);
    setShowMobileChat(false);
    setOpenedFromHistoryNotice(showNotice);
    setError(null);
    setStatus('viewing');
  };

  const openHistoryScreen = () => {
    setReturnStatusFromHistory(status === 'history' ? 'idle' : status);
    setShowMobileMenu(false);
    setShowMobileChat(false);
    setPendingDeleteId(null);
    setStatus('history');
    refreshHistory();
  };

  const handleDeleteHistory = async (id: string) => {
    try {
      await deleteHistoryItem(id);
      setHistoryItems((prev) => prev.filter((item) => item.id !== id));
      if (currentHistoryId === id) {
        setCurrentHistoryId(null);
      }
      setPendingDeleteId(null);
    } catch (err) {
      console.error('Failed to delete history item:', err);
    }
  };

  const executeGeneration = async (modeToRun: Mode, inputs: HistoryInputs) => {
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setIsGenerating(true);
    setOpenedFromHistoryNotice(false);
    setError(null);
    setStatus('generating');
    setNotes('');
    setQuizQuestions([]);
    setPracticePaper(null);
    setChatMessages([]);
    setCurrentHistoryId(null);
    setIsEditing(false);

    let generatedText = '';

    try {
      if (modeToRun === 1) {
        generatedText = await generateStudyNotes(
          inputs.topic || inputs.subject,
          (chunk) => setNotes(chunk),
          inputs.sections || sections
        );
      } else if (modeToRun === 2) {
        generatedText = await analyzePYQ(
          inputs.university,
          inputs.subject,
          inputs.subjectCode,
          inputs.years,
          inputs.paperText,
          (chunk) => setNotes(chunk)
        );
      } else if (modeToRun === 4) {
        generatedText = await generateLastNightRevision(
          inputs.university,
          inputs.subject,
          inputs.timeAvailable,
          (chunk) => setNotes(chunk)
        );
      } else if (modeToRun === 3) {
        const mockPaper = await generateMockPaper(
          inputs.university,
          inputs.course,
          inputs.subject,
          inputs.subjectCode,
          inputs.years,
          inputs.marks,
          inputs.duration
        );
        generatedText = mockPaper;
        setNotes(mockPaper);
      }

      if (!generatedText || !generatedText.trim()) {
        throw new Error('Received empty response.');
      }

      const now = Date.now();
      const { title, subtitle } = buildHistoryMeta(modeToRun, inputs);
      const newItem: HistoryItem = {
        id: createHistoryId(),
        mode: modeToRun,
        requestKey: buildRequestKey(modeToRun, inputs),
        title,
        subtitle,
        inputs,
        notes: generatedText,
        quizQuestions: [],
        practicePaper: null,
        chatMessages: [],
        createdAt: now,
        updatedAt: now,
      };

      skipNextNotesSyncRef.current = true;
      setCurrentHistoryId(newItem.id);
      setStatus('viewing');

      // Only save complete, successful results; ignore IndexedDB errors so app keeps working
      try {
        await saveHistoryItem(newItem);
        setHistoryItems((prev) => [newItem, ...prev.filter((i) => i.id !== newItem.id)]);
      } catch (saveErr) {
        console.error('Failed to save to history:', saveErr);
      }
    } catch (err) {
      console.error(err);
      const reason = err instanceof Error ? err.message : String(err);
      setError(reason.startsWith('429')
        ? 'The AI usage limit is reached. Please try again later.'
        : `Failed to generate. ${reason}`);
      setStatus('input-step');
    } finally {
      isGeneratingRef.current = false;
      setIsGenerating(false);
    }
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isGeneratingRef.current || !activeMode) return;

    const inputs = getCurrentInputs();

    try {
      const existing = await findHistoryMatch(activeMode, inputs);
      if (existing) {
        openSavedItem(existing, true);
        return;
      }
    } catch (err) {
      console.error('History check failed; continuing with generation:', err);
    }

    await executeGeneration(activeMode, inputs);
  };

  const handleCopy = () => {
    if (!notes) return;
    const onDone = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(notes)
        .then(onDone)
        .catch(() => {
          const ta = document.createElement('textarea');
          ta.value = notes;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          onDone();
        });
    } else {
      const ta = document.createElement('textarea');
      ta.value = notes;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onDone();
    }
  };

  const handlePrint = () => {
    setShowMobileMenu(false);
    setTimeout(() => window.print(), 100);
  };

  const handleDownloadPDF = async () => {
    if (!notesRef.current || isExportingPdf) return;
    setShowMobileMenu(false);
    setIsExportingPdf(true);

    const wasEditing = isEditing;
    if (wasEditing) setIsEditing(false);

    let cloneHost: HTMLDivElement | null = null;

    try {
      // Wait for React to render preview mode if switching from edit mode
      await new Promise((resolve) => setTimeout(resolve, wasEditing ? 350 : 120));

      const source = notesRef.current;
      if (!source) return;

      // Clone content into a flat, fixed-width A4-friendly container directly on document.body
      // so mobile overflow/h-screen containers never clip the PDF on Android Chrome.
      cloneHost = document.createElement('div');
      cloneHost.style.position = 'absolute';
      cloneHost.style.top = '0';
      cloneHost.style.left = '0';
      cloneHost.style.zIndex = '90';
      cloneHost.style.background = '#ffffff';
      cloneHost.style.pointerEvents = 'none';
      cloneHost.style.height = 'auto';
      cloneHost.style.overflow = 'visible';

      const clonedContent = source.cloneNode(true) as HTMLElement;
      clonedContent.style.overflow = 'visible';
      clonedContent.style.maxHeight = 'none';
      clonedContent.style.height = 'auto';
      clonedContent.style.border = 'none';
      clonedContent.style.boxShadow = 'none';
      clonedContent.style.borderRadius = '0';
      clonedContent.style.margin = '0';
      clonedContent.style.padding = '0';
      clonedContent.querySelectorAll('.no-print').forEach((el) => el.remove());

      // html2pdf copies the element it is given, so that element must not be positioned
      const page = document.createElement('div');
      page.className = 'pdf-export-clone';
      page.appendChild(clonedContent);
      cloneHost.appendChild(page);
      document.body.appendChild(cloneHost);

      // Give layout and fonts a moment to settle
      await new Promise((resolve) => setTimeout(resolve, 150));

      const fullHeight = Math.max(cloneHost.scrollHeight, cloneHost.offsetHeight);
      const safeScale =
        fullHeight > 12000 ? 0.85 : fullHeight > 8000 ? 1.0 : fullHeight > 5000 ? 1.25 : 1.5;
      const safeName = displayTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Notes';

      const opt = {
        margin: [10, 8, 10, 8] as [number, number, number, number],
        filename: `SmartNotes_${safeName}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.95 },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] as ('avoid-all' | 'css' | 'legacy')[] },
        html2canvas: {
          scale: safeScale,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
      };

      const worker = html2pdf().set(opt).from(page);
      const pdfInstance = await worker.toPdf().get('pdf');
      const blob = pdfInstance.output('blob') as Blob;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SmartNotes_${safeName}.pdf`;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error('PDF export failed:', err);
      setError('PDF export failed. You can also try Print / Save as PDF.');
    } finally {
      if (cloneHost && cloneHost.parentNode) {
        cloneHost.parentNode.removeChild(cloneHost);
      }
      if (wasEditing) setIsEditing(true);
      setIsExportingPdf(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chatInput.trim() || isChatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    const historySnapshot = [...chatMessages];
    const withUserMsg: ChatMessage[] = [...historySnapshot, { role: 'user', content: userMessage }];
    setChatMessages(withUserMsg);
    setIsChatLoading(true);

    try {
      const response = await chatWithNotes(displayTitle, notes, userMessage, historySnapshot);
      const updatedMessages: ChatMessage[] = [...withUserMsg, { role: 'model', content: response }];
      setChatMessages(updatedMessages);
      if (currentHistoryId) {
        updateHistoryItem(currentHistoryId, { chatMessages: updatedMessages }).catch((err) =>
          console.error('Failed to save chat history:', err)
        );
      }
    } catch (err) {
      console.error(err);
      const failedMessages: ChatMessage[] = [
        ...withUserMsg,
        { role: 'model', content: 'Sorry, I had trouble answering that. Please try again.' },
      ];
      setChatMessages(failedMessages);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleFormat = (type: 'bold' | 'italic' | 'underline') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = notes.substring(start, end);

    let formattedText = selectedText;
    switch (type) {
      case 'bold':
        formattedText = `**${selectedText}**`;
        break;
      case 'italic':
        formattedText = `*${selectedText}*`;
        break;
      case 'underline':
        formattedText = `<u>${selectedText}</u>`;
        break;
    }

    const newNotes = notes.substring(0, start) + formattedText + notes.substring(end);
    setNotes(newNotes);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + (type === 'underline' ? 3 : type === 'bold' ? 2 : 1),
        start + formattedText.length - (type === 'underline' ? 4 : type === 'bold' ? 2 : 1)
      );
    }, 0);
  };

  const handleNew = () => {
    setTopic('');
    setSubject('');
    setUniversity('');
    setSubjectCode('');
    setYears('');
    setCourse('');
    setMarks('');
    setDuration('');
    setTimeAvailable('');
    setPaperText('');
    setNotes('');
    setStatus('idle');
    setActiveMode(null);
    setSubStep(0);
    setQuizQuestions([]);
    setPracticePaper(null);
    setChatMessages([]);
    setCurrentHistoryId(null);
    setCurrentQuestionIdx(0);
    setQuizScore(0);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setTimeLeft(300);
    setIsTimerPaused(false);
    setSections(DEFAULT_SECTIONS);
    setShowMobileMenu(false);
    setShowMobileChat(false);
    setOpenedFromHistoryNotice(false);
    setError(null);
    setIsEditing(false);
  };

  const moveSection = (index: number, direction: 'up' | 'down') => {
    const newSections = [...sections];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newSections.length) return;

    [newSections[index], newSections[targetIndex]] = [newSections[targetIndex], newSections[index]];
    setSections(newSections);
  };

  const toggleSection = (id: string) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  };

  const renameSection = (id: string, newTitle: string) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, title: newTitle } : s)));
  };

  const resetQuizState = () => {
    setCurrentQuestionIdx(0);
    setQuizScore(0);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setTimeLeft(300);
    setIsTimerPaused(false);
  };

  const handleStartQuiz = async (forceNew = false) => {
    setShowMobileMenu(false);
    // Reopen saved quiz without calling API
    if (!forceNew && hasSavedQuiz) {
      resetQuizState();
      setStatus('quizzing');
      return;
    }

    if (isQuizLoadingRef.current) return;
    isQuizLoadingRef.current = true;
    setStatus('quiz-loading');

    try {
      const q = await generateQuiz(displayTitle, notes);
      setQuizQuestions(q);
      resetQuizState();
      setStatus('quizzing');

      if (currentHistoryId && q.length > 0) {
        updateHistoryItem(currentHistoryId, { quizQuestions: q }).catch((err) =>
          console.error('Failed to save quiz to history:', err)
        );
        setHistoryItems((prev) =>
          prev.map((item) =>
            item.id === currentHistoryId ? { ...item, quizQuestions: q, updatedAt: Date.now() } : item
          )
        );
      }
    } catch (err) {
      console.error(err);
      setError('Failed to load quiz. Please try again.');
      setStatus('viewing');
    } finally {
      isQuizLoadingRef.current = false;
    }
  };

  const handleCreatePracticePaper = async (forceNew = false) => {
    setShowMobileMenu(false);
    // Reopen saved practice paper without calling API
    if (!forceNew && hasSavedPaper) {
      setStatus('exam-prep');
      return;
    }

    if (isPaperLoadingRef.current) return;
    isPaperLoadingRef.current = true;
    setStatus('exam-prep-loading');

    try {
      const paper = await generatePracticePaper(displayTitle, notes);
      setPracticePaper(paper);
      setStatus('exam-prep');

      if (currentHistoryId && paper && paper.title !== 'Error' && Array.isArray(paper.sections) && paper.sections.length > 0) {
        updateHistoryItem(currentHistoryId, { practicePaper: paper }).catch((err) =>
          console.error('Failed to save practice paper to history:', err)
        );
        setHistoryItems((prev) =>
          prev.map((item) =>
            item.id === currentHistoryId ? { ...item, practicePaper: paper, updatedAt: Date.now() } : item
          )
        );
      }
    } catch (err) {
      console.error(err);
      setError('Failed to generate practice paper. Please try again.');
      setStatus('viewing');
    } finally {
      isPaperLoadingRef.current = false;
    }
  };

  const handleAnswerSelect = (idx: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(idx);
    setShowExplanation(true);
    if (idx === quizQuestions[currentQuestionIdx].correctAnswerIndex) {
      setQuizScore((prev) => prev + 1);
    }
  };

  const handleNextQuestion = () => {
    setSelectedAnswer(null);
    setShowExplanation(false);
    if (currentQuestionIdx < quizQuestions.length - 1) {
      setCurrentQuestionIdx((prev) => prev + 1);
    } else {
      setStatus('quiz-results');
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const scrollToHeading = (id: string) => {
    setShowMobileMenu(false);
    setTimeout(() => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }, 50);
  };

  const filteredHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    return historyItems.filter((item) => {
      if (historyModeFilter !== 'all' && item.mode !== historyModeFilter) return false;
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.subtitle.toLowerCase().includes(query) ||
        item.inputs.university.toLowerCase().includes(query) ||
        item.inputs.subject.toLowerCase().includes(query) ||
        item.inputs.course.toLowerCase().includes(query) ||
        item.inputs.topic.toLowerCase().includes(query) ||
        item.inputs.subjectCode.toLowerCase().includes(query) ||
        item.notes.toLowerCase().includes(query)
      );
    });
  }, [historyItems, historySearch, historyModeFilter]);

  const wordCount = notes.split(/\s+/).filter(Boolean).length;
  const readTime = Math.ceil(wordCount / 200);

  const getMotivationalMessage = (score: number, total: number) => {
    if (total === 0) return 'Review the notes and try again to improve!';
    const percentage = (score / total) * 100;
    if (percentage === 100) return "Academic Excellence! You've mastered this topic.";
    if (percentage >= 80) return 'Outstanding Performance! Your understanding is very strong.';
    if (percentage >= 60) return "Good progress. With a bit more review, you'll be an expert.";
    return 'Learning is a journey. Review the notes and try again to improve!';
  };

  const renderChatContent = (scrollRef: React.RefObject<HTMLDivElement | null>) => (
    <>
      <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2 custom-scrollbar min-h-0">
        {chatMessages.length === 0 ? (
          <div className="text-center py-8">
            <MessageSquare className="w-8 h-8 text-gray-200 mx-auto mb-3" />
            <p className="text-[11px] text-gray-400 leading-relaxed px-4">
              Ask follow-up questions or request diagrams about these notes. Examples: &quot;Draw a diagram of the concept in section 2&quot;, &quot;Explain this with an illustration&quot;, etc.
            </p>
          </div>
        ) : (
          chatMessages.map((msg, i) => (
            <div
              key={i}
              className={cn(
                'max-w-[88%] rounded-2xl p-3 text-xs leading-relaxed break-words',
                msg.role === 'user'
                  ? 'bg-indigo-50 text-indigo-900 ml-auto rounded-tr-none border border-indigo-100/50'
                  : 'bg-gray-50 text-gray-800 mr-auto rounded-tl-none border border-gray-100 shadow-sm'
              )}
            >
              <ReactMarkdown
                remarkPlugins={[remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={{
                  p: 'div',
                  img: ({ ...props }) => (
                    <span className="block my-2">
                      <img
                        {...props}
                        className="rounded-lg shadow-md border border-gray-100 max-w-full h-auto"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    </span>
                  ),
                }}
              >
                {msg.content}
              </ReactMarkdown>
            </div>
          ))
        )}
        {isChatLoading && (
          <div className="bg-gray-50 text-gray-400 mr-auto rounded-2xl rounded-tl-none p-3 text-xs border border-gray-100 animate-pulse italic">
            Thinking...
          </div>
        )}
      </div>

      <form onSubmit={handleSendMessage} className="relative mt-auto shrink-0">
        <input
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder="Ask follow-up..."
          className="w-full pl-3 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-brand-primary focus:bg-white transition-all shadow-inner"
        />
        <button
          type="submit"
          disabled={!chatInput.trim() || isChatLoading}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-brand-primary disabled:opacity-30 disabled:pointer-events-none transition-colors"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </>
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-bg-main selection:bg-indigo-100 selection:text-indigo-900 border-t-4 border-brand-primary">
      {status === 'idle' && (
        <div className="absolute top-4 left-4 right-4 sm:top-8 sm:left-8 sm:right-8 z-40 flex items-center justify-between gap-2">
          <p className="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-[0.12em] md:tracking-[0.2em] truncate">
            Developer: Choudhary Aman Gurjar
          </p>
          <button
            onClick={openHistoryScreen}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-700 hover:border-brand-primary hover:text-brand-primary shadow-sm transition-all"
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
            {historyItems.length > 0 && (
              <span className="px-1.5 py-0.5 bg-indigo-50 text-brand-primary rounded-md text-[10px]">
                {historyItems.length}
              </span>
            )}
          </button>
        </div>
      )}

      {/* PDF Export overlay while html2canvas captures the full-width clone */}
      <AnimatePresence>
        {isExportingPdf && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center no-print"
          >
            <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" />
            <h3 className="text-lg font-bold text-gray-900">Preparing PDF Download...</h3>
            <p className="text-sm text-gray-500 mt-1">Capturing the complete document for your device.</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Section Manager Modal */}
      <AnimatePresence>
        {showSectionManager && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/20 backdrop-blur-sm no-print">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-gray-100 flex flex-col max-h-[85vh]"
            >
              <div className="p-4 sm:p-8 border-b border-gray-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Customize Notes</h2>
                  <p className="text-[11px] sm:text-xs text-gray-400 uppercase tracking-widest mt-1">
                    Configure your ideal study structure
                  </p>
                </div>
                <button
                  onClick={() => setShowSectionManager(false)}
                  className="p-2 hover:bg-gray-100 rounded-xl transition-all shrink-0"
                  aria-label="Close customize modal"
                >
                  <XCircle className="w-6 h-6 text-gray-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-3 custom-scrollbar">
                {sections.map((section, idx) => (
                  <div
                    key={section.id}
                    className={cn(
                      'flex items-center gap-2 sm:gap-4 p-3 sm:p-4 rounded-2xl border transition-all',
                      section.enabled ? 'bg-white border-gray-200 shadow-sm' : 'bg-gray-50 border-gray-100 opacity-60'
                    )}
                  >
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        onClick={() => moveSection(idx, 'up')}
                        disabled={idx === 0}
                        className="p-1 hover:bg-gray-100 rounded disabled:opacity-20"
                        aria-label="Move up"
                      >
                        <Play className="w-3 h-3 -rotate-90 fill-current" />
                      </button>
                      <button
                        onClick={() => moveSection(idx, 'down')}
                        disabled={idx === sections.length - 1}
                        className="p-1 hover:bg-gray-100 rounded disabled:opacity-20"
                        aria-label="Move down"
                      >
                        <Play className="w-3 h-3 rotate-90 fill-current" />
                      </button>
                    </div>

                    <div className="flex-1 min-w-0">
                      <input
                        value={section.title}
                        onChange={(e) => renameSection(section.id, e.target.value)}
                        className="w-full font-bold text-gray-900 bg-transparent border-none focus:ring-0 p-0 text-sm"
                      />
                      <p className="text-[10px] text-gray-500 mt-1 break-words">{section.description}</p>
                    </div>

                    <button
                      onClick={() => toggleSection(section.id)}
                      className={cn(
                        'shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all',
                        section.enabled
                          ? 'bg-green-50 text-green-700 border border-green-100'
                          : 'bg-gray-200 text-gray-500'
                      )}
                    >
                      {section.enabled ? 'On' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-4 sm:p-8 border-t border-gray-100 flex flex-wrap justify-end gap-3">
                <button
                  onClick={() => setSections(DEFAULT_SECTIONS)}
                  className="px-4 sm:px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-gray-900 transition-all"
                >
                  Reset Defaults
                </button>
                <button
                  onClick={() => setShowSectionManager(false)}
                  className="px-6 sm:px-8 py-2.5 bg-brand-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-brand-secondary shadow-lg shadow-indigo-100 transition-all"
                >
                  Save Configuration
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {status === 'idle' && (
          <motion.main
            key="idle"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            className="max-w-5xl mx-auto px-4 sm:px-6 pt-20 sm:pt-32 pb-16 sm:pb-20 text-center"
          >
            <div className="flex justify-center mb-8 sm:mb-10">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-brand-primary rounded-3xl flex items-center justify-center text-white font-bold text-2xl sm:text-3xl shadow-2xl shadow-indigo-200 rotate-3 transition-transform hover:rotate-0">
                Σ
              </div>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-7xl font-black tracking-tight text-gray-900 mb-4 uppercase italic break-words">
              Smart Notes <span className="text-brand-primary">AI</span>
            </h1>
            <p className="text-lg sm:text-2xl font-medium text-gray-500 mb-2">Welcome to Smart Notes AI</p>
            <p className="text-base sm:text-xl text-gray-400 mb-10 sm:mb-16 font-display italic">
              How may I assist your academic progress today?
            </p>

            {error && (
              <div className="max-w-2xl mx-auto mb-8 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-w-4xl mx-auto">
              {[
                {
                  id: 1,
                  title: '📚 MODE 1 — Comprehensive Study Notes',
                  desc: 'Generate extensive research-based notes from any academic topic.',
                  icon: <BookOpen className="w-6 h-6 sm:w-8 sm:h-8" />,
                  color: 'bg-blue-50 text-blue-600 border-blue-100',
                },
                {
                  id: 2,
                  title: '📊 MODE 2 — PYQ Analysis Report',
                  desc: 'Analyze previous year papers to identify recurring patterns and high-yield questions.',
                  icon: <Sparkles className="w-6 h-6 sm:w-8 sm:h-8" />,
                  color: 'bg-purple-50 text-purple-600 border-purple-100',
                },
                {
                  id: 3,
                  title: '📝 MODE 3 — Examination Simulator',
                  desc: 'Create university-standard mock papers tailored to your specific curriculum.',
                  icon: <GraduationCap className="w-6 h-6 sm:w-8 sm:h-8" />,
                  color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
                },
                {
                  id: 4,
                  title: '🌙 MODE 4 — Strategic Revision Pack',
                  desc: 'Optimize last-minute preparation with curated key concepts and verified exam predictions.',
                  icon: <Timer className="w-6 h-6 sm:w-8 sm:h-8" />,
                  color: 'bg-amber-50 text-amber-600 border-amber-100',
                },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    setActiveMode(m.id as Mode);
                    setStatus('input-step');
                    setSubStep(1);
                    setError(null);
                  }}
                  className={cn(
                    'group relative overflow-hidden p-5 sm:p-8 rounded-2xl sm:rounded-[2rem] border-2 transition-all hover:scale-[1.02] active:scale-[0.98] text-left w-full',
                    m.color,
                    'hover:border-current hover:shadow-2xl hover:shadow-black/5'
                  )}
                >
                  <div className="flex items-start gap-4 sm:gap-6 relative z-10 min-w-0">
                    <div className="p-3 sm:p-4 bg-white rounded-2xl shadow-sm group-hover:shadow-md transition-all shrink-0">
                      {m.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-xl font-black uppercase tracking-tight mb-1.5 sm:mb-2 leading-tight break-words">
                        {m.title}
                      </h3>
                      <p className="text-xs sm:text-sm font-medium text-gray-500 opacity-80 break-words">
                        {m.desc}
                      </p>
                    </div>
                  </div>
                  <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:block">
                    <ArrowRight className="w-6 h-6" />
                  </div>
                </button>
              ))}
            </div>

            <NativeAd />
            <BannerAd />

            <div className="mt-14 sm:mt-20 flex flex-wrap justify-center gap-4 sm:gap-10 opacity-30">
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">
                KUK (Kurukshetra)
              </span>
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">
                MDU (Rohtak)
              </span>
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">
                DU (Delhi)
              </span>
            </div>
          </motion.main>
        )}

        {status === 'history' && (
          <motion.div
            key="history"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 sm:pt-14 pb-20"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <button
                onClick={() => setStatus(returnStatusFromHistory === 'history' ? 'idle' : returnStatusFromHistory)}
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-gray-900 transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Back
              </button>
              <button
                onClick={handleNew}
                className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-brand-secondary transition-all"
              >
                <FilePlus className="w-3.5 h-3.5" /> New Note
              </button>
            </div>

            <div className="bg-white rounded-2xl sm:rounded-3xl border border-gray-200 shadow-sm p-4 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Saved History</h2>
                  <p className="text-xs sm:text-sm text-gray-500 mt-1">
                    Stored locally in this browser. Opening a saved item uses no API calls.
                  </p>
                </div>
                <span className="self-start sm:self-auto px-3 py-1 bg-indigo-50 text-brand-primary text-xs font-bold rounded-full">
                  {filteredHistory.length} {filteredHistory.length === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              <div className="space-y-3 mb-6">
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search title, subject, university, or content..."
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-brand-primary focus:bg-white transition-all"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all' as const, label: 'All' },
                    { id: 1 as const, label: 'Notes' },
                    { id: 2 as const, label: 'PYQ' },
                    { id: 3 as const, label: 'Mock' },
                    { id: 4 as const, label: 'Revision' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setHistoryModeFilter(tab.id)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border',
                        historyModeFilter === tab.id
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-brand-primary'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {historyLoading ? (
                <div className="py-12 text-center text-gray-400 flex flex-col items-center gap-3">
                  <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
                  <span className="text-sm">Loading saved history...</span>
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className="py-14 text-center border-2 border-dashed border-gray-100 rounded-2xl">
                  <History className="w-10 h-10 text-gray-200 mx-auto mb-3" />
                  <p className="text-sm font-bold text-gray-600">
                    {historyItems.length === 0 ? 'No saved notes yet' : 'No matching history items'}
                  </p>
                  <p className="text-xs text-gray-400 mt-1 px-4">
                    {historyItems.length === 0
                      ? 'Results from all four modes are automatically saved here.'
                      : 'Try clearing your search or switching the mode filter.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredHistory.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl border border-gray-200 bg-gray-50/40 hover:bg-white hover:border-indigo-200 transition-all"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 bg-indigo-50 text-brand-primary text-[10px] font-bold uppercase tracking-wider rounded-md">
                              Mode {item.mode} • {getHistoryModeLabel(item.mode)}
                            </span>
                            {item.quizQuestions && item.quizQuestions.length > 0 && (
                              <span className="px-2 py-0.5 bg-green-50 text-green-700 text-[10px] font-bold uppercase tracking-wider rounded-md">
                                Quiz Saved
                              </span>
                            )}
                            {item.practicePaper && item.practicePaper.sections?.length > 0 && (
                              <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold uppercase tracking-wider rounded-md">
                                Paper Saved
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-gray-900 break-words">{item.title}</h3>
                          <p className="text-xs text-gray-500 mt-0.5 break-words">{item.subtitle}</p>
                          <p className="text-[11px] text-gray-400 mt-1">
                            Saved {formatHistoryDate(item.updatedAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <button
                            onClick={() => openSavedItem(item)}
                            className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-brand-secondary transition-all"
                          >
                            Open
                          </button>
                          {pendingDeleteId === item.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleDeleteHistory(item.id)}
                                className="px-3 py-2 bg-red-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-all"
                              >
                                Delete
                              </button>
                              <button
                                onClick={() => setPendingDeleteId(null)}
                                className="px-2.5 py-2 bg-gray-100 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-200 transition-all"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setPendingDeleteId(item.id)}
                              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                              aria-label="Delete item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {status === 'input-step' && (
          <motion.div
            key="input-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-w-2xl mx-auto px-4 sm:px-6 pt-10 sm:pt-24 pb-20"
          >
            <div className="flex items-center justify-between gap-3 mb-6 sm:mb-10">
              <button
                onClick={handleNew}
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-gray-900 transition-all"
              >
                <RotateCcw className="w-3 h-3" /> Back to Menu
              </button>
              <button
                onClick={openHistoryScreen}
                className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-brand-primary transition-all"
              >
                <History className="w-3.5 h-3.5" /> History
              </button>
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
                {error}
              </div>
            )}

            <div className="bg-white p-5 sm:p-10 md:p-16 rounded-2xl sm:rounded-[3rem] shadow-2xl shadow-indigo-100 border border-gray-100">
              {activeMode === 1 && (
                <div className="space-y-6 sm:space-y-8">
                  <div className="space-y-3 sm:space-y-4">
                    <h2 className="text-2xl sm:text-3xl font-black text-gray-900 leading-tight italic">
                      Which topic would you like to explore?
                    </h2>
                    <p className="text-sm sm:text-base text-gray-500 font-medium">
                      Enter a subject or specific academic topic for comprehensive analysis...
                    </p>
                  </div>
                  <textarea
                    autoFocus
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full p-4 sm:p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-2xl sm:rounded-3xl text-base sm:text-xl font-bold min-h-[140px] sm:min-h-[150px] transition-all outline-none"
                    placeholder="e.g. Constitutional Law, Database Management Systems, etc."
                  />
                  <div className="flex flex-col sm:flex-row sm:justify-end gap-3 sm:gap-4">
                    <button
                      onClick={() => setShowSectionManager(true)}
                      className="px-6 py-3 text-xs font-bold uppercase tracking-widest text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                    >
                      Customize Structure
                    </button>
                    <button
                      onClick={handleGenerate}
                      disabled={!topic.trim() || isGenerating}
                      className="px-8 sm:px-10 py-4 bg-brand-primary text-white rounded-2xl font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-xl shadow-indigo-200 disabled:opacity-50 disabled:hover:scale-100 inline-flex items-center justify-center gap-2 text-xs sm:text-sm"
                    >
                      {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
                      {isGenerating ? 'Generating...' : 'Generate Notes'}
                    </button>
                  </div>
                </div>
              )}

              {activeMode === 2 && (
                <div className="space-y-6 sm:space-y-8">
                  {subStep === 1 && (
                    <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Select Your University</h2>
                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        {['KUK', 'MDU', 'DU', 'Other'].map((u) => (
                          <button
                            key={u}
                            onClick={() => {
                              setUniversity(u);
                              setSubStep(2);
                            }}
                            className="p-4 sm:p-6 border-2 border-gray-100 rounded-2xl sm:rounded-3xl font-black uppercase tracking-widest hover:border-brand-primary hover:bg-indigo-50 transition-all text-sm sm:text-base"
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {subStep === 2 && (
                    <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Subject Details</h2>
                      <div className="space-y-3 sm:space-y-4">
                        <input
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          placeholder="Subject Name (e.g. Taxation Law)"
                          className="w-full p-4 sm:p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-2xl sm:rounded-3xl text-base sm:text-xl font-bold transition-all outline-none"
                        />
                        <input
                          value={subjectCode}
                          onChange={(e) => setSubjectCode(e.target.value)}
                          placeholder="Subject Code (if any)"
                          className="w-full p-4 sm:p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-2xl sm:rounded-3xl text-base sm:text-xl font-bold transition-all outline-none"
                        />
                        <input
                          value={years}
                          onChange={(e) => setYears(e.target.value)}
                          placeholder="Years of papers (e.g. 2019-2024)"
                          className="w-full p-4 sm:p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-2xl sm:rounded-3xl text-base sm:text-xl font-bold transition-all outline-none"
                        />
                      </div>
                      <button
                        onClick={() => setSubStep(3)}
                        disabled={!subject || !years}
                        className="w-full py-4 bg-brand-primary text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-indigo-200 disabled:opacity-50 text-xs sm:text-sm"
                      >
                        Next Step
                      </button>
                    </div>
                  )}
                  {subStep === 3 && (
                    <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Paste Question Paper Content</h2>
                      <p className="text-sm sm:text-base text-gray-500 font-medium">
                        Copy-paste questions or text from papers here...
                      </p>
                      <textarea
                        value={paperText}
                        onChange={(e) => setPaperText(e.target.value)}
                        className="w-full p-4 sm:p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-2xl sm:rounded-3xl text-base sm:text-lg font-bold min-h-[180px] sm:min-h-[200px] transition-all outline-none"
                        placeholder="Q1. Define GST... Q2. Explain Supply..."
                      />
                      <button
                        onClick={handleGenerate}
                        disabled={!paperText.trim() || isGenerating}
                        className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-indigo-200 disabled:opacity-50 inline-flex items-center justify-center gap-2 text-xs sm:text-sm"
                      >
                        {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
                        {isGenerating ? 'Analyzing...' : 'Analyze PYQs'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeMode === 3 && (
                <div className="space-y-6 sm:space-y-8">
                  {subStep === 1 && (
                    <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Select Your University</h2>
                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        {['KUK', 'MDU', 'DU'].map((u) => (
                          <button
                            key={u}
                            onClick={() => {
                              setUniversity(u);
                              setSubStep(2);
                            }}
                            className="p-4 sm:p-6 border-2 border-gray-100 rounded-2xl sm:rounded-3xl font-black uppercase tracking-widest hover:border-brand-primary hover:bg-indigo-50 transition-all text-sm sm:text-base"
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {subStep === 2 && (
                    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Exam Info</h2>
                      <input
                        value={course}
                        onChange={(e) => setCourse(e.target.value)}
                        placeholder="Course & Year (e.g. B.Tech 3rd Year)"
                        className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                      />
                      <input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Subject Name"
                        className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                      />
                      <input
                        value={years}
                        onChange={(e) => setYears(e.target.value)}
                        placeholder="Years to base on (e.g. last 5 years)"
                        className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                        <input
                          value={marks}
                          onChange={(e) => setMarks(e.target.value)}
                          placeholder="Total Marks (e.g. 80)"
                          className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                        />
                        <input
                          value={duration}
                          onChange={(e) => setDuration(e.target.value)}
                          placeholder="Duration (e.g. 3 Hours)"
                          className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                        />
                      </div>
                      <button
                        onClick={handleGenerate}
                        disabled={!subject || !course || isGenerating}
                        className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-emerald-100 disabled:opacity-50 inline-flex items-center justify-center gap-2 text-xs sm:text-sm"
                      >
                        {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
                        {isGenerating ? 'Generating...' : 'Generate Mock Paper'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeMode === 4 && (
                <div className="space-y-6 sm:space-y-8">
                  {subStep === 1 && (
                    <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Ensure Optimal Preparation 💪</h2>
                      <p className="text-sm sm:text-base text-gray-500 font-medium">
                        Please provide your examination details...
                      </p>
                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        {['KUK', 'MDU', 'DU'].map((u) => (
                          <button
                            key={u}
                            onClick={() => {
                              setUniversity(u);
                              setSubStep(2);
                            }}
                            className="p-4 sm:p-6 border-2 border-gray-100 rounded-2xl sm:rounded-3xl font-black uppercase tracking-widest hover:border-brand-primary hover:bg-indigo-50 transition-all text-sm sm:text-base"
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {subStep === 2 && (
                    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic">Strategic Details</h2>
                      <input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Subject Name"
                        className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                      />
                      <select
                        value={hasPapers}
                        onChange={(e) => setHasPapers(e.target.value)}
                        className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                      >
                        <option value="yes">Are previous year papers available? Yes</option>
                        <option value="no">Are previous year papers available? No</option>
                      </select>
                      <input
                        value={timeAvailable}
                        onChange={(e) => setTimeAvailable(e.target.value)}
                        placeholder="Available study time (e.g., 5 hours)"
                        className="w-full p-4 sm:p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary text-sm sm:text-base"
                      />
                      <button
                        onClick={handleGenerate}
                        disabled={!subject || !timeAvailable || isGenerating}
                        className="w-full py-4 bg-amber-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-amber-100 disabled:opacity-50 inline-flex items-center justify-center gap-2 text-xs sm:text-sm"
                      >
                        {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
                        {isGenerating ? 'Generating...' : 'Generate Strategic Pack'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {status === 'generating' && (
          <motion.div
            key="generating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/90 backdrop-blur-md z-50 flex flex-col items-center justify-center p-4 sm:p-6 text-center overflow-y-auto"
          >
            <div className="w-20 h-2 px-0.5 bg-gray-100 rounded-full overflow-hidden mb-8 sm:mb-10 shrink-0">
              <motion.div
                className="h-full bg-brand-primary"
                animate={{ x: [-80, 80] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
              />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4 sm:mb-6 italic text-gray-900">
              Finalizing academic synthesis...
            </h2>
            <AnimatePresence mode="wait">
              <motion.p
                key={quoteIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="text-gray-500 max-w-lg leading-relaxed text-sm sm:text-lg italic px-2"
              >
                &quot;Smart Notes AI is curating your personalized study materials. This will only take a moment...&quot;
              </motion.p>
            </AnimatePresence>

            {notes && (
              <div className="mt-10 sm:mt-16 w-full max-w-4xl bg-white p-5 sm:p-10 rounded-2xl sm:rounded-3xl border border-gray-200 opacity-60 scale-95 overflow-hidden max-h-80 pointer-events-none shadow-xl text-left">
                <div className="markdown-body">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      p: 'div',
                      img: ({ ...props }) => (
                        <span className="block my-10">
                          <img
                            {...props}
                            className="mx-auto rounded-2xl shadow-xl border border-gray-100 max-w-full h-auto"
                            loading="lazy"
                          />
                          {props.alt && (
                            <span className="block text-center text-xs text-gray-400 mt-4 tracking-widest uppercase font-bold">
                              {props.alt}
                            </span>
                          )}
                        </span>
                      ),
                    }}
                  >
                    {notes}
                  </ReactMarkdown>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {status === 'viewing' && (
          <motion.div
            key="viewing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex min-h-screen lg:h-screen lg:overflow-hidden bg-bg-content w-full"
          >
            {/* Sidebar (Desktop) */}
            <aside className="w-72 bg-white border-r border-gray-200 hidden lg:flex flex-col no-print shrink-0">
              <div className="p-8 border-b border-gray-50">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em] leading-none mb-1">
                    Developer: Choudhary Aman Gurjar
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-brand-primary rounded-lg flex items-center justify-center text-white font-bold">
                      Σ
                    </div>
                    <h1 className="text-xl font-bold tracking-tight text-gray-900">
                      SmartNotes <span className="font-display italic text-brand-primary">AI</span>
                    </h1>
                  </div>
                </div>
              </div>

              <nav className="flex-1 p-6 space-y-8 overflow-y-auto">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold mb-4">Functions</p>
                  <div className="space-y-2">
                    <button
                      onClick={handleNew}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group"
                    >
                      <FilePlus className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      Create New Note
                    </button>
                    <button
                      onClick={openHistoryScreen}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group"
                    >
                      <History className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      History
                    </button>
                    <button
                      onClick={handleCopy}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      )}
                      {copied ? 'Copied to Clipboard' : 'Copy Full Text'}
                    </button>
                    <button
                      onClick={handlePrint}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group"
                    >
                      <Printer className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      Export / Print PDF
                    </button>
                    <button
                      onClick={() => handleStartQuiz(false)}
                      className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group border border-transparent"
                    >
                      <span className="flex items-center gap-3">
                        <BrainCircuit className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                        {hasSavedQuiz ? 'Open Saved Quiz' : 'Take the Quiz'}
                      </span>
                      {hasSavedQuiz && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-green-50 text-green-700 rounded">
                          Saved
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => handleCreatePracticePaper(false)}
                      className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-indigo-600 hover:bg-indigo-50 rounded-xl text-sm font-bold transition-all group border border-indigo-100"
                    >
                      <span className="flex items-center gap-3">
                        <FilePlus className="w-4 h-4" />
                        {hasSavedPaper ? 'Saved Practice Paper' : 'Exam Practice Paper'}
                      </span>
                      {hasSavedPaper && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-green-50 text-green-700 rounded">
                          Saved
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100 h-96 flex flex-col">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold">Study Chat</p>
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                      <span className="text-[8px] text-gray-400 font-bold uppercase tracking-widest">AI Online</span>
                    </span>
                  </div>
                  {renderChatContent(chatScrollRef)}
                </div>

                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold mb-4">Note Navigation</p>
                  <div className="space-y-1">
                    {dynamicHeadings.map((h) => (
                      <button
                        key={h.id}
                        onClick={() => scrollToHeading(h.id)}
                        className="w-full text-left px-4 py-2 text-sm text-gray-500 border-l border-gray-100 hover:border-brand-primary hover:text-gray-900 transition-all cursor-pointer truncate"
                      >
                        {h.text}
                      </button>
                    ))}
                  </div>
                </div>
              </nav>

              <div className="p-6 border-t border-gray-50">
                <button
                  onClick={handleDownloadPDF}
                  disabled={isExportingPdf}
                  className="w-full py-3 bg-brand-primary text-white rounded-xl text-sm font-bold hover:bg-brand-secondary shadow-lg shadow-indigo-100 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  {isExportingPdf ? 'Exporting...' : 'Download PDF Pack'}
                </button>
              </div>
            </aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0 w-full">
              {/* Top Header */}
              <header className="h-auto py-2.5 md:h-16 bg-white border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-2 px-3 sm:px-6 md:px-8 no-print shrink-0 overflow-hidden sticky top-0 z-30 lg:static">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[8px] md:text-[9px] font-bold text-gray-400 uppercase tracking-[0.12em] mb-0.5 truncate">
                      Developer: Choudhary Aman Gurjar
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] uppercase font-bold tracking-widest text-gray-400 truncate max-w-[200px] sm:max-w-xs">
                        Notes / {displayTitle}
                      </span>
                      <span className="px-2 py-0.5 bg-green-100 text-green-700 text-[9px] font-bold rounded-full uppercase tracking-tighter shrink-0 hidden sm:inline">
                        Verified Academic
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 lg:hidden shrink-0">
                    <button
                      onClick={openHistoryScreen}
                      className="p-2 rounded-lg text-gray-600 hover:bg-gray-100"
                      aria-label="Open History"
                    >
                      <History className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setShowMobileMenu(true)}
                      className="p-2 rounded-lg text-gray-700 bg-gray-100 hover:bg-gray-200"
                      aria-label="Open Menu"
                    >
                      <Menu className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 sm:gap-8">
                  <div className="flex items-center bg-gray-50 p-1 rounded-xl border border-gray-100">
                    <button
                      onClick={() => setIsEditing(false)}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all',
                        !isEditing ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                      )}
                    >
                      <Eye className="w-3 h-3" />
                      Preview
                    </button>
                    <button
                      onClick={() => setIsEditing(true)}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all',
                        isEditing ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                      )}
                    >
                      <Edit3 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>
                  <div className="text-[11px] text-gray-400 uppercase font-bold tracking-widest whitespace-nowrap hidden sm:block">
                    Words: <span className="text-gray-900">{wordCount}</span>
                  </div>
                  <div className="text-[11px] text-gray-400 uppercase font-bold tracking-widest whitespace-nowrap hidden sm:block">
                    Read time: <span className="text-gray-900">{readTime} mins</span>
                  </div>
                </div>
              </header>

              {/* Viewport */}
              <main className="flex-1 lg:overflow-y-auto p-3 sm:p-6 md:p-12 pb-24 lg:pb-12 print:p-0 print:overflow-visible min-w-0">
                <div className="max-w-4xl mx-auto space-y-6 sm:space-y-12 print:max-w-none min-w-0">
                  {openedFromHistoryNotice && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs sm:text-sm font-medium no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <History className="w-4 h-4 text-brand-primary shrink-0" />
                        <span className="font-bold">Opened from your History</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            if (!activeMode || isGenerating) return;
                            executeGeneration(activeMode, getCurrentInputs());
                          }}
                          disabled={isGenerating}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-primary text-white rounded-xl text-[11px] font-bold uppercase tracking-wider hover:bg-brand-secondary transition-all disabled:opacity-50"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Generate new
                        </button>
                        <button
                          onClick={() => setOpenedFromHistoryNotice(false)}
                          className="p-1.5 text-indigo-400 hover:text-indigo-700 rounded-lg"
                          aria-label="Dismiss message"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium no-print flex items-center justify-between gap-3">
                      <span className="break-words">{error}</span>
                      <button onClick={() => setError(null)} className="shrink-0 text-red-500 hover:text-red-800">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Note Container */}
                  <div
                    ref={notesRef}
                    className="bg-white rounded-2xl sm:rounded-3xl border border-gray-200 shadow-[0_20px_50px_rgba(0,0,0,0.02)] print:border-none print:shadow-none overflow-hidden"
                  >
                    {isEditing && (
                      <div className="p-3 sm:p-4 bg-gray-50 border-b border-gray-100 flex items-center gap-2 no-print flex-wrap">
                        <button
                          onClick={() => handleFormat('bold')}
                          className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all text-gray-600"
                          title="Bold"
                        >
                          <Bold className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleFormat('italic')}
                          className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all text-gray-600"
                          title="Italic"
                        >
                          <Italic className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleFormat('underline')}
                          className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all text-gray-600"
                          title="Underline"
                        >
                          <Underline className="w-4 h-4" />
                        </button>
                        <div className="w-px h-4 bg-gray-200 mx-2" />
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                          Live Editor
                        </span>
                      </div>
                    )}

                    <div className={cn('p-4 sm:p-10 md:p-16', isEditing ? 'bg-gray-50/30' : 'bg-white')}>
                      {isEditing ? (
                        <textarea
                          ref={textareaRef}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full h-[500px] sm:h-[600px] bg-transparent border-none focus:outline-none font-mono text-sm sm:text-base text-gray-800 leading-relaxed resize-none p-0"
                          placeholder="Start editing your notes..."
                        />
                      ) : (
                        <div className="markdown-body">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm, remarkMath]}
                            rehypePlugins={[rehypeKatex, rehypeRaw]}
                            components={{
                              p: 'div',
                              img: ({ ...props }) => (
                                <span className="block my-8 sm:my-12">
                                  <span className="group relative block bg-gray-50 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-[0_15px_40px_rgba(0,0,0,0.03)] overflow-hidden">
                                    <TransformWrapper initialScale={1} minScale={0.5} maxScale={4}>
                                      {({ zoomIn, zoomOut, resetTransform }) => (
                                        <>
                                          <span className="absolute top-4 right-4 z-10 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity no-print">
                                            <button
                                              onClick={() => zoomIn()}
                                              className="p-2 bg-white/90 backdrop-blur shadow-sm rounded-xl hover:bg-white text-gray-600 border border-gray-100"
                                              title="Zoom In"
                                            >
                                              <ZoomIn className="w-4 h-4" />
                                            </button>
                                            <button
                                              onClick={() => zoomOut()}
                                              className="p-2 bg-white/90 backdrop-blur shadow-sm rounded-xl hover:bg-white text-gray-600 border border-gray-100"
                                              title="Zoom Out"
                                            >
                                              <ZoomOut className="w-4 h-4" />
                                            </button>
                                            <button
                                              onClick={() => resetTransform()}
                                              className="p-2 bg-white/90 backdrop-blur shadow-sm rounded-xl hover:bg-white text-gray-600 border border-gray-100"
                                              title="Reset"
                                            >
                                              <Maximize className="w-4 h-4" />
                                            </button>
                                          </span>
                                          <span className="absolute bottom-4 left-4 z-10 bg-black/40 backdrop-blur px-3 py-1.5 rounded-full flex gap-2 items-center opacity-0 group-hover:opacity-100 transition-opacity no-print pointer-events-none">
                                            <span className="text-[10px] text-white font-bold uppercase tracking-widest">
                                              Interactive Diagram: Use mouse/touch to pan
                                            </span>
                                          </span>
                                          <TransformComponent
                                            wrapperClass="!w-full !h-auto block"
                                            contentClass="!w-full !h-auto flex justify-center items-center"
                                          >
                                            <img
                                              {...props}
                                              className="w-full h-auto cursor-grab active:cursor-grabbing"
                                              loading="lazy"
                                              referrerPolicy="no-referrer"
                                            />
                                          </TransformComponent>
                                        </>
                                      )}
                                    </TransformWrapper>
                                  </span>
                                  {props.alt && (
                                    <span className="mt-4 flex items-center justify-center gap-4">
                                      <span className="h-px w-8 bg-gray-200" />
                                      <span className="text-center text-xs text-gray-400 tracking-widest uppercase font-bold break-words">
                                        {props.alt}
                                      </span>
                                      <span className="h-px w-8 bg-gray-200" />
                                    </span>
                                  )}
                                </span>
                              ),
                            }}
                          >
                            {notes}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                  </div>

                  <BannerAd />
                  <NativeAd />

                  {/* Footer Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 sm:px-4 pb-6 sm:pb-12 no-print">
                    <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-400">
                      Engine: SmartNotes-v4.2-Academic
                    </p>
                    <div className="flex flex-wrap gap-2 sm:gap-3">
                      <button
                        onClick={() => handleCreatePracticePaper(false)}
                        className="px-3.5 py-2 bg-brand-primary text-white rounded-md text-[10px] uppercase font-bold tracking-tight hover:bg-brand-secondary transition-all flex items-center gap-1.5"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                        {hasSavedPaper ? 'Open Saved Practice Paper' : 'Generate Practice Paper'}
                      </button>
                      <button
                        onClick={() => handleStartQuiz(false)}
                        className="px-3.5 py-2 bg-indigo-600 text-white rounded-md text-[10px] uppercase font-bold tracking-tight hover:bg-indigo-700 transition-all flex items-center gap-1.5"
                      >
                        <BrainCircuit className="w-3.5 h-3.5" />
                        {hasSavedQuiz ? 'Open Saved Quiz' : 'Start Interactive Quiz'}
                      </button>
                      <span className="px-3 py-2 bg-white border border-gray-200 text-gray-900 rounded-md text-[9px] uppercase font-bold tracking-tight">
                        {activeMode === 1
                          ? `${sections.filter((s) => s.enabled).length} Sections Generated`
                          : 'Smart Report Ready'}
                      </span>
                    </div>
                  </div>
                </div>
              </main>
            </div>

            {/* Mobile Bottom Bar */}
            <nav
              aria-label="Mobile quick actions"
              className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-gray-200 px-1 py-1.5 grid grid-cols-5 gap-0.5 no-print shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
            >
              <button
                onClick={handleDownloadPDF}
                disabled={isExportingPdf}
                className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-brand-primary hover:bg-indigo-50 disabled:opacity-50"
              >
                {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span className="text-[10px] font-bold leading-none">PDF</span>
              </button>
              <button
                onClick={() => setShowMobileChat(true)}
                className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-gray-600 hover:bg-gray-100"
              >
                <MessageSquare className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">Chat</span>
              </button>
              <button
                onClick={() => handleStartQuiz(false)}
                className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-gray-600 hover:bg-gray-100 relative"
              >
                <BrainCircuit className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">Quiz</span>
                {hasSavedQuiz && <span className="absolute top-1 right-3 w-1.5 h-1.5 bg-green-500 rounded-full" />}
              </button>
              <button
                onClick={() => handleCreatePracticePaper(false)}
                className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-gray-600 hover:bg-gray-100 relative"
              >
                <FilePlus className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">Paper</span>
                {hasSavedPaper && <span className="absolute top-1 right-3 w-1.5 h-1.5 bg-green-500 rounded-full" />}
              </button>
              <button
                onClick={() => setShowMobileMenu(true)}
                className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-gray-600 hover:bg-gray-100"
              >
                <Menu className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">Menu</span>
              </button>
            </nav>

            {/* Mobile Full Menu Drawer */}
            <AnimatePresence>
              {showMobileMenu && (
                <div className="fixed inset-0 z-50 lg:hidden flex justify-end no-print">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setShowMobileMenu(false)}
                    className="absolute inset-0 bg-black/30 backdrop-blur-xs"
                  />
                  <motion.div
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'tween', duration: 0.22 }}
                    className="relative w-full max-w-[300px] bg-white h-full shadow-2xl flex flex-col"
                  >
                    <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-brand-primary rounded-lg flex items-center justify-center text-white font-bold text-sm">
                          Σ
                        </div>
                        <span className="font-bold text-gray-900 text-sm">SmartNotes AI</span>
                      </div>
                      <button
                        onClick={() => setShowMobileMenu(false)}
                        className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
                        aria-label="Close menu"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-6">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold mb-2">Actions</p>
                        <div className="space-y-1.5">
                          <button
                            onClick={handleNew}
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-gray-700 hover:bg-gray-50 rounded-xl text-sm font-medium"
                          >
                            <FilePlus className="w-4 h-4 text-gray-400" />
                            New Note
                          </button>
                          <button
                            onClick={openHistoryScreen}
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-gray-700 hover:bg-gray-50 rounded-xl text-sm font-medium"
                          >
                            <History className="w-4 h-4 text-gray-400" />
                            History
                          </button>
                          <button
                            onClick={() => {
                              handleCopy();
                              setShowMobileMenu(false);
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-gray-700 hover:bg-gray-50 rounded-xl text-sm font-medium"
                          >
                            {copied ? (
                              <Check className="w-4 h-4 text-green-600" />
                            ) : (
                              <Copy className="w-4 h-4 text-gray-400" />
                            )}
                            {copied ? 'Copied' : 'Copy Full Text'}
                          </button>
                          <button
                            onClick={handlePrint}
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-gray-700 hover:bg-gray-50 rounded-xl text-sm font-medium"
                          >
                            <Printer className="w-4 h-4 text-gray-400" />
                            Print
                          </button>
                          <button
                            onClick={handleDownloadPDF}
                            disabled={isExportingPdf}
                            className="w-full flex items-center gap-3 px-3 py-2.5 bg-brand-primary text-white hover:bg-brand-secondary rounded-xl text-sm font-bold disabled:opacity-60"
                          >
                            {isExportingPdf ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                            PDF Download
                          </button>
                          <button
                            onClick={() => {
                              setShowMobileMenu(false);
                              setShowMobileChat(true);
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-gray-700 hover:bg-gray-50 rounded-xl text-sm font-medium"
                          >
                            <MessageSquare className="w-4 h-4 text-gray-400" />
                            Study Chat
                          </button>
                          <button
                            onClick={() => handleStartQuiz(false)}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-gray-700 hover:bg-gray-50 rounded-xl text-sm font-medium"
                          >
                            <span className="flex items-center gap-3">
                              <BrainCircuit className="w-4 h-4 text-gray-400" />
                              {hasSavedQuiz ? 'Open Saved Quiz' : 'Quiz'}
                            </span>
                            {hasSavedQuiz && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-green-50 text-green-700 rounded">
                                Saved
                              </span>
                            )}
                          </button>
                          <button
                            onClick={() => handleCreatePracticePaper(false)}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-indigo-600 bg-indigo-50/70 hover:bg-indigo-50 rounded-xl text-sm font-bold"
                          >
                            <span className="flex items-center gap-3">
                              <FilePlus className="w-4 h-4" />
                              {hasSavedPaper ? 'Saved Practice Paper' : 'Practice Paper'}
                            </span>
                            {hasSavedPaper && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-green-50 text-green-700 rounded">
                                Saved
                              </span>
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold mb-2 flex items-center gap-1.5">
                          <List className="w-3 h-3" /> Section Navigation
                        </p>
                        {dynamicHeadings.length === 0 ? (
                          <p className="text-xs text-gray-400 px-3 py-2">No section headings detected yet.</p>
                        ) : (
                          <div className="space-y-1">
                            {dynamicHeadings.map((h) => (
                              <button
                                key={h.id}
                                onClick={() => scrollToHeading(h.id)}
                                className="w-full text-left px-3 py-2 text-xs text-gray-600 border-l-2 border-gray-100 hover:border-brand-primary hover:text-gray-900 truncate"
                              >
                                {h.text}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* Mobile Study Chat Drawer */}
            <AnimatePresence>
              {showMobileChat && (
                <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end no-print">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setShowMobileChat(false)}
                    className="absolute inset-0 bg-black/30 backdrop-blur-xs"
                  />
                  <motion.div
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'tween', duration: 0.22 }}
                    className="relative bg-white rounded-t-3xl shadow-2xl h-[82vh] flex flex-col p-4"
                  >
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-gray-100 shrink-0">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-brand-primary" />
                        <span className="font-bold text-gray-900 text-sm">Study Chat</span>
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                      </div>
                      <button
                        onClick={() => setShowMobileChat(false)}
                        className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
                        aria-label="Close chat"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    {renderChatContent(mobileChatScrollRef)}
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {status === 'quiz-loading' && (
          <motion.div
            key="quiz-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-indigo-900/10 backdrop-blur-md z-50 flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="w-12 h-12 border-4 border-white/20 border-t-brand-primary rounded-full animate-spin mb-6" />
            <BrainCircuit className="w-16 h-16 text-brand-primary mb-6 animate-pulse" />
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Preparing your examination...</h2>
            <p className="text-sm sm:text-base text-gray-500">Generating questions based on your specific study notes.</p>
          </motion.div>
        )}

        {status === 'quizzing' && (
          <motion.div
            key="quizzing"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="fixed inset-0 z-50 bg-bg-main overflow-y-auto overflow-x-clip"
          >
            <div className="max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-12 min-h-screen flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6 sm:mb-8">
                <div className="flex flex-col min-w-0">
                  <span className="text-[9px] font-bold text-gray-400 uppercase tracking-[0.15em] mb-1 truncate">
                    Developer: Choudhary Aman Gurjar
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => setStatus('viewing')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 hover:bg-gray-100 rounded-lg transition-all text-gray-500 hover:text-gray-800"
                    >
                      <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">Exit Quiz</span>
                    </button>
                    <button
                      onClick={() => handleStartQuiz(true)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition-all text-[10px] font-bold uppercase tracking-wider"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Create new
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl border transition-all font-mono font-bold text-xs sm:text-sm',
                      timeLeft < 60
                        ? 'bg-red-50 border-red-200 text-red-600 animate-pulse'
                        : timeLeft < 180
                        ? 'bg-amber-50 border-amber-200 text-amber-600'
                        : 'bg-gray-50 border-gray-100 text-gray-600'
                    )}
                  >
                    <Timer className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    {formatTime(timeLeft)}
                    <div className="w-[1px] h-3.5 bg-gray-300 mx-0.5" />
                    <button
                      onClick={() => setIsTimerPaused(!isTimerPaused)}
                      className="hover:text-indigo-600 transition-colors"
                      aria-label={isTimerPaused ? 'Resume timer' : 'Pause timer'}
                    >
                      {isTimerPaused ? (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      )}
                    </button>
                  </div>
                  <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-white border border-gray-200 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-widest text-gray-400 whitespace-nowrap">
                    Q <span className="text-gray-900">{quizQuestions.length > 0 ? currentQuestionIdx + 1 : 0}</span> /{' '}
                    {quizQuestions.length}
                  </div>
                  <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-indigo-50 text-indigo-700 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-widest whitespace-nowrap hidden sm:block">
                    Score: {quizScore}
                  </div>
                </div>
              </div>

              <div className="flex-1 relative">
                <AnimatePresence mode="wait">
                  {isTimerPaused ? (
                    <motion.div
                      key="paused"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 bg-bg-main/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center text-center p-6 sm:p-8"
                    >
                      <div className="w-16 h-16 sm:w-20 sm:h-20 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-6">
                        <Pause className="w-8 h-8 sm:w-10 sm:h-10 fill-current" />
                      </div>
                      <h3 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Examination Paused</h3>
                      <p className="text-sm sm:text-base text-gray-500 mb-8 max-w-sm">
                        Clock is stopped. Take a breather and resume when you&apos;re ready to continue.
                      </p>
                      <button
                        onClick={() => setIsTimerPaused(false)}
                        className="px-6 sm:px-8 py-3.5 sm:py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all flex items-center gap-3 text-sm sm:text-base"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        Resume Examination
                      </button>
                    </motion.div>
                  ) : quizQuestions.length > 0 ? (
                    <motion.div
                      key={currentQuestionIdx}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="space-y-6 sm:space-y-8"
                    >
                      <h2 className="text-xl sm:text-3xl font-bold text-gray-900 leading-tight break-words">
                        <ReactMarkdown
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                          components={{ p: 'div' }}
                        >
                          {quizQuestions[currentQuestionIdx].question}
                        </ReactMarkdown>
                      </h2>

                      <div className="grid gap-3">
                        {quizQuestions[currentQuestionIdx].options.map((option, idx) => {
                          const isCorrect = idx === quizQuestions[currentQuestionIdx].correctAnswerIndex;
                          const isSelected = selectedAnswer === idx;

                          let appearance =
                            'bg-white border-gray-200 hover:border-brand-primary hover:bg-indigo-50/50';
                          if (selectedAnswer !== null) {
                            if (isCorrect) appearance = 'bg-green-50 border-green-500 text-green-700';
                            else if (isSelected) appearance = 'bg-red-50 border-red-500 text-red-700';
                            else appearance = 'bg-white border-gray-100 opacity-50';
                          }

                          return (
                            <button
                              key={idx}
                              disabled={selectedAnswer !== null}
                              onClick={() => handleAnswerSelect(idx)}
                              className={cn(
                                'w-full p-4 sm:p-6 text-left border-2 rounded-2xl font-medium transition-all flex items-center justify-between gap-2 group text-sm sm:text-base break-words',
                                appearance
                              )}
                            >
                              <span className="flex-1 min-w-0 break-words">
                                <ReactMarkdown
                                  remarkPlugins={[remarkMath]}
                                  rehypePlugins={[rehypeKatex]}
                                  components={{ p: 'div' }}
                                >
                                  {option}
                                </ReactMarkdown>
                              </span>
                              {selectedAnswer !== null && isCorrect && (
                                <Check className="w-5 h-5 text-green-600 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <AnimatePresence>
                        {showExplanation && (
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-4 sm:p-8 bg-gray-50 rounded-2xl sm:rounded-3xl border border-gray-100"
                          >
                            <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">
                              Explanation
                            </p>
                            <div className="text-gray-700 leading-relaxed markdown-body text-sm sm:text-base">
                              <ReactMarkdown
                                remarkPlugins={[remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                                components={{ p: 'div' }}
                              >
                                {quizQuestions[currentQuestionIdx].explanation}
                              </ReactMarkdown>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  ) : null}
                  {(!quizQuestions || quizQuestions.length === 0) && !isTimerPaused && (
                    <div className="text-center py-20">
                      <p className="text-gray-500">No questions available. Please try generating a new quiz.</p>
                      <button
                        onClick={() => handleStartQuiz(true)}
                        className="mt-4 px-5 py-2.5 bg-brand-primary text-white rounded-xl font-bold uppercase tracking-widest text-xs mr-2"
                      >
                        Create new
                      </button>
                      <button
                        onClick={() => setStatus('viewing')}
                        className="mt-4 text-indigo-600 font-bold uppercase tracking-widest text-xs"
                      >
                        Back to Notes
                      </button>
                    </div>
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-8 sm:mt-12 flex flex-wrap justify-between items-center gap-2 bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm">
                <button
                  onClick={handleNew}
                  className="px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-gray-400 hover:text-gray-900 transition-all flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset Session
                </button>

                {selectedAnswer !== null && (
                  <button
                    onClick={
                      currentQuestionIdx < quizQuestions.length - 1
                        ? handleNextQuestion
                        : () => setStatus('quiz-results')
                    }
                    className="flex items-center gap-2 px-5 sm:px-8 py-2.5 sm:py-3 bg-brand-primary text-white rounded-xl font-bold hover:bg-brand-secondary shadow-lg shadow-indigo-100 transition-all text-xs sm:text-sm"
                  >
                    {currentQuestionIdx < quizQuestions.length - 1 ? 'Next Question' : 'Finish Quiz'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {status === 'quiz-results' && (
          <motion.div
            key="quiz-results"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="fixed inset-0 z-50 bg-bg-main flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          >
            <div className="max-w-xl w-full bg-white p-6 sm:p-12 rounded-3xl sm:rounded-[2.5rem] border border-gray-200 shadow-[0_40px_80px_rgba(0,0,0,0.05)] text-center relative overflow-hidden my-auto">
              <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20">
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                  Developer: Choudhary Aman Gurjar
                </p>
              </div>
              <div className="absolute -top-24 -right-24 w-64 h-64 bg-indigo-50 rounded-full blur-3xl opacity-60" />
              <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-brand-primary/5 rounded-full blur-3xl opacity-60" />

              <div className="relative z-10 pt-6 sm:pt-0">
                <div className="mb-6 sm:mb-10 inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 bg-indigo-50 text-indigo-600 rounded-3xl">
                  <GraduationCap className="w-10 h-10 sm:w-12 sm:h-12" />
                </div>

                <h2 className="text-2xl sm:text-4xl font-bold text-gray-900 mb-3 sm:mb-4 tracking-tight">
                  Examination Complete
                </h2>
                <p className="text-gray-500 mb-8 sm:mb-12 text-sm sm:text-lg">
                  {getMotivationalMessage(quizScore, quizQuestions.length)}
                </p>

                <div className="flex justify-center gap-6 sm:gap-12 mb-8 sm:mb-12">
                  <div className="text-center">
                    <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-2">Final Score</p>
                    <p className="text-4xl sm:text-5xl font-black text-brand-primary">
                      {quizScore}
                      <span className="text-xl sm:text-2xl text-gray-300 font-medium">/{quizQuestions.length}</span>
                    </p>
                  </div>
                  <div className="w-px h-14 sm:h-16 bg-gray-100" />
                  <div className="text-center">
                    <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-2">Time Taken</p>
                    <p className="text-4xl sm:text-5xl font-black text-gray-900">{formatTime(300 - timeLeft)}</p>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <button
                    onClick={() => handleStartQuiz(false)}
                    className="w-full py-4 sm:py-5 bg-brand-primary text-white rounded-2xl font-bold hover:bg-brand-secondary shadow-xl shadow-indigo-100 transition-all flex items-center justify-center gap-3 text-sm sm:text-base"
                  >
                    <RotateCcw className="w-5 h-5" />
                    Retake Saved Quiz
                  </button>
                  <button
                    onClick={() => handleStartQuiz(true)}
                    className="w-full py-3.5 sm:py-4 bg-indigo-50 text-indigo-700 rounded-2xl font-bold hover:bg-indigo-100 transition-all flex items-center justify-center gap-2 text-sm sm:text-base"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Create new
                  </button>
                  <button
                    onClick={() => setStatus('viewing')}
                    className="w-full py-4 sm:py-5 bg-white text-gray-900 border-2 border-gray-100 rounded-2xl font-bold hover:bg-gray-50 transition-all flex items-center justify-center gap-3 text-sm sm:text-base"
                  >
                    <BookOpen className="w-5 h-5 text-gray-400" />
                    Back to Study Notes
                  </button>
                </div>

                <button
                  onClick={handleNew}
                  className="mt-8 sm:mt-10 text-xs font-bold text-gray-400 hover:text-brand-primary transition-all uppercase tracking-widest"
                >
                  Start New Session
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {status === 'exam-prep-loading' && (
          <motion.div
            key="exam-prep-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-brand-primary/5 backdrop-blur-md z-50 flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="w-12 h-12 border-4 border-white/20 border-t-brand-primary rounded-full animate-spin mb-6" />
            <FilePlus className="w-16 h-16 text-brand-primary mb-6 animate-pulse" />
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Generating Practice Paper...</h2>
            <p className="text-sm sm:text-base text-gray-500">
              Curating a balanced mix of 2, 4, and 10 mark questions for your topic.
            </p>
          </motion.div>
        )}

        {status === 'exam-prep' && practicePaper && (
          <motion.div
            key="exam-prep"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="fixed inset-0 z-50 bg-bg-main overflow-y-auto overflow-x-clip print:static print:overflow-visible"
          >
            <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-12 min-h-screen">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4 mb-6 sm:mb-12 no-print">
                <button
                  onClick={() => setStatus('viewing')}
                  className="flex items-center gap-2 px-3 sm:px-4 py-2 hover:bg-gray-100 rounded-xl transition-all text-gray-600 font-bold text-xs sm:text-sm"
                >
                  <ArrowRight className="w-4 h-4 rotate-180" />
                  Exit Exam Mode
                </button>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <button
                    onClick={() => handleCreatePracticePaper(true)}
                    className="px-3.5 sm:px-5 py-2 sm:py-2.5 bg-indigo-50 text-indigo-700 rounded-xl font-bold text-xs sm:text-sm hover:bg-indigo-100 transition-all flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Create new
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="px-4 sm:px-6 py-2 sm:py-2.5 bg-brand-primary text-white rounded-xl font-bold text-xs sm:text-sm shadow-lg shadow-indigo-100 hover:bg-brand-secondary transition-all flex items-center gap-2"
                  >
                    <Printer className="w-4 h-4" />
                    Print / save as PDF
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl sm:rounded-[2rem] border border-gray-200 shadow-[0_30px_60px_rgba(0,0,0,0.03)] p-4 sm:p-10 md:p-20 relative font-serif print:border-none print:shadow-none print:p-0">
                <div className="text-center mb-10 sm:mb-16 border-b-2 border-gray-900 pb-8 sm:pb-12">
                  <h1 className="text-2xl sm:text-4xl font-black text-gray-900 mb-4 sm:mb-6 uppercase tracking-tight break-words">
                    Examination Department
                  </h1>
                  <h2 className="text-lg sm:text-2xl font-bold text-gray-800 mb-6 sm:mb-8 break-words">
                    {practicePaper.title}
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8 max-w-2xl mx-auto border-y border-gray-100 py-4 sm:py-6">
                    <div>
                      <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-1">
                        Total Marks
                      </p>
                      <p className="text-lg sm:text-xl font-black text-gray-900">{practicePaper.totalMarks}</p>
                    </div>
                    <div className="sm:border-x border-y sm:border-y-0 border-gray-100 py-3 sm:py-0">
                      <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-1">
                        Time Allowed
                      </p>
                      <p className="text-lg sm:text-xl font-black text-gray-900">{practicePaper.timeAllowed}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-1">Subject</p>
                      <p className="text-lg sm:text-xl font-black text-gray-900 truncate px-2">{displayTitle}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-12 sm:space-y-16">
                  {practicePaper.sections &&
                    practicePaper.sections.map((section, sIdx) => (
                      <div key={sIdx}>
                        <div className="mb-6 sm:mb-8 border-b border-gray-200 pb-4">
                          <h3 className="text-lg sm:text-xl font-black text-gray-900 mb-2 uppercase tracking-wide break-words">
                            {section.sectionTitle}
                          </h3>
                          <p className="text-gray-500 italic text-xs sm:text-sm break-words">{section.description}</p>
                        </div>

                        <div className="space-y-8 sm:space-y-10">
                          {section.questions.map((q, qIdx) => (
                            <div key={q.id} className="flex flex-col sm:flex-row gap-2 sm:gap-6 group">
                              <span className="text-base sm:text-lg font-black text-gray-300 group-hover:text-brand-primary transition-colors shrink-0">
                                Q{qIdx + 1}.
                              </span>
                              <div className="flex-1 space-y-4 min-w-0">
                                <div className="text-base sm:text-xl text-gray-800 leading-relaxed font-medium break-words">
                                  <ReactMarkdown
                                    remarkPlugins={[remarkMath]}
                                    rehypePlugins={[rehypeKatex]}
                                    components={{ p: 'div' }}
                                  >
                                    {q.question}
                                  </ReactMarkdown>
                                </div>
                                <div className="flex flex-col gap-4 no-print">
                                  <div className="flex flex-wrap justify-between items-start gap-3">
                                    <div className="flex flex-wrap gap-4 min-w-0 flex-1">
                                      <details className="group/ans">
                                        <summary className="text-[10px] uppercase font-bold tracking-widest text-indigo-400 cursor-pointer hover:text-indigo-600 list-none flex items-center gap-2">
                                          <Sparkles className="w-3 h-3" />
                                          Marking Scheme
                                        </summary>
                                        <div className="mt-4 p-4 sm:p-6 bg-indigo-50/50 rounded-2xl text-xs sm:text-sm text-gray-700 leading-relaxed italic border border-indigo-100 break-words">
                                          <ReactMarkdown
                                            remarkPlugins={[remarkMath]}
                                            rehypePlugins={[rehypeKatex]}
                                            components={{ p: 'div' }}
                                          >
                                            {q.expectedAnswerOutline}
                                          </ReactMarkdown>
                                        </div>
                                      </details>
                                      <details className="group/sol">
                                        <summary className="text-[10px] uppercase font-bold tracking-widest text-green-500 cursor-pointer hover:text-green-600 list-none flex items-center gap-2">
                                          <Brain className="w-3 h-3" />
                                          Model Answer
                                        </summary>
                                        <div className="mt-4 p-4 sm:p-6 bg-green-50/50 rounded-2xl text-xs sm:text-sm text-gray-800 leading-relaxed border border-green-100 shadow-inner break-words">
                                          <h4 className="text-[10px] uppercase font-black tracking-widest text-green-700 mb-3">
                                            Full Solution:
                                          </h4>
                                          <ReactMarkdown
                                            remarkPlugins={[remarkMath]}
                                            rehypePlugins={[rehypeKatex]}
                                            components={{ p: 'div' }}
                                          >
                                            {q.fullSolution}
                                          </ReactMarkdown>
                                        </div>
                                      </details>
                                    </div>
                                    <span className="text-xs sm:text-sm font-bold text-gray-900 bg-gray-100 px-3 py-1 rounded-lg shrink-0">
                                      [{q.marks} Marks]
                                    </span>
                                  </div>
                                </div>
                                <div className="hidden print:block text-right">
                                  <span className="text-sm font-bold text-gray-900">[{q.marks} Marks]</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>

                <div className="mt-14 sm:mt-20 pt-8 sm:pt-12 border-t-2 border-dashed border-gray-200 text-center text-gray-400 italic text-xs sm:text-sm no-print">
                  *** End of Question Paper (Answers follow below) ***
                </div>

                {/* Print-friendly Model Answers Section */}
                <div className="mt-16 sm:mt-32 pt-12 sm:pt-20 border-t-4 border-double border-gray-900 break-before-page">
                  <div className="text-center mb-10 sm:mb-16">
                    <h2 className="text-2xl sm:text-3xl font-black text-gray-900 uppercase tracking-[0.15em] sm:tracking-[0.2em] mb-4">
                      Model Answer Key
                    </h2>
                    <p className="text-gray-500 font-sans italic tracking-wide text-xs sm:text-sm">
                      CONFIDENTIAL: FOR ACADEMIC REFERENCE ONLY
                    </p>
                  </div>

                  <div className="space-y-12 sm:space-y-20">
                    {practicePaper.sections &&
                      practicePaper.sections.map((section, sIdx) => (
                        <div key={`ans-${sIdx}`} className="space-y-8 sm:space-y-12">
                          <div className="py-2 px-4 sm:px-6 bg-gray-900 text-white inline-block rounded-lg mb-4 sm:mb-8 max-w-full">
                            <h3 className="font-bold uppercase tracking-widest text-xs sm:text-sm break-words">
                              {section.sectionTitle} - SOLUTIONS
                            </h3>
                          </div>

                          <div className="space-y-8 sm:space-y-12">
                            {section.questions.map((q, qIdx) => (
                              <div key={`ans-q-${q.id}`} className="border-l-4 border-brand-primary pl-4 sm:pl-8 py-2">
                                <h4 className="text-base sm:text-lg font-black text-gray-900 mb-3 sm:mb-4">
                                  Question {qIdx + 1}
                                </h4>
                                <div className="text-gray-600 mb-4 sm:mb-6 font-medium italic text-xs sm:text-sm bg-gray-50 p-3 sm:p-4 rounded-xl break-words">
                                  {q.question}
                                </div>
                                <div className="prose prose-sm max-w-none text-gray-800 leading-relaxed font-sans break-words">
                                  <ReactMarkdown
                                    remarkPlugins={[remarkMath]}
                                    rehypePlugins={[rehypeKatex]}
                                    components={{ p: 'div' }}
                                  >
                                    {q.fullSolution}
                                  </ReactMarkdown>
                                </div>
                                <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap justify-between items-center gap-2">
                                  <span className="text-[10px] font-bold text-brand-primary uppercase tracking-widest">
                                    Marks: {q.marks}
                                  </span>
                                  <span className="text-[9px] text-gray-400 uppercase font-bold">
                                    SmartNotes AI Verifier v4.2
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="mt-14 sm:mt-20 pt-8 sm:pt-12 border-t-2 border-dashed border-gray-200 text-center text-gray-400 italic text-xs sm:text-sm">
                  *** End of Document ***
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="py-12 border-t border-gray-100 text-center opacity-20 select-none no-print">
        <p className="text-[10px] font-mono uppercase tracking-[0.3em]">Built for Academic Productivity</p>
      </footer>
    </div>
  );
}

