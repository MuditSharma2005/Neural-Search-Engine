# 🔍 Neural Search – Hybrid Search Engine

### A Privacy-Focused Search Engine for the Web and Personal Documents

<p align="center">
  **Search Smarter. Find Faster. Stay Private.**
</p>

---

## 📌 About The Project

**Neural Search** is a privacy-focused hybrid search engine designed to make information searching easier and more efficient. It allows users to search information from the public internet and their personal documents through a single platform.

Usually, users need different applications to search the internet and find information inside personal files such as PDFs, Word documents and text files. Neural Search brings these two searching methods together in one application.

The main objective of this project is to provide a simple, unified and privacy-focused searching experience where users can access web information and personal documents without switching between different platforms.

Unlike traditional search engines, Neural Search also provides local document searching, allowing users to search their personal files while keeping document content on their own device.

## 🎯 Project Objectives

- To develop a single platform for web and personal document searching.
- To make searching information from personal files easier and faster.
- To provide relevant search results using text-based ranking techniques.
- To maintain user privacy by keeping personal documents stored locally.
- To integrate web search services with a local document search system.
- To provide both web-based and desktop application access.

## ✨ Key Features

### 1. Web Search
- Search information from the public internet.
- Integrated with SearXNG for collecting web search results.
- Displays relevant web pages based on user queries.

### 2. Personal Document Search
- Search information inside personal documents.
- Supports PDF, DOCX, TXT and Markdown files.
- Extracts text from documents and stores it in a local search index.
- Displays relevant document information and text snippets.

### 3. Combined Search
- Search both the internet and personal documents at the same time.
- Provides results from both sources through one interface.
- Handles web search failures without stopping personal document searching.

### 4. Smart Document Management
- Add and index personal documents.
- Detect duplicate and modified files using SHA-256 hashing.
- Re-index updated documents.
- Delete individual documents or clear the complete document index.

### 5. Search Suggestions
- Provides suggestions while entering search queries.
- Uses available search history and indexed document information.
- Supports optional web-based suggestions.

### 6. Privacy and Security
- Personal documents remain stored locally.
- Document content is not uploaded to external web search services.
- Search queries are hidden from application logs by default.
- Provides options to manage and clear search history.
- Includes file path and URL validation.

### 7. Desktop Application
- Provides desktop application support using Tauri v2.
- Supports native file and folder selection.
- Manages the local backend process through the desktop application.

---

## ⚙️ How Neural Search Works

Neural Search follows a simple searching process:

**Step 1 – Enter Search Query**

The user enters a keyword or question in the search box.

**Step 2 – Select Search Mode**

The user can select one of three search options:

- Web Search
- Personal Document Search
- Combined Search

**Step 3 – Process the Query**

Depending on the selected option:

- SearXNG handles public web searches.
- SQLite FTS5 searches locally indexed documents.
- Combined mode executes both search processes.

**Step 4 – Rank Search Results**

BM25 ranking is used to identify and rank relevant personal document results.

**Step 5 – Display Results**

The application displays the search results in a simple and organized interface.

### System Architecture

```text
              USER
                |
                v
         SEARCH INTERFACE
                |
                v
         FASTAPI BACKEND
                |
       +--------+--------+
       |                 |
       v                 v
   WEB SEARCH       PERSONAL SEARCH
       |                 |
       v                 v
    SEARXNG          SQLITE FTS5
       |                 |
       v                 v
   WEB RESULTS      BM25 RANKING
       |                 |
       +--------+--------+
                |
                v
          SEARCH RESULTS
                |
                v
          USER INTERFACE
```

---

## 🛠️ Technology Stack

The project uses the following technologies:

| Technology | Purpose |
|---|---|
| Python | Main backend programming language |
| FastAPI | Backend API development |
| React.js | Frontend user interface |
| TypeScript | Frontend programming |
| Tailwind CSS | Interface styling |
| SQLite | Local database management |
| SQLite FTS5 | Full-text document searching |
| SearXNG | Public web search integration |
| PyMuPDF | Extracting text from PDF files |
| python-docx | Extracting text from Word documents |
| Tauri v2 | Desktop application development |
| Rust | Desktop application backend integration |

## 🧠 Search Techniques and Algorithms

**1. Full-Text Search (FTS5)**

SQLite FTS5 is used to search words and text inside indexed documents. It helps users find relevant information without opening every file separately.

**2. BM25 Ranking**

BM25 is a ranking algorithm used to arrange search results according to their relevance. More relevant document matches are given higher priority.

**3. SHA-256 Hashing**

SHA-256 is used to identify duplicate or modified documents by checking their file content hashes.

**4. Document Indexing**

The system extracts text from supported files and stores searchable information in the local SQLite database.

---

## 🔐 Privacy and Data Security

Privacy is one of the main goals of Neural Search.

The project follows a local-first approach for personal document searching.

- Personal document content stays on the user's device.
- The local document index is stored in SQLite.
- Personal document content is not sent to SearXNG.
- Only web search queries are sent to the configured SearXNG service.
- Search queries are redacted from application logs by default.
- Users can control search history and privacy settings.

**Important:** Web search queries may be forwarded by SearXNG to its configured upstream search engines.

---

## 💻 Installation and Setup

Follow these steps to run the project locally.

### Prerequisites

Make sure the following tools are installed:

- Python 3.11 or later
- Node.js 20 or later
- npm
- SQLite with FTS5 support
- Git
- SearXNG instance with JSON output enabled (for web search)

### Step 1: Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/Neural-Search.git
```

Move into the project folder:

```bash
cd Neural-Search
```

### Step 2: Set Up the Backend

Open a terminal and navigate to the backend folder:

```bash
cd backend
```

Install the required Python packages:

```bash
pip install -r requirements.txt
```

Start the FastAPI backend:

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The backend will run at:

```text
http://127.0.0.1:8000
```

### Step 3: Set Up the Frontend

Open another terminal:

```bash
cd frontend
```

Install frontend dependencies:

```bash
npm install
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed by Vite in your browser.

### Step 4: API Documentation

FastAPI provides interactive API documentation.

Open the following URL:

```text
http://127.0.0.1:8000/docs
```

### Step 5: Configure SearXNG

For web searching, configure a running SearXNG instance with JSON output enabled.

The default project address is:

```text
http://127.0.0.1:8080
```

You can configure the SearXNG address through the application settings.

---

## 📁 Supported Document Formats

Neural Search currently supports the following document formats:

| Document Type | File Extension |
|---|---|
| PDF | `.pdf` |
| Word Document | `.docx` |
| Text File | `.txt` |
| Markdown | `.md` |

**Maximum file size:** 25 MB per file by default.

---

## 🧪 Testing

The project includes automated backend testing to check important application functions.

- 32 backend test functions across eight test modules.
- Automated testing using pytest.
- Rust tests for the desktop application.
- Testing of document indexing, search operations, privacy controls and error handling.

---

## ⚠️ Current Limitations

Although Neural Search provides multiple search features, some limitations remain:

- Scanned PDFs without embedded text are not supported because OCR is not implemented.
- Search ranking currently uses keyword-based BM25 rather than AI-based semantic search.
- Web search requires a separately configured SearXNG instance.
- Only four document formats are currently supported.
- The desktop application is currently configured for Windows.

---

## 🔮 Future Scope

The project can be improved further by introducing:

- **AI-Based Semantic Search:** Understand the meaning and context of user queries.
- **OCR Integration:**
