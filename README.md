<p align="center">
  <img src="backend/assets/nClaw.png" width="250" alt="NewtonClaw Logo" />
</p>

# NewtonClaw

NewtonClaw is a professional, autonomous AI agent designed for high-performance academic data management and personal productivity. Built with a focus on privacy and seamless integration, NewtonClaw operates as a local-first CLI and a distributed Telegram bot, leveraging the Model Context Protocol (MCP) to provide real-time, context-aware assistance.

## Overview

NewtonClaw is engineered to bridge the gap between static academic data and dynamic AI execution. It utilizes a multi-tenant architecture that allows users to connect their own LLM providers—including Ollama for local privacy, or cloud-based solutions like OpenAI, Anthropic, Gemini, and Groq. The system is designed to handle complex academic workflows, including schedule management, course tracking, and automated briefings.

## Key Features

- **Autonomous Agentic Brain**: A sophisticated tool-calling loop that allows the AI to think, observe, and act autonomously using live data tools.
- **Privacy-First Architecture**: Features a dedicated Local Privacy Mode where data processing stays on your machine using Ollama integration.
- **Model Context Protocol (MCP)**: Full integration with MCP servers to fetch live academic data, including courses, assignments, and schedules.
- **Hybrid Interface**: 
    - **Advanced CLI**: A terminal-native experience with interactive onboarding, diagnostic health checks, and slash-command support.
    - **Telegram Assistant**: A persistent mobile interface with automated briefings and interactive dashboards.
- **Multi-LLM Support**: Direct integration with OpenAI, Anthropic, Google Gemini, Ollama, Groq, NVIDIA, and OpenRouter.
- **Automated Workflows**: Scheduled jobs for briefing users on upcoming classes, deadlines, and grades using `node-cron`.

## System Requirements

- **Node.js**: Version 18.0.0 or higher.
- **MongoDB**: For persistent configuration and user session management.
- **Ollama (Optional)**: Required for running locally hosted LLMs in Privacy Mode.

## Installation

NewtonClaw can be installed globally via NPM or executed directly using npx for immediate CLI access.

```bash
npx newtonclaw
```

Or for global installation:

```bash
npm install -g newtonclaw
```

Alternatively, for development:

1. Clone the repository:
   ```bash
   git clone https://github.com/dikshantjangra/NewtonClaw.git
   cd NewtonClaw
   ```

2. Install dependencies:
   ```bash
   cd backend
   npm install
   ```

3. Build the project:
   ```bash
   npm run build
   ```

## Configuration

The application requires a `.env` file in the `backend` directory. Use the following template:

```env
# Core Configuration
MONGODB_URI=your_mongodb_connection_string
TELEGRAM_BOT_TOKEN=your_telegram_bot_token

# LLM Provider Keys (Optional based on usage)
OPENAI_API_KEY=your_openai_key
ANTHROPIC_API_KEY=your_anthropic_key
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_key
GROQ_API_KEY=your_groq_key
OPENROUTER_API_KEY=your_openrouter_key
NVIDIA_API_KEY=your_nvidia_key
```

## Usage

### Terminal CLI

Launch the interactive CLI by running the following command in your terminal:

```bash
npx newtonclaw
```

Or simply `newtonclaw` if installed globally.

Within the CLI, the following slash commands are available:
- `/bot`: Launch the Telegram Bot interface.
- `/engine`: Switch between LLM providers and models.
- `/mcp`: Manually execute specific MCP tools for debugging.
- `/clear`: Reset the current conversation context.
- `/logout`: Wipe local credentials and exit.
- `/exit`: Terminate the session.

### Telegram Bot

The bot provides a mobile-optimized interface for interacting with NewtonClaw.
- `/start`: Initialize the onboarding process.
- `/login`: Link your academic profile.
- `/schedule`: View upcoming academic commitments.
- `/menu`: Access the interactive dashboard.

## Technical Architecture

NewtonClaw is built on a modern TypeScript stack with a modular architecture that separates the intelligence layer from the data protocols.

### System Workflow

The following diagram illustrates the interaction between the system components and the Model Context Protocol (MCP):

```mermaid
graph TD
    User([User Interactive Interface])
    CLI[CLI Terminal]
    Bot[Telegram Bot]
    Brain[Agentic Brain]
    LLM{LLM Engine}
    MCP[MCP Client / Host]
    Server[MCP Server]
    Data[(Academic Data Source)]

    User --> CLI
    User --> Bot
    CLI --> Brain
    Bot --> Brain
    Brain <--> LLM
    Brain -- Tool Call --> MCP
    MCP <--> Server
    Server <--> Data
    MCP -- Tool Result --> Brain
    Brain -- Final Response --> User
```

### Components

- **Backend**: Node.js with Express.
- **Storage**: MongoDB with Mongoose ODM for persistent configuration.
- **Agentic Logic**: Custom implementation of tool-calling loops with support for both Native Tool Calling and JSON Injection.
- **Communication**: Telegraf for Telegram API integration.
- **CLI Design**: Chalk, Ora, Figlet, and Inquirer for a premium terminal UX.
- **Protocol**: Implementation of the Model Context Protocol for secure, standardized tool execution.

## Contribution

NewtonClaw is an open-source project and we welcome contributions from the community. Whether you are fixing bugs, adding new features, or improving documentation, your help is appreciated.

To contribute:
1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Open a Pull Request.

Please ensure your code adheres to the professional standards of the project and passes all existing health checks.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
