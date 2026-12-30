# 📚 Smart Notes AI

An AI-powered study assistant for university students (KUK, MDU and DU).

🔗 **Live Demo:** https://choudharyamangurjar0-cyber.github.io/Smart-notes-ai-/

## ✨ Features

| Mode | What it does |
|------|--------------|
| 📚 Comprehensive Study Notes | Detailed notes on any topic, with a customizable structure |
| 📊 PYQ Analysis | Finds patterns in previous year question papers |
| 📝 Examination Simulator | Creates university-style mock papers |
| 🌙 Strategic Revision Pack | Focused last-minute revision |

**Also included:**

- 🧠 Interactive quiz with a timer
- 📄 Practice papers with model answers
- 💬 Study chat to ask follow-up questions
- ✏️ Built-in note editor
- ⬇️ PDF download

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **AI:** Google Gemini API
- **Backend:** Cloudflare Workers (keeps the API key off the website)
- **Hosting:** GitHub Pages, deployed with GitHub Actions

## ⚙️ How It Works

```
Browser  →  Cloudflare Worker  →  Gemini API
```

## 💻 Run Locally

```bash
git clone https://github.com/choudharyamangurjar0-cyber/Smart-notes-ai-.git
cd Smart-notes-ai-
npm install
npm run dev
```

Then open `http://localhost:3000/Smart-notes-ai-/`.

> **Note:** The Worker only accepts requests from the live website. To generate notes locally, deploy your own Worker with your own `GEMINI_API_KEY`, then update `WORKER_URL` in `src/services/geminiService.ts`.

## ⚠️ Disclaimer

Content is AI-generated and may contain mistakes. Please verify important information with your textbooks and syllabus.

## 👨‍💻 Developer

**Choudhary Aman Gurjar**

⭐ If you find this project useful, give it a star!
