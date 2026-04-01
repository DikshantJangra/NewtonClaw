<div align="center">
  <h1>NewtonClaw</h1>
  <p><strong>A High-Fidelity Intelligence & Competition Engine for Developers</strong></p>
  
  [![npm version](https://img.shields.io/npm/v/newtonclaw.svg?style=for-the-badge&color=cyan)](https://www.npmjs.com/package/newtonclaw)
  [![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![MCP](https://img.shields.io/badge/MCP-Powered-blue?style=for-the-badge)](https://modelcontextprotocol.io)
  [![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

  <p>
    An intelligent CLI and Telegram bot built to scout rivals, sync schedules, and automate workflows via the Model Context Protocol (MCP).
  </p>
</div>

---

## ⚡ Overview

**NewtonClaw** is not just an API scraper—it's a comprehensive **Developer Scouting and Competition Engine**. Originally built to interact with educational and coding competition platforms, it transforms your terminal into a **command center**. It pairs a localized AI reasoning engine with targeted web scraping (GitHub, LeetCode, Codeforces) and calendar automation.

Whether you're comparing your developer XP against rivals in the "Arena", generating an AI-driven roast of a peer's GitHub profile, or syncing your upcoming lectures to Google Calendar, NewtonClaw operates entirely from your local machine.

## 🚀 Key Features

| Feature | Description | Architecture |
|---------|-------------|--------------|
| **⚔️ The Arena** | Cross-branch XP comparisons and Battle Reports. | Aggregates Newton XP, LeetCode, and GitHub metrics. |
| **🕵️ Intel & Dossiers** | Pull full background data on developers. | Web scrapers combined with LLM analysis. |
| **🔌 MCP Automation** | Direct integration into Model Context Protocol tools. | Interfaces with `@newtonschool/newton-mcp`. |
| **📅 Google Sync** | Zero-config OAuth auto-sync for lecture schedules. | Local express loopback server + Google API. |
| **📱 Telegram Daemon** | Mobile extension of the CLI engine. | Powered by `telegraf`. Runs purely locally. |

---

## 🏗 System Architecture

NewtonClaw's architecture operates on a localized, self-hosted paradigm. **Your data never leaves your machine.**

```mermaid
graph TD
    subgraph "Interface Layer"
        CLI[Terminal CLI<br><i>Inquirer + Chalk</i>]
        BOT[Telegram Daemon<br><i>Telegraf</i>]
    end

    subgraph "Core Engine Layer"
        AI[AI Reasoning Engine<br><i>OpenAI / Anthropic / Ollama</i>]
        STORE[Local Config Store<br><i>store.json</i>]
        CRON[Background Cron Jobs<br><i>node-cron</i>]
    end

    subgraph "Integration & MCP Provider Layer"
        MCP[MCP Runner<br><i>@modelcontextprotocol/sdk</i>]
        SCRAPER[Profile Scrapers<br><i>Cheerio + Fetch APIs</i>]
        GCP[Google Auth / Calendar<br><i>googleapis + Express</i>]
    end

    CLI -->|Command/Prompt| AI
    BOT -->|Message| AI
    AI --> STORE
    CRON --> STORE

    AI -.->|Tool Calls| MCP
    MCP -->|Schedule Data| GCP
    CLI -->|/intel & /arena| SCRAPER

    SCRAPER -.->|External APIS| GH(GitHub)
    SCRAPER -.->|External APIS| LC(LeetCode)
    SCRAPER -.->|External APIS| CF(Codeforces)
```

---

## 📦 Installation & Setup

You can run NewtonClaw anywhere without installing it globally using `npx`, or install it persistently.

### Global Installation

```bash
npm install -g newtonclaw
```

### Direct Invocation (Zero-Install)

```bash
npx newtonclaw
```

Upon your first launch, the **Neural Uplink Wizard** will safely prompt you for configuration details (e.g., API keys, LLM preferences) and store them encrypted in your local OS AppData folder.

---

## 💻 CLI Interface & Commands

The terminal interface utilizes a "Bucket" system with contextual separators, single-letter aliases, and fuzzy logic searching to map cognitive intent (like typing `roast` or `hitlist`) to the precise command.

```text
? ❯ You: Type to chat, or select a command!

  ─── ⚔️ ARENA & INTEL ───────────────────────
❯ /intel   <user> - Analyze, roast, or review a dev
  /arena   <user> - Compare XP or add to hitlist

  ─── 🔌 TOOLS & AUTOMATION ──────────────────
  /sync           - Sync Newton to Google Calendar
  /run            - Execute a direct MCP command
  /cron           - Manage proactive background jobs

  ─── ⚙️ SYSTEM & CONFIG ─────────────────────
  /bot            - Setup/configure Telegram Bot
  /engine         - Change LLM provider/model
  /clear          - Clear chat memory

  ─── 🚪 SESSION ─────────────────────────────
  /logout         - Wipe credentials and exit
  /exit           - Close the session
```

### Deep Dive: `/intel` (`/i`)

Automatically hooks into external profiles to generate a complete visual **Developer Dossier**. By analyzing LeetCode ratings, GitHub commits, and course XP, it dynamically calculates a **Power Score** for any user.

*Aliases/Keywords:* `roast`, `review`, `analyze`, `whois`, `power`

### Deep Dive: `/arena` (`/a`)

Provides a 1v1 simulated Battle Report. You can add rivals to a local hitlist (using `/watch`). Once in the arena, NewtonClaw will identify your mutual course branches and render an ASCII "Tale of the Tape" showing precisely how many assignments you need back to take a lead.

### Deep Dive: `/sync` (`/s`)

Triggers the local Express server on `http://localhost:3000` to temporarily catch an OAuth callback, injecting your Newton School lecture schedules as clickable, notification-ready Google Calendar events.

---

## 🤖 The LLM Engine (/engine)

We support the bleeding edge of foundation models. Running the `/engine` command allows you to seamlessly switch the underlying brain operating the core MCP tools:

- **Anthropic (Claude 3.5 Sonnet)** - Recommended for peak reasoning and code analysis.
- **OpenAI (GPT-4o)** - Fast and highly capable.
- **Ollama** - *Coming Soon/Supported manually via configuration for offline, local processing.*

> [!TIP]
> **Privacy First:** If you use local configurations, NewtonClaw processes user inputs directly on your machine. API calls are sent exclusively to your selected LLM provider.

---

## 📱 Telegram Integration (/bot)

If you configure a Bot Token via BotFather, NewtonClaw will run a silent background polling daemon `node src/interfaces/telegram.ts`.

It utilizes `Telegraf` to map the CLI interface into a mobile-friendly inline keyboard layout, allowing you to access "Rival Watchlists", "Profile Reviews", and schedule data right from your phone while the daemon hums quietly on your host machine.

---

## 🛠 Built With & Technical Stack

NewtonClaw is deeply customized for a robust DX/UX terminal experience.

- **TypeScript (`tsx` + `nodemon`):** Strongly typed logic and instant compilation during dev.
- **Inquirer & Inquirer-Autocomplete-Standalone:** Used for the heavily customized UI buckets and contextual drop-down prompts.
- **Cheerio:** Fast, headless data-scraping for public profiles.
- **GoogleAPIs:** Direct OAuth and Calendar bindings.
- **Node-Cron:** Background polling for auto-sync events.
- **Chalk & Ora:** Brings ANSI color palettes and multi-state spinners to standard shells.

---

## 📄 License & Privacy

**MIT License.**
All generated configurations, hitlists, and API keys are stored cleanly in your OS's secure local AppData directories.

<br>
<div align="center">
  <i>Written & maintained for the competitive developer. Stay ahead.</i>
</div>
