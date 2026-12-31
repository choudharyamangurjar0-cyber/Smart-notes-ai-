import React, { useState, useEffect, useRef } from 'react';
import { Search, BookOpen, GraduationCap, Copy, Check, Printer, FilePlus, Sparkles, Loader2, Save, BrainCircuit, Brain, ArrowRight, RotateCcw, XCircle, Timer, Pause, Play, Bold, Italic, Underline, Edit3, Eye, ZoomIn, ZoomOut, Maximize, MessageSquare, Send } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import 'katex/dist/katex.min.css';
import { motion, AnimatePresence } from 'motion/react';
import html2pdf from 'html2pdf.js';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { generateStudyNotes, generateQuiz, QuizQuestion, generatePracticePaper, PracticePaper, chatWithNotes, StudySection, DEFAULT_SECTIONS, analyzePYQ, generateLastNightRevision, generateMockPaper } from './services/geminiService';
import { cn } from './lib/utils';
import { BannerAd, NativeAd } from './Ads';
 
type StudyState = 'idle' | 'generating' | 'viewing' | 'quizzing' | 'quiz-loading' | 'quiz-results' | 'exam-prep' | 'exam-prep-loading' | 'mode-selector' | 'input-step';
 
type Mode = 1 | 2 | 3 | 4;
 
const ACADEMIC_QUOTES = [
  "Education is the most powerful weapon which you can use to change the world.",
  "The beautiful thing about learning is that no one can take it away from you.",
  "Intellectual growth should commence at birth and cease only at death.",
  "Live as if you were to die tomorrow. Learn as if you were to live forever.",
  "Success is the sum of small efforts, repeated day in and day out."
];
 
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
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model', content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [sections, setSections] = useState<StudySection[]>(DEFAULT_SECTIONS);
  const [showSectionManager, setShowSectionManager] = useState(false);
  const [dynamicHeadings, setDynamicHeadings] = useState<{id: string, text: string}[]>([]);
 
  useEffect(() => {
    if (status === 'viewing') {
      // Small timeout to wait for React to render headings
      const timer = setTimeout(() => {
        const headings = Array.from(document.querySelectorAll('.markdown-body h2'));
        setDynamicHeadings(headings.map((h, i) => {
          if (!h.id) h.id = `heading-${i}`;
          return { id: h.id, text: h.textContent || '' };
        }));
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [status, notes]);
  const notesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
 
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);
 
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (status === 'quizzing' && !isTimerPaused && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && status === 'quizzing') {
      setStatus('quiz-results');
    }
    return () => clearInterval(interval);
  }, [status, isTimerPaused, timeLeft]);
 
  useEffect(() => {
    if (status === 'generating') {
      const interval = setInterval(() => {
        setQuoteIdx((prev) => (prev + 1) % ACADEMIC_QUOTES.length);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [status]);
 
  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setStatus('generating');
    setNotes('');
 
    try {
      if (activeMode === 1) {
        await generateStudyNotes(topic || subject, (chunk) => setNotes(chunk), sections);
      } else if (activeMode === 2) {
        await analyzePYQ(university, subject, subjectCode, years, paperText, (chunk) => setNotes(chunk));
      } else if (activeMode === 4) {
        await generateLastNightRevision(university, subject, timeAvailable, (chunk) => setNotes(chunk));
      } else if (activeMode === 3) {
        const mockPaper = await generateMockPaper(university, course, subject, subjectCode, years, marks, duration);
        setNotes(mockPaper);
      }
      setStatus('viewing');
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : String(err));
      setError('Failed to generate. Please check your connection and try again.');
      setStatus('idle');
    }
  };
 
  const handleCopy = () => {
    navigator.clipboard.writeText(notes);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
 
  const handlePrint = () => {
    window.print();
  };
 
  const handleDownloadPDF = () => {
    if (!notesRef.current) return;
    
    // Temporary disable editing mode for PDF generation to ensure preview is captured
    const wasEditing = isEditing;
    if (wasEditing) setIsEditing(false);
 
    setTimeout(() => {
      const element = notesRef.current;
      const opt = {
        margin: 10,
        filename: `SmartNotes_${topic.replace(/\s+/g, '_')}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const }
      };
 
      html2pdf().set(opt).from(element).save().then(() => {
        if (wasEditing) setIsEditing(true);
      });
    }, 500);
  };
 
  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chatInput.trim() || isChatLoading) return;
 
    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsChatLoading(true);
 
    try {
      const response = await chatWithNotes(topic, notes, userMessage, chatMessages);
      setChatMessages(prev => [...prev, { role: 'model', content: response }]);
    } catch (err) {
      console.error(err);
      setChatMessages(prev => [...prev, { role: 'model', content: "Sorry, I had trouble answering that. Please try again." }]);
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
    
    // Restore focus and selection
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + (type === 'underline' ? 3 : type === 'bold' ? 2 : 1), start + formattedText.length - (type === 'underline' ? 4 : type === 'bold' ? 2 : 1));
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
    setCurrentQuestionIdx(0);
    setQuizScore(0);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setTimeLeft(300);
    setIsTimerPaused(false);
    setSections(DEFAULT_SECTIONS);
  };
 
  const moveSection = (index: number, direction: 'up' | 'down') => {
    const newSections = [...sections];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newSections.length) return;
    
    [newSections[index], newSections[targetIndex]] = [newSections[targetIndex], newSections[index]];
    setSections(newSections);
  };
 
  const toggleSection = (id: string) => {
    setSections(prev => prev.map(s => s.id === id ? { ...s, enabled: !s.enabled } : s));
  };
 
  const renameSection = (id: string, newTitle: string) => {
    setSections(prev => prev.map(s => s.id === id ? { ...s, title: newTitle } : s));
  };
 
  const handleStartQuiz = async () => {
    setStatus('quiz-loading');
    try {
      const q = await generateQuiz(topic, notes);
      setQuizQuestions(q);
      setCurrentQuestionIdx(0);
      setQuizScore(0);
      setSelectedAnswer(null);
      setShowExplanation(false);
      setTimeLeft(300);
      setIsTimerPaused(false);
      setStatus('quizzing');
    } catch (err) {
      console.error(err);
      setError('Failed to load quiz. Please try again.');
      setStatus('viewing');
    }
  };
 
  const handleCreatePracticePaper = async () => {
    setStatus('exam-prep-loading');
    try {
      const paper = await generatePracticePaper(topic, notes);
      setPracticePaper(paper);
      setStatus('exam-prep');
    } catch (err) {
      console.error(err);
      setError('Failed to generate practice paper. Please try again.');
      setStatus('viewing');
    }
  };
 
  const handleAnswerSelect = (idx: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(idx);
    setShowExplanation(true);
    if (idx === quizQuestions[currentQuestionIdx].correctAnswerIndex) {
      setQuizScore(prev => prev + 1);
    }
  };
 
  const handleNextQuestion = () => {
    setSelectedAnswer(null);
    setShowExplanation(false);
    if (currentQuestionIdx < quizQuestions.length - 1) {
      setCurrentQuestionIdx(prev => prev + 1);
    } else {
      setStatus('quiz-results');
    }
  };
 
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };
 
  const wordCount = notes.split(/\s+/).filter(Boolean).length;
  const readTime = Math.ceil(wordCount / 200);
 
  const getMotivationalMessage = (score: number, total: number) => {
    const percentage = (score / total) * 100;
    if (percentage === 100) return "Academic Excellence! You've mastered this topic.";
    if (percentage >= 80) return "Outstanding Performance! Your understanding is very strong.";
    if (percentage >= 60) return "Good progress. With a bit more review, you'll be an expert.";
    return "Learning is a journey. Review the notes and try again to improve!";
  };
 
  return (
    <div className="min-h-screen bg-bg-main selection:bg-indigo-100 selection:text-indigo-900 border-t-4 border-brand-primary">
      {status === 'idle' && (
        <div className="absolute top-6 left-6 md:top-8 md:left-8 z-50">
          <p className="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em] md:tracking-[0.2em]">Developer: Choudhary Aman Gurjar</p>
        </div>
      )}
      <AnimatePresence mode="wait">
        {status === 'idle' && (
          <motion.main
            key="idle"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            className="max-w-5xl mx-auto px-6 pt-32 pb-20 text-center"
          >
            <div className="flex justify-center mb-10">
              <div className="w-20 h-20 bg-brand-primary rounded-3xl flex items-center justify-center text-white font-bold text-3xl shadow-2xl shadow-indigo-200 rotate-3 transition-transform hover:rotate-0">
                Σ
              </div>
            </div>
            
            <h1 className="text-5xl md:text-7xl font-black tracking-tight text-gray-900 mb-4 uppercase italic">
              Smart Notes <span className="text-brand-primary">AI</span>
            </h1>
            <p className="text-2xl font-medium text-gray-500 mb-2">Welcome to Smart Notes AI</p>
            <p className="text-xl text-gray-400 mb-16 font-display italic">How may I assist your academic progress today?</p>
 
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {[
                { 
                  id: 1, 
                  title: '📚 MODE 1 — Comprehensive Study Notes', 
                  desc: 'Generate extensive research-based notes from any academic topic.',
                  icon: <BookOpen className="w-8 h-8" />,
                  color: 'bg-blue-50 text-blue-600 border-blue-100'
                },
                { 
                  id: 2, 
                  title: '📊 MODE 2 — PYQ Analysis Report', 
                  desc: 'Analyze previous year papers to identify recurring patterns and high-yield questions.',
                  icon: <Sparkles className="w-8 h-8" />,
                  color: 'bg-purple-50 text-purple-600 border-purple-100'
                },
                { 
                  id: 3, 
                  title: '📝 MODE 3 — Examination Simulator', 
                  desc: 'Create university-standard mock papers tailored to your specific curriculum.',
                  icon: <GraduationCap className="w-8 h-8" />,
                  color: 'bg-emerald-50 text-emerald-600 border-emerald-100'
                },
                { 
                  id: 4, 
                  title: '🌙 MODE 4 — Strategic Revision Pack', 
                  desc: 'Optimize last-minute preparation with curated key concepts and verified exam predictions.',
                  icon: <Timer className="w-8 h-8" />,
                  color: 'bg-amber-50 text-amber-600 border-amber-100'
                }
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    setActiveMode(m.id as Mode);
                    setStatus('input-step');
                    setSubStep(1);
                  }}
                  className={cn(
                    "group relative overflow-hidden p-8 rounded-[2rem] border-2 transition-all hover:scale-[1.02] active:scale-[0.98] text-left",
                    m.color,
                    "hover:border-current hover:shadow-2xl hover:shadow-black/5"
                  )}
                >
                  <div className="flex items-start gap-6 relative z-10">
                    <div className="p-4 bg-white rounded-2xl shadow-sm group-hover:shadow-md transition-all">
                      {m.icon}
                    </div>
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tight mb-2 leading-tight">{m.title}</h3>
                      <p className="text-sm font-medium text-gray-500 opacity-80">{m.desc}</p>
                    </div>
                  </div>
                  <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ArrowRight className="w-6 h-6" />
                  </div>
                </button>
              ))}
            </div>
 
            <NativeAd />
            <BannerAd />

            <div className="mt-20 flex flex-wrap justify-center gap-10 opacity-30">
              <span className="text-xs font-black uppercase tracking-[0.3em]">KUK (Kurukshetra)</span>
              <span className="text-xs font-black uppercase tracking-[0.3em]">MDU (Rohtak)</span>
              <span className="text-xs font-black uppercase tracking-[0.3em]">DU (Delhi)</span>
            </div>
          </motion.main>
        )}
 
        {status === 'input-step' && (
          <motion.div
            key="input-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-w-2xl mx-auto px-6 pt-32 pb-20"
          >
            <button 
              onClick={handleNew}
              className="mb-10 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-gray-900 transition-all"
            >
              <RotateCcw className="w-3 h-3" /> Back to Menu
            </button>
 
            <div className="bg-white p-10 md:p-16 rounded-[3rem] shadow-2xl shadow-indigo-100 border border-gray-100">
              {activeMode === 1 && (
                <div className="space-y-8">
                  <div className="space-y-4">
                    <h2 className="text-3xl font-black text-gray-900 leading-tight italic">Which topic would you like to explore?</h2>
                    <p className="text-gray-500 font-medium">Enter a subject or specific academic topic for comprehensive analysis...</p>
                  </div>
                  <textarea
                    autoFocus
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-3xl text-xl font-bold min-h-[150px] transition-all outline-none"
                    placeholder="e.g. Constitutional Law, Database Management Systems, etc."
                  />
                  <div className="flex justify-end gap-4">
                    <button onClick={() => setShowSectionManager(true)} className="px-6 py-3 text-xs font-bold uppercase tracking-widest text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all">Customize Structure</button>
                    <button
                      onClick={handleGenerate}
                      disabled={!topic.trim()}
                      className="px-10 py-4 bg-brand-primary text-white rounded-2xl font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-xl shadow-indigo-200 disabled:opacity-50"
                    >
                      Generate Notes
                    </button>
                  </div>
                </div>
              )}
 
              {activeMode === 2 && (
                <div className="space-y-8">
                  {subStep === 1 && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Select Your University</h2>
                      <div className="grid grid-cols-2 gap-4">
                        {['KUK', 'MDU', 'DU', 'Other'].map(u => (
                          <button key={u} onClick={() => { setUniversity(u); setSubStep(2); }} className="p-6 border-2 border-gray-100 rounded-3xl font-black uppercase tracking-widest hover:border-brand-primary hover:bg-indigo-50 transition-all">{u}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {subStep === 2 && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Subject Details</h2>
                      <div className="space-y-4">
                        <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject Name (e.g. Taxation Law)" className="w-full p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-3xl text-xl font-bold transition-all outline-none" />
                        <input value={subjectCode} onChange={e => setSubjectCode(e.target.value)} placeholder="Subject Code (if any)" className="w-full p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-3xl text-xl font-bold transition-all outline-none" />
                        <input value={years} onChange={e => setYears(e.target.value)} placeholder="Years of papers (e.g. 2019-2024)" className="w-full p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-3xl text-xl font-bold transition-all outline-none" />
                      </div>
                      <button onClick={() => setSubStep(3)} disabled={!subject || !years} className="w-full py-4 bg-brand-primary text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-indigo-200">Next Step</button>
                    </div>
                  )}
                  {subStep === 3 && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Paste Question Paper Content</h2>
                      <p className="text-gray-500 font-medium">Copy-paste questions or text from papers here...</p>
                      <textarea value={paperText} onChange={e => setPaperText(e.target.value)} className="w-full p-6 bg-gray-50 border-2 border-transparent focus:border-brand-primary focus:bg-white rounded-3xl text-lg font-bold min-h-[200px] transition-all outline-none" placeholder="Q1. Define GST... Q2. Explain Supply..." />
                      <button onClick={handleGenerate} disabled={!paperText.trim()} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-indigo-200">Analyze PYQs</button>
                    </div>
                  )}
                </div>
              )}
 
              {activeMode === 3 && (
                <div className="space-y-8">
                  {subStep === 1 && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Select Your University</h2>
                      <div className="grid grid-cols-2 gap-4">
                        {['KUK', 'MDU', 'DU'].map(u => (
                          <button key={u} onClick={() => { setUniversity(u); setSubStep(2); }} className="p-6 border-2 border-gray-100 rounded-3xl font-black uppercase tracking-widest hover:border-brand-primary hover:bg-indigo-50 transition-all">{u}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {subStep === 2 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Exam Info</h2>
                      <input value={course} onChange={e => setCourse(e.target.value)} placeholder="Course & Year (e.g. B.Tech 3rd Year)" className="w-full p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                      <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject Name" className="w-full p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                      <input value={years} onChange={e => setYears(e.target.value)} placeholder="Years to base on (e.g. last 5 years)" className="w-full p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                      <div className="grid grid-cols-2 gap-4">
                        <input value={marks} onChange={e => setMarks(e.target.value)} placeholder="Total Marks (e.g. 80)" className="p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                        <input value={duration} onChange={e => setDuration(e.target.value)} placeholder="Duration (e.g. 3 Hours)" className="p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                      </div>
                      <button onClick={handleGenerate} disabled={!subject || !course} className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-emerald-100">Generate Mock Paper</button>
                    </div>
                  )}
                </div>
              )}
 
              {activeMode === 4 && (
                <div className="space-y-8">
                  {subStep === 1 && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Ensure Optimal Preparation 💪</h2>
                      <p className="text-gray-500 font-medium">Please provide your examination details...</p>
                      <div className="grid grid-cols-2 gap-4">
                        {['KUK', 'MDU', 'DU'].map(u => (
                          <button key={u} onClick={() => { setUniversity(u); setSubStep(2); }} className="p-6 border-2 border-gray-100 rounded-3xl font-black uppercase tracking-widest hover:border-brand-primary hover:bg-indigo-50 transition-all">{u}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {subStep === 2 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 transition-all">
                      <h2 className="text-3xl font-black text-gray-900 italic">Strategic Details</h2>
                      <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject Name" className="w-full p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                      <select value={hasPapers} onChange={e => setHasPapers(e.target.value)} className="w-full p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary appearance-none">
                        <option value="yes">Are previous year papers available? Yes</option>
                        <option value="no">Are previous year papers available? No</option>
                      </select>
                      <input value={timeAvailable} onChange={e => setTimeAvailable(e.target.value)} placeholder="Available study time (e.g., 5 hours)" className="w-full p-5 bg-gray-50 rounded-2xl font-bold outline-none border-2 border-transparent focus:border-brand-primary" />
                      <button onClick={handleGenerate} disabled={!subject || !timeAvailable} className="w-full py-4 bg-amber-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-amber-100">Generate Strategic Pack</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
 
            <AnimatePresence>
              {showSectionManager && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/20 backdrop-blur-sm">
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-gray-100 flex flex-col max-h-[80vh]"
                  >
                    <div className="p-8 border-b border-gray-100 flex items-center justify-between">
                      <div>
                        <h2 className="text-2xl font-bold text-gray-900">Customize Notes</h2>
                        <p className="text-xs text-gray-400 uppercase tracking-widest mt-1">Configure your ideal study structure</p>
                      </div>
                      <button 
                        onClick={() => setShowSectionManager(false)}
                        className="p-2 hover:bg-gray-100 rounded-xl transition-all"
                      >
                        <XCircle className="w-6 h-6 text-gray-400" />
                      </button>
                    </div>
 
                    <div className="flex-1 overflow-y-auto p-8 space-y-3 custom-scrollbar">
                      {sections.map((section, idx) => (
                        <div 
                          key={section.id} 
                          className={cn(
                            "flex items-center gap-4 p-4 rounded-2xl border transition-all",
                            section.enabled ? "bg-white border-gray-200 shadow-sm" : "bg-gray-50 border-gray-100 opacity-60"
                          )}
                        >
                          <div className="flex flex-col gap-1">
                            <button 
                              onClick={() => moveSection(idx, 'up')}
                              disabled={idx === 0}
                              className="p-1 hover:bg-gray-100 rounded disabled:opacity-20"
                            >
                              <Play className="w-3 h-3 -rotate-90 fill-current" />
                            </button>
                            <button 
                              onClick={() => moveSection(idx, 'down')}
                              disabled={idx === sections.length - 1}
                              className="p-1 hover:bg-gray-100 rounded disabled:opacity-20"
                            >
                              <Play className="w-3 h-3 rotate-90 fill-current" />
                            </button>
                          </div>
 
                          <div className="flex-1">
                            <input 
                              value={section.title}
                              onChange={(e) => renameSection(section.id, e.target.value)}
                              className="w-full font-bold text-gray-900 bg-transparent border-none focus:ring-0 p-0 text-sm"
                            />
                            <p className="text-[10px] text-gray-500 mt-1">{section.description}</p>
                          </div>
 
                          <button 
                            onClick={() => toggleSection(section.id)}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                              section.enabled 
                                ? "bg-green-50 text-green-700 border border-green-100" 
                                : "bg-gray-200 text-gray-500"
                            )}
                          >
                            {section.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </div>
                      ))}
                    </div>
 
                    <div className="p-8 border-t border-gray-100 flex justify-end gap-3">
                      <button 
                        onClick={() => setSections(DEFAULT_SECTIONS)}
                        className="px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-gray-900 transition-all"
                      >
                        Reset Defaults
                      </button>
                      <button 
                        onClick={() => setShowSectionManager(false)}
                        className="px-8 py-2.5 bg-brand-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-brand-secondary shadow-lg shadow-indigo-100 transition-all"
                      >
                        Save Configuration
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
 
        {status === 'generating' && (
          <motion.div
            key="generating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/90 backdrop-blur-md z-50 flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="w-20 h-2 px-0.5 bg-gray-100 rounded-full overflow-hidden mb-10">
              <motion.div 
                className="h-full bg-brand-primary"
                animate={{ x: [-80, 80] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
              />
            </div>
            <h2 className="font-display text-3xl font-bold mb-6 italic text-gray-900">Finalizing academic synthesis...</h2>
            <AnimatePresence mode="wait">
              <motion.p
                key={quoteIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="text-gray-500 max-w-lg leading-relaxed text-lg italic"
              >
                "Smart Notes AI is curating your personalized study materials. This will only take a moment..."
              </motion.p>
            </AnimatePresence>
 
            {notes && (
              <div className="mt-20 w-full max-w-4xl bg-white p-10 rounded-3xl border border-gray-200 opacity-60 scale-95 overflow-hidden max-h-80 pointer-events-none shadow-xl">
                <div className="markdown-body">
                   <ReactMarkdown 
                     remarkPlugins={[remarkGfm]}
                     components={{
                       p: 'div',
                       img: ({ ...props }) => (
                         <span className="block my-10">
                           <img {...props} className="mx-auto rounded-2xl shadow-xl border border-gray-100 max-w-full h-auto" loading="lazy" />
                           {props.alt && <span className="block text-center text-xs text-gray-400 mt-4 tracking-widest uppercase font-bold">{props.alt}</span>}
                         </span>
                       )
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
            className="flex h-screen overflow-hidden bg-bg-content"
          >
            {/* Sidebar (Desktop) */}
            <aside className="w-72 bg-white border-r border-gray-200 hidden lg:flex flex-col no-print">
              <div className="p-8 border-b border-gray-50">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em] leading-none mb-1">Developer: Choudhary Aman Gurjar</p>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-brand-primary rounded-lg flex items-center justify-center text-white font-bold">Σ</div>
                    <h1 className="text-xl font-bold tracking-tight text-gray-900">SmartNotes <span className="font-display italic text-brand-primary">AI</span></h1>
                  </div>
                </div>
              </div>
              
              <nav className="flex-1 p-6 space-y-8 overflow-y-auto">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold mb-4">Functions</p>
                  <div className="space-y-2">
                    <button onClick={handleNew} className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group">
                      <FilePlus className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      Create New Note
                    </button>
                    <button onClick={handleCopy} className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group">
                      {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />}
                      {copied ? 'Copied to Clipboard' : 'Copy Full Text'}
                    </button>
                    <button onClick={handlePrint} className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group">
                      <Printer className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      Export / Print PDF
                    </button>
                    <button onClick={handleStartQuiz} className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-xl text-sm font-medium transition-all group border border-transparent">
                      <BrainCircuit className="w-4 h-4 text-gray-400 group-hover:text-brand-primary" />
                      Take the Quiz
                    </button>
                    <button onClick={handleCreatePracticePaper} className="w-full flex items-center gap-3 px-4 py-2.5 text-indigo-600 hover:bg-indigo-50 rounded-xl text-sm font-bold transition-all group border border-indigo-100">
                      <FilePlus className="w-4 h-4" />
                      Exam Practice Paper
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
                  
                  <div 
                    ref={chatScrollRef}
                    className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2 custom-scrollbar"
                  >
                    {chatMessages.length === 0 ? (
                      <div className="text-center py-8">
                        <MessageSquare className="w-8 h-8 text-gray-200 mx-auto mb-3" />
                        <p className="text-[10px] text-gray-400 leading-relaxed px-4">
                          Ask follow-up questions or request diagrams about these notes. Examples: "Draw a diagram of the concept in section 2", "Explain this with an illustration", etc.
                        </p>
                      </div>
                    ) : (
                      chatMessages.map((msg, i) => (
                        <div key={i} className={cn(
                          "max-w-[85%] rounded-2xl p-3 text-[11px] leading-relaxed",
                          msg.role === 'user' 
                            ? "bg-indigo-50 text-indigo-900 ml-auto rounded-tr-none border border-indigo-100/50" 
                            : "bg-gray-50 text-gray-800 mr-auto rounded-tl-none border border-gray-100 shadow-sm"
                        )}>
                          <ReactMarkdown 
                            remarkPlugins={[remarkMath]} 
                            rehypePlugins={[rehypeKatex]}
                            components={{ 
                              p: 'div',
                              img: ({ ...props }) => (
                                <span className="block my-2">
                                  <img {...props} className="rounded-lg shadow-md border border-gray-100 max-w-full h-auto" loading="lazy" referrerPolicy="no-referrer" />
                                </span>
                              )
                            }}
                          >
                            {msg.content}
                          </ReactMarkdown>
                        </div>
                      ))
                    )}
                    {isChatLoading && (
                      <div className="bg-gray-50 text-gray-400 mr-auto rounded-2xl rounded-tl-none p-3 text-[11px] border border-gray-100 animate-pulse italic">
                        Thinking...
                      </div>
                    )}
                  </div>
 
                  <form onSubmit={handleSendMessage} className="relative mt-auto">
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask follow-up..."
                      className="w-full pl-3 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-brand-primary focus:bg-white transition-all shadow-inner"
                    />
                    <button 
                      type="submit"
                      disabled={!chatInput.trim() || isChatLoading}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-brand-primary disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
 
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-bold mb-4">Note Navigation</p>
                  <div className="space-y-1">
                    {dynamicHeadings.map(h => (
                      <button 
                        key={h.id} 
                        onClick={() => {
                          const target = document.getElementById(h.id);
                          if (target) {
                            target.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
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
                  className="w-full py-3 bg-brand-primary text-white rounded-xl text-sm font-bold hover:bg-brand-secondary shadow-lg shadow-indigo-100 transition-all flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  Download PDF Pack
                </button>
              </div>
            </aside>
 
            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0">
              {/* Top Header */}
              <header className="h-auto py-3 md:h-16 bg-white border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between px-6 md:px-8 no-print shrink-0 overflow-hidden">
                <div className="flex flex-col mb-2 md:mb-0">
                  <span className="text-[8px] md:text-[9px] font-bold text-gray-400 uppercase tracking-[0.15em] mb-1">Developer: Choudhary Aman Gurjar</span>
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-gray-400">Notes / {topic}</span>
                    <span className="px-2 py-0.5 bg-green-100 text-green-700 text-[9px] font-bold rounded-full uppercase tracking-tighter">Verified Academic</span>
                  </div>
                </div>
                <div className="flex items-center gap-8">
                  <div className="flex items-center bg-gray-50 p-1 rounded-xl border border-gray-100">
                    <button 
                      onClick={() => setIsEditing(false)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all",
                        !isEditing ? "bg-white text-indigo-600 shadow-sm" : "text-gray-400 hover:text-gray-600"
                      )}
                    >
                      <Eye className="w-3 h-3" />
                      Preview
                    </button>
                    <button 
                      onClick={() => setIsEditing(true)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all",
                        isEditing ? "bg-white text-indigo-600 shadow-sm" : "text-gray-400 hover:text-gray-600"
                      )}
                    >
                      <Edit3 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>
                  <div className="text-[11px] text-gray-400 uppercase font-bold tracking-widest whitespace-nowrap hidden sm:block">Words: <span className="text-gray-900">{wordCount}</span></div>
                  <div className="text-[11px] text-gray-400 uppercase font-bold tracking-widest whitespace-nowrap hidden sm:block">Read time: <span className="text-gray-900">{readTime} mins</span></div>
                </div>
              </header>
 
              {/* Viewport */}
              <main className="flex-1 overflow-y-auto p-4 md:p-12 print:p-0 print:overflow-visible">
                <div className="max-w-4xl mx-auto space-y-12 print:max-w-none">
                  {/* Note Container */}
                  <div 
                    ref={notesRef}
                    className="bg-white rounded-3xl border border-gray-200 shadow-[0_20px_50px_rgba(0,0,0,0.02)] print:border-none print:shadow-none overflow-hidden"
                  >
                    {isEditing && (
                      <div className="p-4 bg-gray-50 border-b border-gray-100 flex items-center gap-2 no-print">
                        <button onClick={() => handleFormat('bold')} className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all text-gray-600" title="Bold">
                          <Bold className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleFormat('italic')} className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all text-gray-600" title="Italic">
                          <Italic className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleFormat('underline')} className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all text-gray-600" title="Underline">
                          <Underline className="w-4 h-4" />
                        </button>
                        <div className="w-px h-4 bg-gray-200 mx-2" />
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Live Editor</span>
                      </div>
                    )}
                    
                    <div className={cn(
                      "p-10 md:p-16",
                      isEditing ? "bg-gray-50/30" : "bg-white"
                    )}>
                      {isEditing ? (
                        <textarea
                          ref={textareaRef}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full h-[600px] bg-transparent border-none focus:outline-none font-mono text-gray-800 leading-relaxed resize-none p-0"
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
                              <span className="block my-12">
                                <span className="group relative block bg-gray-50 rounded-3xl border border-gray-100 shadow-[0_15px_40px_rgba(0,0,0,0.03)] overflow-hidden">
                                  <TransformWrapper
                                    initialScale={1}
                                    minScale={0.5}
                                    maxScale={4}
                                  >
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
                                          <span className="text-[10px] text-white font-bold uppercase tracking-widest">Interactive Diagram: Use mouse/touch to pan</span>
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
                                    <span className="text-center text-xs text-gray-400 tracking-widest uppercase font-bold">{props.alt}</span>
                                    <span className="h-px w-8 bg-gray-200" />
                                  </span>
                                )}
                              </span>
                            )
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

                  {/* Desktop Only Footer in Main area */}
                  <div className="flex items-center justify-between px-4 pb-12 no-print">
                    <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-400">Engine: SmartNotes-v4.2-Academic</p>
                    <div className="flex gap-3">
                      <button 
                        onClick={handleCreatePracticePaper}
                        className="px-4 py-1.5 bg-brand-primary text-white rounded-md text-[10px] uppercase font-bold tracking-tight hover:bg-brand-secondary transition-all flex items-center gap-2"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                        Generate Practice Paper
                      </button>
                      <button 
                        onClick={handleStartQuiz}
                        className="px-4 py-1.5 bg-indigo-600 text-white rounded-md text-[10px] uppercase font-bold tracking-tight hover:bg-indigo-700 transition-all flex items-center gap-2"
                      >
                        <BrainCircuit className="w-3.5 h-3.5" />
                        Start Interactive Quiz
                      </button>
                      <span className="px-3 py-1.5 bg-white border border-gray-200 text-gray-900 rounded-md text-[9px] uppercase font-bold tracking-tight">
                        {activeMode === 1 ? `${sections.filter(s => s.enabled).length} Sections Generated` : `Smart Report Ready`}
                      </span>
                    </div>
                  </div>
                </div>
              </main>
            </div>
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
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Preparing your examination...</h2>
            <p className="text-gray-500">Generating questions based on your specific study notes.</p>
          </motion.div>
        )}
 
        {status === 'quizzing' && (
          <motion.div
            key="quizzing"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="fixed inset-0 z-50 bg-bg-main overflow-y-auto"
          >
            <div className="max-w-3xl mx-auto px-6 py-12 min-h-screen flex flex-col">
              <div className="flex items-center justify-between mb-8">
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Developer: Choudhary Aman Gurjar</span>
                  <button 
                    onClick={() => setStatus('viewing')}
                    className="flex items-center gap-2 p-1.5 hover:bg-gray-100 rounded-lg transition-all text-gray-400 hover:text-gray-600"
                  >
                    <XCircle className="w-5 h-5" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">Exit Quiz</span>
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-xl border transition-all font-mono font-bold",
                    timeLeft < 60 ? "bg-red-50 border-red-200 text-red-600 animate-pulse" : 
                    timeLeft < 180 ? "bg-amber-50 border-amber-200 text-amber-600" :
                    "bg-gray-50 border-gray-100 text-gray-600"
                  )}>
                    <Timer className="w-4 h-4" />
                    {formatTime(timeLeft)}
                    <div className="w-[1px] h-4 bg-gray-300 mx-1" />
                    <button 
                      onClick={() => setIsTimerPaused(!isTimerPaused)}
                      className="hover:text-indigo-600 transition-colors"
                    >
                      {isTimerPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
                    </button>
                  </div>
                  <div className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold uppercase tracking-widest text-gray-400 whitespace-nowrap">
                    Q <span className="text-gray-900">{currentQuestionIdx + 1}</span> / {quizQuestions.length}
                  </div>
                  <div className="px-4 py-2 bg-indigo-50 text-indigo-700 rounded-xl text-xs font-bold uppercase tracking-widest whitespace-nowrap hidden sm:block">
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
                      className="absolute inset-0 bg-bg-main/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center text-center p-8"
                    >
                      <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-6">
                        <Pause className="w-10 h-10 fill-current" />
                      </div>
                      <h3 className="text-2xl font-bold text-gray-900 mb-2">Examination Paused</h3>
                      <p className="text-gray-500 mb-8 max-w-sm">Clock is stopped. Take a breather and resume when you're ready to continue.</p>
                      <button 
                        onClick={() => setIsTimerPaused(false)}
                        className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all flex items-center gap-3"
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
                      className="space-y-8"
                    >
                      <h2 className="text-3xl font-bold text-gray-900 leading-tight">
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
                      
                      let appearance = "bg-white border-gray-200 hover:border-brand-primary hover:bg-indigo-50/50";
                      if (selectedAnswer !== null) {
                        if (isCorrect) appearance = "bg-green-50 border-green-500 text-green-700";
                        else if (isSelected) appearance = "bg-red-50 border-red-500 text-red-700";
                        else appearance = "bg-white border-gray-100 opacity-50";
                      }
 
                      return (
                        <button
                          key={idx}
                          disabled={selectedAnswer !== null}
                          onClick={() => handleAnswerSelect(idx)}
                          className={cn(
                            "w-full p-6 text-left border-2 rounded-2xl font-medium transition-all flex items-center justify-between group",
                            appearance
                          )}
                        >
                          <span className="flex-1">
                            <ReactMarkdown 
                              remarkPlugins={[remarkMath]} 
                              rehypePlugins={[rehypeKatex]}
                              components={{ p: 'div' }}
                            >
                              {option}
                            </ReactMarkdown>
                          </span>
                          {selectedAnswer !== null && isCorrect && <Check className="w-5 h-5 text-green-600" />}
                        </button>
                      );
                    })}
                  </div>
 
                  <AnimatePresence>
                    {showExplanation && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-8 bg-gray-50 rounded-3xl border border-gray-100"
                      >
                        <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Explanation</p>
                        <div className="text-gray-700 leading-relaxed markdown-body">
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
                    <button onClick={() => setStatus('viewing')} className="mt-4 text-indigo-600 font-bold uppercase tracking-widest text-xs">Back to Notes</button>
                  </div>
                )}
              </AnimatePresence>
            </div>
 
            <div className="mt-12 flex justify-between items-center bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                <button 
                  onClick={handleNew}
                  className="px-6 py-3 text-sm font-bold text-gray-400 hover:text-gray-900 transition-all flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset Session
                </button>
                
                {selectedAnswer !== null && (
                  <button 
                    onClick={currentQuestionIdx < quizQuestions.length - 1 ? handleNextQuestion : () => setStatus('viewing')}
                    className="flex items-center gap-2 px-8 py-3 bg-brand-primary text-white rounded-xl font-bold hover:bg-brand-secondary shadow-lg shadow-indigo-100 transition-all"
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
            className="fixed inset-0 z-50 bg-bg-main flex items-center justify-center p-6"
          >
            <div className="max-w-xl w-full bg-white p-12 rounded-[2.5rem] border border-gray-200 shadow-[0_40px_80px_rgba(0,0,0,0.05)] text-center relative overflow-hidden">
              <div className="absolute top-6 left-6 z-20">
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-[0.2em]">Developer: Choudhary Aman Gurjar</p>
              </div>
              {/* Achievement Background Accent */}
              <div className="absolute -top-24 -right-24 w-64 h-64 bg-indigo-50 rounded-full blur-3xl opacity-60" />
              <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-brand-primary/5 rounded-full blur-3xl opacity-60" />
 
              <div className="relative z-10">
                <div className="mb-10 inline-flex items-center justify-center w-24 h-24 bg-indigo-50 text-indigo-600 rounded-3xl">
                  <GraduationCap className="w-12 h-12" />
                </div>
                
                <h2 className="text-4xl font-bold text-gray-900 mb-4 tracking-tight">Examination Complete</h2>
                <p className="text-gray-500 mb-12 text-lg">
                  {getMotivationalMessage(quizScore, quizQuestions.length)}
                </p>
 
                <div className="flex justify-center gap-12 mb-12">
                  <div className="text-center">
                    <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-2">Final Score</p>
                    <p className="text-5xl font-black text-brand-primary">
                      {quizScore}<span className="text-2xl text-gray-300 font-medium">/{quizQuestions.length}</span>
                    </p>
                  </div>
                  <div className="w-px h-16 bg-gray-100" />
                  <div className="text-center">
                    <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-2">Time Taken</p>
                    <p className="text-5xl font-black text-gray-900">
                      {formatTime(300 - timeLeft)}
                    </p>
                  </div>
                </div>
 
                <div className="space-y-4">
                  <button 
                    onClick={handleStartQuiz}
                    className="w-full py-5 bg-brand-primary text-white rounded-2xl font-bold hover:bg-brand-secondary shadow-xl shadow-indigo-100 transition-all flex items-center justify-center gap-3"
                  >
                    <RotateCcw className="w-5 h-5" />
                    Retake Examination
                  </button>
                  <button 
                    onClick={() => setStatus('viewing')}
                    className="w-full py-5 bg-white text-gray-900 border-2 border-gray-100 rounded-2xl font-bold hover:bg-gray-50 transition-all flex items-center justify-center gap-3"
                  >
                    <BookOpen className="w-5 h-5 text-gray-400" />
                    Back to Study Notes
                  </button>
                </div>
 
                <button 
                  onClick={handleNew}
                  className="mt-10 text-xs font-bold text-gray-400 hover:text-brand-primary transition-all uppercase tracking-widest"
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
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Generating Practice Paper...</h2>
            <p className="text-gray-500">Curating a balanced mix of 2, 4, and 10 mark questions for your topic.</p>
          </motion.div>
        )}
 
        {status === 'exam-prep' && practicePaper && (
          <motion.div
            key="exam-prep"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="fixed inset-0 z-50 bg-bg-main overflow-y-auto"
          >
            <div className="max-w-4xl mx-auto px-6 py-12 min-h-screen">
              <div className="flex items-center justify-between mb-12 no-print">
                <button 
                  onClick={() => setStatus('viewing')}
                  className="flex items-center gap-2 px-4 py-2 hover:bg-gray-100 rounded-xl transition-all text-gray-600 font-bold text-sm"
                >
                  <ArrowRight className="w-4 h-4 rotate-180" />
                  Exit Exam Mode
                </button>
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => window.print()}
                    className="px-6 py-2.5 bg-brand-primary text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-100 hover:bg-brand-secondary transition-all flex items-center gap-2"
                  >
                    <Printer className="w-4 h-4" />
                    Print / save as PDF
                  </button>
                </div>
              </div>
 
              <div className="bg-white rounded-[2rem] border border-gray-200 shadow-[0_30px_60px_rgba(0,0,0,0.03)] p-12 md:p-20 relative font-serif">
                <div className="text-center mb-16 border-b-2 border-gray-900 pb-12">
                  <h1 className="text-4xl font-black text-gray-900 mb-6 uppercase tracking-tight">Examination Department</h1>
                  <h2 className="text-2xl font-bold text-gray-800 mb-8">{practicePaper.title}</h2>
                  
                  <div className="grid grid-cols-3 gap-8 max-w-2xl mx-auto border-y border-gray-100 py-6">
                    <div>
                      <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-1">Total Marks</p>
                      <p className="text-xl font-black text-gray-900">{practicePaper.totalMarks}</p>
                    </div>
                    <div className="border-x border-gray-100">
                      <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-1">Time Allowed</p>
                      <p className="text-xl font-black text-gray-900">{practicePaper.timeAllowed}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 mb-1">Subject</p>
                      <p className="text-xl font-black text-gray-900 truncate px-2">{topic}</p>
                    </div>
                  </div>
                </div>
 
                <div className="space-y-16">
                  {practicePaper.sections && practicePaper.sections.map((section, sIdx) => (
                    <div key={sIdx}>
                      <div className="mb-8 border-b border-gray-200 pb-4">
                        <h3 className="text-xl font-black text-gray-900 mb-2 uppercase tracking-wide">{section.sectionTitle}</h3>
                        <p className="text-gray-500 italic text-sm">{section.description}</p>
                      </div>
 
                      <div className="space-y-10">
                        {section.questions.map((q, qIdx) => (
                          <div key={q.id} className="flex gap-6 group">
                            <span className="text-lg font-black text-gray-300 group-hover:text-brand-primary transition-colors">Q{qIdx + 1}.</span>
                            <div className="flex-1 space-y-4">
                              <div className="text-xl text-gray-800 leading-relaxed font-medium">
                                <ReactMarkdown 
                                  remarkPlugins={[remarkMath]} 
                                  rehypePlugins={[rehypeKatex]}
                                  components={{ p: 'div' }}
                                >
                                  {q.question}
                                </ReactMarkdown>
                              </div>
                              <div className="flex flex-col gap-4 no-print">
                                <div className="flex justify-between items-center">
                                  <div className="flex gap-4">
                                    <details className="group/ans">
                                      <summary className="text-[10px] uppercase font-bold tracking-widest text-indigo-400 cursor-pointer hover:text-indigo-600 list-none flex items-center gap-2">
                                        <Sparkles className="w-3 h-3" />
                                        Marking Scheme
                                      </summary>
                                      <div className="mt-4 p-6 bg-indigo-50/50 rounded-2xl text-sm text-gray-700 leading-relaxed italic border border-indigo-100">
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
                                      <div className="mt-4 p-6 bg-green-50/50 rounded-2xl text-sm text-gray-800 leading-relaxed border border-green-100 shadow-inner">
                                        <h4 className="text-[10px] uppercase font-black tracking-widest text-green-700 mb-3">Full Solution:</h4>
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
                                  <span className="text-sm font-bold text-gray-900 bg-gray-100 px-3 py-1 rounded-lg">[{q.marks} Marks]</span>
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
 
                <div className="mt-20 pt-12 border-t-2 border-dashed border-gray-200 text-center text-gray-400 italic text-sm no-print">
                  *** End of Question Paper (Answers follow below) ***
                </div>
 
                {/* Print-friendly Model Answers Section */}
                <div className="mt-32 pt-20 border-t-4 border-double border-gray-900 break-before-page">
                  <div className="text-center mb-16">
                    <h2 className="text-3xl font-black text-gray-900 uppercase tracking-[0.2em] mb-4">Model Answer Key</h2>
                    <p className="text-gray-500 font-sans italic tracking-wide">CONFIDENTIAL: FOR ACADEMIC REFERENCE ONLY</p>
                  </div>
 
                  <div className="space-y-20">
                    {practicePaper.sections && practicePaper.sections.map((section, sIdx) => (
                      <div key={`ans-${sIdx}`} className="space-y-12">
                        <div className="py-2 px-6 bg-gray-900 text-white inline-block rounded-lg mb-8">
                          <h3 className="font-bold uppercase tracking-widest text-sm">{section.sectionTitle} - SOLUTIONS</h3>
                        </div>
                        
                        <div className="space-y-12">
                          {section.questions.map((q, qIdx) => (
                            <div key={`ans-q-${q.id}`} className="border-l-4 border-brand-primary pl-8 py-2">
                              <h4 className="text-lg font-black text-gray-900 mb-4">Question {qIdx + 1}</h4>
                              <div className="text-gray-600 mb-6 font-medium italic text-sm bg-gray-50 p-4 rounded-xl">
                                {q.question}
                              </div>
                              <div className="prose prose-sm max-w-none text-gray-800 leading-relaxed font-sans">
                                <ReactMarkdown 
                                  remarkPlugins={[remarkMath]} 
                                  rehypePlugins={[rehypeKatex]}
                                  components={{ p: 'div' }}
                                >
                                  {q.fullSolution}
                                </ReactMarkdown>
                              </div>
                              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center">
                                <span className="text-[10px] font-bold text-brand-primary uppercase tracking-widest">Marks: {q.marks}</span>
                                <span className="text-[9px] text-gray-400 uppercase font-bold">SmartNotes AI Verifier v4.2</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
 
                <div className="mt-20 pt-12 border-t-2 border-dashed border-gray-200 text-center text-gray-400 italic text-sm">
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
 
