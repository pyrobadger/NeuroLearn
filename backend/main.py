from fastapi import FastAPI, UploadFile, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import fitz  # PyMuPDF
import sqlite3, torch, torch.nn as nn, torch.nn.functional as F
from datetime import datetime, timedelta
import tempfile, os, re, json, requests
import uuid

app = FastAPI(title="🧠 NeuroLearn Backend")

# -------------------- CORS --------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB = "neurolearn.db"

# -------------------- DATABASE INIT --------------------
def init_db():
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("""
    CREATE TABLE IF NOT EXISTS cards(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        question TEXT,
        answer TEXT,
        difficulty TEXT,
        next_review TEXT,
        recall_prob REAL DEFAULT 0.5,
        upload_id TEXT
    )
    """)
    cur.execute("""
    CREATE TABLE IF NOT EXISTS review_logs(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        card_id INTEGER,
        response_time REAL,
        correct INTEGER,
        timestamp TEXT
    )
    """)
    cur.execute("""
    CREATE TABLE IF NOT EXISTS uploads(
        id TEXT PRIMARY KEY,
        timestamp TEXT
    )
    """)
    conn.commit()
    conn.close()

init_db()

# -------------------- ANN MODEL --------------------
class RecallANN(nn.Module):
    def __init__(self):
        super().__init__()
        # 4 Inputs: Time, Correct, Difficulty, Count
        self.fc1 = nn.Linear(4, 16)
        self.fc2 = nn.Linear(16, 8)
        self.fc3 = nn.Linear(8, 1)

    def forward(self, x):
        x = F.relu(self.fc1(x))
        x = F.relu(self.fc2(x))
        return torch.sigmoid(self.fc3(x))

model = RecallANN()

# LOAD PRE-TRAINED WEIGHTS
if os.path.exists("neuro_brain.pth"):
    try:
        model.load_state_dict(torch.load("neuro_brain.pth"))
        model.eval()
        print("✅ AI Brain Loaded: Using Pre-trained Model")
    except Exception as e:
        print(f"⚠️ Model load failed: {e}. Using random weights.")
else:
    print("⚠️ No model file found. Run 'train_model.py' first!")

# -------------------- HELPERS --------------------
def extract_text_from_pdf(pdf_path):
    text = ""
    with fitz.open(pdf_path) as doc:
        for page in doc:
            text += page.get_text("text") + "\n"
    return text.strip()

def chunk_text(text, max_chars=2500):
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + max_chars, len(text))
        chunk = text[start:end]
        last_period = chunk.rfind(".")
        if last_period > 0:
            chunk = chunk[:last_period+1]
            end = start + last_period + 1
        chunks.append(chunk.strip())
        start = end
    return [c for c in chunks if len(c) > 100]

def try_parse_json(output: str):
    match = re.search(r'\[.*\]', output, re.DOTALL)
    if not match: return None
    try: return json.loads(match.group(0))
    except: return None

# -------------------- BACKGROUND WORKER --------------------
def process_pdf_background(upload_id: str, text: str):
    """Runs in background to avoid blocking the server."""
    chunks = chunk_text(text)
    print(f"🧩 Session {upload_id}: Processing {len(chunks)} chunks in background...")

    conn = sqlite3.connect(DB)
    
    all_cards = []
    for i, c in enumerate(chunks):
        if i >= 5: break # Limit to 5 chunks for demo speed
        
        # Call Ollama
        prompt = f"""Generate 3 flashcards (JSON array) with keys: 'question', 'answer', 'difficulty' (easy/medium/hard) from this text: {c}"""
        try:
            res = requests.post("http://127.0.0.1:11434/api/generate", 
                                json={"model": "phi3", "prompt": prompt, "stream": False}, timeout=60)
            if res.status_code == 200:
                content = res.json().get("response", "")
                cards = try_parse_json(content)
                if cards:
                    for card in cards:
                        conn.execute(
                            "INSERT INTO cards(question,answer,difficulty,next_review,upload_id) VALUES(?,?,?,?,?)",
                            (card["question"], card["answer"], card.get("difficulty", "medium"), datetime.utcnow().isoformat(), upload_id)
                        )
                    conn.commit()
                    print(f"   -> Chunk {i+1}: Saved {len(cards)} cards.")
        except Exception as e:
            print(f"   -> Chunk {i+1} Error: {e}")

    conn.close()
    print(f"✅ Session {upload_id} processing complete.")

# -------------------- ROUTES --------------------
@app.get("/")
def root():
    return {"msg": "NeuroLearn backend running"}

@app.post("/upload_pdf")
async def upload_pdf(file: UploadFile, background_tasks: BackgroundTasks):
    """Accepts upload immediately, processes in background."""
    try:
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
        tmp.write(await file.read())
        tmp.close()

        text = extract_text_from_pdf(tmp.name)
        os.unlink(tmp.name)

        if not text.strip():
            return {"error": "Empty PDF"}

        upload_id = str(uuid.uuid4())[:8]
        
        # Store upload record
        conn = sqlite3.connect(DB)
        conn.execute("INSERT INTO uploads (id, timestamp) VALUES (?, ?)", (upload_id, datetime.utcnow().isoformat()))
        conn.commit()
        conn.close()

        # Trigger background processing
        background_tasks.add_task(process_pdf_background, upload_id, text)

        return {"upload_id": upload_id, "status": "processing_started"}

    except Exception as e:
        return {"error": str(e)}

@app.get("/next_cards/{upload_id}")
def next_cards(upload_id: str):
    conn = sqlite3.connect(DB)
    rows = conn.execute("SELECT id, question, answer, recall_prob FROM cards WHERE upload_id = ?", (upload_id,)).fetchall()
    conn.close()
    return [{"id": r[0], "question": r[1], "answer": r[2], "recall_prob": r[3]} for r in rows]

class Review(BaseModel):
    card_id: int
    response_time: float
    correct: bool

@app.post("/review")
def review(data: Review):
    conn = sqlite3.connect(DB)
    
    # 1. Fetch Context (Difficulty & History)
    card_row = conn.execute("SELECT difficulty FROM cards WHERE id=?", (data.card_id,)).fetchone()
    diff_map = {"easy": 0.5, "medium": 1.0, "hard": 2.0}
    difficulty_val = diff_map.get(card_row[0].lower(), 1.0) if card_row else 1.0
    
    count_row = conn.execute("SELECT COUNT(*) FROM review_logs WHERE card_id=?", (data.card_id,)).fetchone()
    review_count = float(count_row[0]) + 1.0

    # 2. Log Review
    conn.execute("INSERT INTO review_logs(card_id,response_time,correct,timestamp) VALUES(?,?,?,?)",
                 (data.card_id, data.response_time, int(data.correct), datetime.utcnow().isoformat()))
    
    # 3. AI PREDICTION
    # Inputs: [Time, Correct, Difficulty, Count]
    x = torch.tensor([[data.response_time, int(data.correct), difficulty_val, review_count]], dtype=torch.float32)
    recall_prob = float(model(x).item())

    # 4. Schedule Next Review
    days = 1 if recall_prob < 0.4 else (3 if recall_prob < 0.7 else 7)
    next_review = (datetime.utcnow() + timedelta(days=days)).isoformat()
    
    conn.execute("UPDATE cards SET recall_prob=?, next_review=? WHERE id=?", (recall_prob, next_review, data.card_id))
    conn.commit()
    conn.close()

    print(f"🧠 Card {data.card_id}: Time={data.response_time}s, Diff={difficulty_val} -> Recall Prob: {recall_prob:.2f}")
    return {"recall_prob": recall_prob, "next_review": next_review}

@app.delete("/reset")
def reset():
    conn = sqlite3.connect(DB)
    conn.execute("DELETE FROM cards")
    conn.execute("DELETE FROM review_logs")
    conn.execute("DELETE FROM uploads")
    conn.commit()
    conn.close()
    return {"status": "cleared"}