---

## **NeuroLearn**

NeuroLearn is an AI-powered study application that blends **Generative AI** for creating flashcards from raw text and **Predictive AI** for scheduling reviews using a neural-network-based recall model.
It aims to improve learning efficiency beyond traditional spaced-repetition algorithms like SM-2 by using real-time behavioral metrics to estimate recall probability.

---

## **1. Project Overview**

NeuroLearn processes user-uploaded PDFs, extracts knowledge using a local LLM (Phi-3 on Ollama), generates flashcards, and then continuously updates a personalized learning schedule based on a custom PyTorch ANN.

The system predicts the likelihood that the learner will remember a card using features like response latency, difficulty, accuracy history, and review count—allowing dynamic scheduling instead of static intervals.

---

## **2. System Architecture**

The project follows a decoupled client–server model:

### **Frontend**

* React (Vite)
* TailwindCSS (dark UI, glassmorphism)
* Handles flashcard sessions, uploads, real-time latency tracking

### **Backend**

* FastAPI
* SQLite database
* PyMuPDF for PDF text extraction
* PyTorch ANN for recall prediction
* Orchestrates background tasks and LLM calls

### **AI Layer**

* **Generative Model:** Ollama (Phi-3) for Q&A creation
* **Predictive Model:** Custom PyTorch Feed-Forward Network for spaced repetition

---

## **3. Technology Stack**

| Component  | Technology     | Purpose                      |
| ---------- | -------------- | ---------------------------- |
| Frontend   | React (Vite)   | UI and state machine         |
| Styling    | Tailwind CSS   | Dark aesthetic & animations  |
| Icons      | Lucide React   | Scalable icons               |
| Backend    | FastAPI        | Async API server             |
| Database   | SQLite         | Lightweight relational store |
| PDF Engine | PyMuPDF        | Text extraction              |
| GenAI      | Ollama (Phi-3) | Q&A generation               |
| ML Engine  | PyTorch        | Recall prediction ANN        |

---

## **4. Backend Workflows**

### **4.1 PDF Processing Pipeline**

Heavy processing is offloaded using FastAPI `BackgroundTasks`:

1. User uploads a PDF via `/upload_pdf`
2. PyMuPDF extracts text
3. Text is chunked into 2500-char overlapping parts
4. A background task generates Q&A pairs using the LLM
5. Client receives an `upload_id` immediately and polls for results

---

### **4.2 Generative AI Flashcard Creation**

* Strict prompt ensures concise answers (10–15 words max)
* Phi-3 model via Ollama
* Low-temperature generation (0.3)
* Regex-based JSON parsing guarantees clean extraction of flashcard arrays

---

### **4.3 Predictive AI ("The Brain")**

**Architecture:**
`4 inputs → 16 → 8 → 1 output` (sigmoid)

**Inputs:**

* `response_time` (float)
* `correct` (0/1)
* `difficulty` (0.5/1/2)
* `review_count` (int)

**Output:**
Probability of recall: `0.0–1.0`

**Scheduling Rules:**

* `P < 0.4` → Review in **1 day**
* `0.4 ≤ P < 0.7` → Review in **3 days**
* `P ≥ 0.7` → Review in **7 days**

---

## **5. Frontend Architecture**

### **5.1 State Management**

The app uses a custom state machine:

* Polls `/next_cards/{uploadId}` every 2 seconds
* Deduplicates with a `Set` of completed IDs
* Tracks latency using `startTime` when a card first renders

### **5.2 UI/UX**

* Cyberpunk-inspired black theme
* Dynamic confidence badge (red/yellow/green/blue)
* Real-time progress bar based on cards seen vs completed

---

## **6. Database Schema**

### **uploads**

| Field     | Type      | Description         |
| --------- | --------- | ------------------- |
| id        | TEXT (PK) | UUID upload session |
| timestamp | TEXT      | ISO timestamp       |

### **cards**

| Field       | Type         | Description          |
| ----------- | ------------ | -------------------- |
| id          | INTEGER (PK) | Card ID              |
| question    | TEXT         | Flashcard question   |
| answer      | TEXT         | Flashcard answer     |
| difficulty  | TEXT         | easy / medium / hard |
| next_review | TEXT         | Scheduled ISO date   |
| recall_prob | REAL         | ANN output           |
| upload_id   | TEXT (FK)    | Linked session       |

### **review_logs**

| Field         | Type         | Description       |
| ------------- | ------------ | ----------------- |
| id            | INTEGER (PK) | Log entry         |
| card_id       | INTEGER      | Card reviewed     |
| response_time | REAL         | Seconds to answer |
| correct       | INTEGER      | 0/1               |
| timestamp     | TEXT         | ISO timestamp     |

---

## **7. API Endpoints**

| Method | Endpoint           | Description                              |
| ------ | ------------------ | ---------------------------------------- |
| POST   | `/upload_pdf`      | Upload PDF & start background processing |
| GET    | `/next_cards/{id}` | Fetch generated flashcards               |
| POST   | `/review`          | Log a review & update ANN                |
| DELETE | `/reset`           | Reset all tables                         |

---

## **8. Setup & Installation**

### **Prerequisites**

* Python 3.9+
* Node.js 16+
* Ollama installed locally
* Phi-3 model downloaded:

  ```
  ollama pull phi3
  ```

---

### **Backend Setup**

```
pip install fastapi uvicorn pymupdf torch requests
python train_model.py     # generates neuro_brain.pth
uvicorn main:app --reload
```

---

### **Frontend Setup**

```
npm install
npm run dev
```

---

## **9. Future Improvements**

* Better ANN: more features (forgetting curve slope, time since last review)
* RL-based scheduling instead of fixed thresholds
* Vector embeddings for semantic similarity between cards
* Optional account system for multi-device sync

---

