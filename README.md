<p align="center">
  <img src="backend/assets/nClaw.png" width="250" alt="NewtonClaw Logo" />
</p>

# 🍎 NewtonClaw
### **The Hexagonal, Local-First AI Student Engine.**

**NewtonClaw** is a premium, autonomous AI assistant built specifically for students at **Newton School of Technology**. Unlike traditional cloud bots, NewtonClaw is **Local-First**: it runs natively on your machine, captures your Newton session securely, and enforces strict data privacy.

---

## 🏗️ The Architecture: Hexagonal (Ports & Adapters)
NewtonClaw is designed with a **Hexagonal Architecture**. At its heart lies a unified **Agentic Brain** that handles reasoning and tool execution. The CLI and Telegram Bot are simply **Adapters** that "plug in" to this core. 

**Write Once, Run Anywhere**: Every new tool or intelligence upgrade you add to the core automatically works in both your Terminal and your Telegram chat.

```mermaid
graph LR
    subgraph "Interfaces (Adapters)"
        CLI[💻 Terminal CLI]
        TG[📱 Telegram Bot]
    end

    subgraph "Core Engine (The Brain)"
        Agent[🧠 Agentic Loop]
        MCP[⚙️ MCP Runner]
    end

    subgraph "Local Resources"
        Store[(📄 Local JSON Store)]
        Binary[📦 Newton MCP Binary]
    end

    CLI <--> Agent
    TG <--> Agent
    Agent <--> MCP
    Agent <--> Store
    MCP <--> Binary
```

---

## ✨ Key Features

- **🛡️ Local Privacy Enforced**: Your Newton access token, grades, and schedule never touch a third-party server. Everything is stored in `~/.newtonclaw/config.json`.
- **🤖 Unified Agentic Brain**: A single reasoning engine that uses LLMs (OpenAI, Gemini, Ollama, etc.) to autonomously decide when to fetch your schedule or assignments.
- **⚡ Zero-to-Hero Onboarding**: An interactive terminal wizard that sets up your LLM keys, connects your Telegram bot, and launches your browser to authorized Newton via the **Native MCP Bridge**.
- **📅 Proactive Briefings**: The "Wake Up" approach. As soon as you start the bot, it scans for upcoming deadlines and sends you a beautifully formatted briefing on Telegram.
- **🔌 Multi-LLM Support**: Connect to **Ollama** for 100% offline privacy, or use **OpenAI**, **Claude**, **Gemini**, or **Groq** for high-speed reasoning.

---

## 🚀 Quick Start (Production)

You can run NewtonClaw immediately without cloning the repo:

```bash
npx newtonclaw
```

This will launch the **Uplink Wizard**. Follow the prompts to configure your engine and log in to Newton.

---

## 🛠️ Installation & Development

If you want to contribute or run from source:

1. **Clone the Repo**:
   ```bash
   git clone https://github.com/dikshantjangra/NewtonClaw.git
   cd NewtonClaw/backend
   ```
2. **Install Dependencies**:
   ```bash
   npm install
   ```
3. **Run in Development**:
   ```bash
   # Launch the unified orchestrator
   npm run start
   
   # Or launch specific adapters directly
   npm run cli   # Interactive Terminal
   npm run bot   # Telegram Daemon
   ```

---

## 📱 Running 24/7 (Background Mode)

To keep your Telegram assistant alive even when you close your terminal, use **PM2**:

1. **Install PM2**: `npm install -g pm2`
2. **Launch the Daemon**:
   ```bash
   pm2 start newtonclaw --name "newton-bot" -- telegram
   ```
3. **Monitor Logs**: `pm2 logs newton-bot`

---

## 🎮 Commands & Interaction

### **Terminal CLI**
Type your message normally. Use `/` for internal commands:
- `/engine`: Switch your active LLM brain.
- `/cron`: Toggle proactive background alerts.
- `/logout`: Wipe all local credentials and the Newton session.

### **Telegram Bot**
Your mobile companion for the day:
- `/start`: Check connection and status.
- `/login`: (Web-auth happens in your terminal)
- `/schedule`: Get your monospaced, formatted timetable.
- `/menu`: The interactive dashboard for assignments and grades.

---

## 📄 License
NewtonClaw is open-source and licensed under the **MIT License**.

**Built with ❤️ for the Newton School community.**
*NewtonClaw is a bridge engine; data processing is performed locally on your device.*
